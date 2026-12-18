#!/usr/bin/env node
/**
 * Top-stuck fixed/sticky rules must consume --safe-top or --safe-t.
 * Line exemption: /* safe-area-exempt: <selector> <reason> *\/
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SAFE_TOKEN =
  /(?:^|[^-\w])--safe-top\b|(?:^|[^-\w])--safe-t\b|safe-area-inset-top|(?:^|[^-\w])--android-inset-top\b/

const STUCK_TOP =
  /(?:^|[^-\w])top\s*:\s*0(?:px)?(?![.\w])|(?:^|[^-\w])inset\s*:\s*0(?:px)?(?![.\w])/i

/**
 * @param {string} source
 * @param {number} index
 */
function lineAt(source, index) {
  let line = 1
  for (let i = 0; i < index && i < source.length; i++) {
    if (source[i] === '\n') line++
  }
  return line
}

/**
 * Replace comments with spaces so brace matching stays aligned.
 * @param {string} css
 */
function stripComments(css) {
  let out = ''
  let i = 0
  while (i < css.length) {
    if (css[i] === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2)
      const stop = end === -1 ? css.length : end + 2
      out += css.slice(i, stop).replace(/[^\n]/g, ' ')
      i = stop
      continue
    }
    out += css[i]
    i++
  }
  return out
}

/**
 * @param {string} css
 * @param {number} i
 * @param {string} quote
 */
function skipString(css, i, quote) {
  i++
  while (i < css.length) {
    if (css[i] === '\\') {
      i += 2
      continue
    }
    if (css[i] === quote) return i + 1
    i++
  }
  return i
}

/**
 * @param {string} css
 */
function collectRules(css) {
  /** @type {{ selector: string, body: string, selectorStart: number, open: number, close: number }[]} */
  const rules = []
  let depth = 0
  let lastClose = 0
  let selectorStart = 0
  let open = -1
  let i = 0
  while (i < css.length) {
    const c = css[i]
    if (c === '"' || c === "'") {
      i = skipString(css, i, c)
      continue
    }
    if (c === '{') {
      if (depth === 0) {
        selectorStart = lastClose
        while (selectorStart < i && /\s/.test(css[selectorStart])) selectorStart++
        open = i
      }
      depth++
      i++
      continue
    }
    if (c === '}') {
      depth--
      if (depth === 0 && open >= 0) {
        rules.push({
          selector: css.slice(selectorStart, open).trim(),
          body: css.slice(open + 1, i),
          selectorStart,
          open,
          close: i,
        })
        lastClose = i + 1
        open = -1
      }
      if (depth < 0) depth = 0
      i++
      continue
    }
    i++
  }
  return rules
}

/**
 * @param {string} css
 * @param {number} offset
 * @param {boolean} inKeyframes
 * @param {ReturnType<typeof collectRules>} out
 */
function collectAll(css, offset, inKeyframes, out) {
  for (const rule of collectRules(css)) {
    const sel = rule.selector.trim()
    const keyframes = inKeyframes || /^@(-webkit-)?keyframes\b/i.test(sel)
    if (sel && !keyframes && !sel.startsWith('@')) {
      out.push({
        selector: sel,
        body: rule.body,
        selectorStart: offset + rule.selectorStart,
        open: offset + rule.open,
        close: offset + rule.close,
      })
    }
    collectAll(rule.body, offset + rule.open + 1, keyframes, out)
  }
}

/**
 * Declarations of this rule, without nested rule bodies.
 * @param {string} body
 */
function directDeclarations(body) {
  let out = ''
  let depth = 0
  let i = 0
  while (i < body.length) {
    const c = body[i]
    if ((c === '"' || c === "'") && depth === 0) {
      const next = skipString(body, i, c)
      out += body.slice(i, next)
      i = next
      continue
    }
    if (c === '{') {
      depth++
      i++
      continue
    }
    if (c === '}') {
      depth = Math.max(0, depth - 1)
      i++
      continue
    }
    if (depth === 0) out += c
    i++
  }
  return out
}

/**
 * @param {string} source
 * @param {string} file
 */
export function scanCss(source, file) {
  /** @type {{ file: string, line: number, selector: string, message: string }[]} */
  const findings = []
  /** @type {{ line: number, name: string }[]} */
  const exemptions = []
  const exemptRe = /\/\*\s*safe-area-exempt:([^*]*)\*\//g
  let match
  while ((match = exemptRe.exec(source))) {
    const tokens = match[1].trim().split(/\s+/).filter(Boolean)
    const line = lineAt(source, match.index)
    if (tokens.length < 2) {
      findings.push({
        file,
        line,
        selector: tokens[0] || '(exemption)',
        message: '豁免缺少原因',
      })
      continue
    }
    exemptions.push({ line, name: tokens[0] })
  }

  const stripped = stripComments(source)
  /** @type {ReturnType<typeof collectRules>} */
  const rules = []
  collectAll(stripped, 0, false, rules)
  for (const rule of rules) {
    const direct = directDeclarations(rule.body)
    if (!/position\s*:\s*(fixed|sticky)\b/i.test(direct)) continue
    if (!STUCK_TOP.test(direct)) continue
    if (SAFE_TOKEN.test(direct)) continue
    const startLine = lineAt(source, rule.selectorStart)
    const closeLine = lineAt(source, rule.close)
    const selector = rule.selector.replace(/\s+/g, ' ')
    const covered = exemptions.some((ex) => {
      if (ex.line < startLine - 1 || ex.line > closeLine) return false
      return selector.includes(ex.name) || ex.name.includes(selector)
    })
    if (covered) continue
    findings.push({
      file,
      line: startLine,
      selector: selector.slice(0, 160),
      message: '贴顶固定条未消费 --safe-top 或 --safe-t',
    })
  }
  return findings
}

/**
 * @param {string} dir
 * @param {string[]} acc
 */
function walk(dir, acc) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return
  }
  for (const name of entries) {
    const path = join(dir, name)
    let st
    try {
      st = statSync(path)
    } catch {
      continue
    }
    if (st.isDirectory()) walk(path, acc)
    else acc.push(path)
  }
}

/**
 * @param {string} source
 * @param {string} file
 */
function scanEmbeddedStyles(source, file) {
  /** @type {{ file: string, line: number, selector: string, message: string }[]} */
  const findings = []
  const key = '"styles.css": "'
  let i = 0
  while ((i = source.indexOf(key, i)) >= 0) {
    const start = i + key.length
    let j = start
    let escaped = false
    for (; j < source.length; j++) {
      const c = source[j]
      if (escaped) {
        escaped = false
        continue
      }
      if (c === '\\') {
        escaped = true
        continue
      }
      if (c === '"') break
    }
    let css = ''
    try {
      css = JSON.parse(`"${source.slice(start, j)}"`)
    } catch {
      i = j + 1
      continue
    }
    const baseLine = lineAt(source, i)
    for (const hit of scanCss(css, file)) {
      findings.push({
        ...hit,
        line: baseLine,
        selector: `${hit.selector} (styles.css:${hit.line})`,
      })
    }
    i = j + 1
  }
  return findings
}

/**
 * @param {string} root
 */
/**
 * Scan a TS/JS module that embeds a CSS template string named STYLES.
 * @param {string} source
 * @param {string} file
 */
function scanNamedStylesConst(source, file) {
  const key = 'const STYLES = `'
  const start = source.indexOf(key)
  if (start < 0) return []
  const open = start + key.length
  let i = open
  let css = ''
  while (i < source.length) {
    if (source[i] === '\\' && i + 1 < source.length) {
      css += source[i + 1]
      i += 2
      continue
    }
    if (source[i] === '`') break
    css += source[i]
    i++
  }
  const baseLine = lineAt(source, start)
  return scanCss(css, file).map((hit) => ({
    ...hit,
    line: baseLine + hit.line - 1,
  }))
}

export function scanProject(root) {
  /** @type {string[]} */
  const paths = []
  walk(join(root, 'src/styles'), paths)
  walk(join(root, 'src/components'), paths)
  walk(join(root, 'src/lib/presets'), paths)
  walk(join(root, 'plugins'), paths)
  /** @type {{ file: string, line: number, selector: string, message: string }[]} */
  const findings = []
  for (const path of paths) {
    const rel = relative(root, path)
    const inPresets = rel.split(sep).includes('presets')
    const inPlugins = rel.split(sep)[0] === 'plugins'
    if (inPresets && !rel.endsWith(`${sep}styles.css`) && !rel.endsWith('/styles.css')) {
      continue
    }
    if (inPlugins && rel.endsWith(`${sep}guestHtml.ts`)) {
      findings.push(...scanNamedStylesConst(readFileSync(path, 'utf8'), rel))
      continue
    }
    if (!rel.endsWith('.css')) continue
    findings.push(...scanCss(readFileSync(path, 'utf8'), rel))
  }
  const demo = join(root, 'src/lib/officialTemplates/demoPresets.ts')
  try {
    findings.push(
      ...scanEmbeddedStyles(
        readFileSync(demo, 'utf8'),
        'src/lib/officialTemplates/demoPresets.ts',
      ),
    )
  } catch {
    /* file optional in a fixture tree */
  }
  return findings
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const findings = scanProject(root)
  if (findings.length) {
    for (const hit of findings) {
      console.error(`${hit.file}:${hit.line}: ${hit.selector}: ${hit.message}`)
    }
    process.exit(1)
  }
  console.log('check-fixed-chrome-safe-area: ok')
}

const invoked =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
if (invoked) main()
