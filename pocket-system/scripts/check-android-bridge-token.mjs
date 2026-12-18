#!/usr/bin/env node
/**
 * Guard: every Android `@JavascriptInterface` method must check the host
 * bridge token in its body, or be listed in ALLOWLIST with a reason.
 *
 * Why: a light-app iframe shares the page's injected Java objects. A bridge
 * method without a token check can be called by any iframe (or remote page).
 * The token lives only on the top-level host page (`__sepzokHostBridgeToken`).
 *
 * Rules:
 * - Body contains `validHostBridgeToken(token|hostToken)` (or the IME keyboard
 *   page's private `valid(hostToken)`) → ok. Comments and strings do not count.
 * - A call `hostRpc(token|hostToken, ...)` → ok only when that same file defines
 *   `fun hostRpc`, that helper's own body contains the check above, and the
 *   call is the method's returned value (a discarded result does not count).
 *   Any other call does not count, including `denyUnlessHostMethod(true, ...)`.
 * - `@JavascriptInterface` inside a comment or a string is not a method.
 * - Otherwise the method must be in ALLOWLIST with a one-line reason.
 *   Entries with `mustContain` must also contain that gate call, so a reason
 *   like "gated by top-level address" cannot be claimed without the gate.
 * - A stale ALLOWLIST entry (method gone, or method now checks the token)
 *   fails too, so the list cannot rot.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const TOKEN_CHECK = /\b(?:validHostBridgeToken|valid)\(\s*(?:token|hostToken)\s*\)/

/**
 * Key: `<file basename>#<method>`. Read-only PocketBridge queries used to live
 * on MainActivity; the reasons are unchanged. Payment and tool-webview rows
 * stay where those methods still are.
 */
export const ALLOWLIST = new Map([
  // --- PocketBridge.kt: read-only, no side effect, no private data ---
  ['PocketBridge.kt#canPinShortcut', { reason: '只读：系统是否支持固定快捷方式，无副作用' }],
  ['PocketBridge.kt#systemColorScheme', { reason: '只读：系统深浅色，与页面可见外观一致' }],
  ['PocketBridge.kt#createReplayLabAllowed', { reason: '只读：当前包是否为调试包' }],
  ['PocketBridge.kt#gatewayTransport', { reason: '只读：固定字符串 android-bridge' }],
  // --- StudioPreviewBridges.kt: UI signals only ---
  ['StudioPreviewBridges.kt#exhausted', { reason: '界面信号：试玩雨量用尽提示，不读数据也不改数据' }],
  ['StudioPreviewBridges.kt#dismissed', { reason: '界面信号：试玩提示已关闭，不读数据也不改数据' }],
  // --- StudioToolHost.kt: isolated tool WebView, page-under-test reports to the agent ---
  ['StudioToolHost.kt#noteError', { reason: '独立工具 WebView：被测页向 Agent 上报错误文本，不接触宿主页' }],
  ['StudioToolHost.kt#noteReady', { reason: '独立工具 WebView：被测页就绪信号' }],
  ['StudioToolHost.kt#noteInteract', { reason: '独立工具 WebView：被测页交互结果，只写回本次工具调用' }],
  ['StudioToolHost.kt#noteTest', { reason: '独立工具 WebView：被测页测试结果，只写回本次工具调用' }],
])

function listKotlin(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...listKotlin(full))
    else if (name.endsWith('.kt')) out.push(full)
  }
  return out
}

/**
 * Copy of `src` with comments and strings blanked (newlines kept) so a
 * mention of `@JavascriptInterface` or `validHostBridgeToken` in prose cannot
 * satisfy the gate. Indices match `src`.
 */
export function maskNonCode(src) {
  const chars = src.split('')
  const blank = (from, to) => {
    for (let k = from; k < to && k < chars.length; k += 1) {
      if (chars[k] !== '\n') chars[k] = ' '
    }
  }
  let i = 0
  while (i < src.length) {
    if (src.startsWith('"""', i)) {
      const end = src.indexOf('"""', i + 3)
      const to = end < 0 ? src.length : end + 3
      blank(i, to)
      i = to
      continue
    }
    if (src[i] === '"') {
      let j = i + 1
      while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1
      j += 1
      blank(i, Math.min(j, src.length))
      i = j
      continue
    }
    if (src[i] === "'" && src[i + 2] === "'") {
      blank(i, i + 3)
      i += 3
      continue
    }
    if (src[i] === "'" && src[i + 1] === '\\' && src[i + 3] === "'") {
      blank(i, i + 4)
      i += 4
      continue
    }
    if (src.startsWith('//', i)) {
      const end = src.indexOf('\n', i)
      const to = end < 0 ? src.length : end
      blank(i, to)
      i = to
      continue
    }
    if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2)
      const to = end < 0 ? src.length : end + 2
      blank(i, to)
      i = to
      continue
    }
    i += 1
  }
  return chars.join('')
}

/** Index just past the matching closing char; skips strings and comments. */
function skipBalanced(src, openAt, open, close) {
  let depth = 0
  let i = openAt
  while (i < src.length) {
    const c = src[i]
    if (src.startsWith('"""', i)) {
      const end = src.indexOf('"""', i + 3)
      i = end < 0 ? src.length : end + 3
      continue
    }
    if (c === '"') {
      i += 1
      while (i < src.length && src[i] !== '"') i += src[i] === '\\' ? 2 : 1
      i += 1
      continue
    }
    if (c === "'" && src[i + 2] === "'") {
      i += 3
      continue
    }
    if (c === "'" && src[i + 1] === '\\' && src[i + 3] === "'") {
      i += 4
      continue
    }
    if (src.startsWith('//', i)) {
      const end = src.indexOf('\n', i)
      i = end < 0 ? src.length : end
      continue
    }
    if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2)
      i = end < 0 ? src.length : end + 2
      continue
    }
    if (c === open) depth += 1
    else if (c === close) {
      depth -= 1
      if (depth === 0) return i + 1
    }
    i += 1
  }
  return src.length
}

/** @returns {{ name: string, body: string, line: number }[]} */
export function parseBridgeMethods(src) {
  const methods = []
  const masked = maskNonCode(src)
  const re = /@JavascriptInterface\b/g
  let m
  while ((m = re.exec(masked))) {
    const funAt = masked.indexOf('fun ', m.index)
    if (funAt < 0) continue
    const nameMatch = /^fun\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/.exec(src.slice(funAt))
    if (!nameMatch) continue
    const parenAt = src.indexOf('(', funAt)
    let i = skipBalanced(src, parenAt, '(', ')')
    // Optional return type, then `{ ... }` or `= expr`.
    while (i < src.length && /[\s:]/.test(src[i])) i += 1
    let end = i
    const afterParen = src.slice(i)
    const brace = afterParen.search(/\{|=/)
    if (brace >= 0) {
      const at = i + brace
      if (src[at] === '{') {
        end = skipBalanced(src, at, '{', '}')
      } else {
        const memberIndent = /^[ \t]*/.exec(
          src.slice(src.lastIndexOf('\n', m.index) + 1),
        )[0].length
        const lines = src.slice(at).split('\n')
        let acc = lines[0]
        for (let k = 1; k < lines.length; k += 1) {
          const line = lines[k]
          const indent = /^[ \t]*/.exec(line)[0].length
          if (line.trim() && indent <= memberIndent) break
          acc += `\n${line}`
        }
        end = at + acc.length
      }
    }
    methods.push({
      name: nameMatch[1],
      body: src.slice(funAt, end),
      line: src.slice(0, funAt).split('\n').length,
    })
  }
  return methods
}

/** True when this file's `fun hostRpc` body itself checks the host token. */
function hostRpcChecksToken(src) {
  const masked = maskNonCode(src)
  const re = /\bfun\s+hostRpc\s*\(/g
  let found = false
  let m
  while ((m = re.exec(masked))) {
    found = true
    const body = functionBody(src, m.index)
    if (!TOKEN_CHECK.test(maskNonCode(body))) return false
  }
  return found
}

/** Body of the function whose `fun` keyword starts at `funAt` in `src`. */
function functionBody(src, funAt) {
  const parenAt = src.indexOf('(', funAt)
  if (parenAt < 0) return ''
  let i = skipBalanced(src, parenAt, '(', ')')
  while (i < src.length && /[\s:]/.test(src[i])) i += 1
  let end = i
  const brace = src.slice(i).search(/\{|=/)
  if (brace >= 0) {
    const at = i + brace
    if (src[at] === '{') {
      end = skipBalanced(src, at, '{', '}')
    } else {
      const memberIndent = /^[ \t]*/.exec(src.slice(src.lastIndexOf('\n', funAt) + 1))[0].length
      const lines = src.slice(at).split('\n')
      let acc = lines[0]
      for (let k = 1; k < lines.length; k += 1) {
        const line = lines[k]
        const indent = /^[ \t]*/.exec(line)[0].length
        if (line.trim() && indent <= memberIndent) break
        acc += `\n${line}`
      }
      end = at + acc.length
    }
  }
  return src.slice(funAt, end)
}

const HOST_RPC_VALUE = '__HOST_RPC_VALUE__'

/** Replace `hostRpc(token|hostToken, ...) { trailing lambda }` with one placeholder. */
function replaceHostRpcCalls(masked) {
  const re = /\bhostRpc\(\s*(?:token|hostToken)\b/g
  let out = ''
  let cursor = 0
  let count = 0
  let m
  while ((m = re.exec(masked))) {
    const open = masked.indexOf('(', m.index)
    let end = skipBalanced(masked, open, '(', ')')
    let j = end
    while (j < masked.length && /\s/.test(masked[j])) j += 1
    if (masked[j] === '{') end = skipBalanced(masked, j, '{', '}')
    out += masked.slice(cursor, m.index) + HOST_RPC_VALUE
    cursor = end
    count += 1
    re.lastIndex = end
  }
  return { text: out + masked.slice(cursor), count }
}

function returnExpressions(inner) {
  const exprs = []
  const re = /\breturn\b/g
  let m
  while ((m = re.exec(inner))) {
    let i = m.index + 'return'.length
    while (i < inner.length && /[ \t]/.test(inner[i])) i += 1
    let expr = ''
    while (i < inner.length && inner[i] !== '\n' && inner[i] !== ';') {
      expr += inner[i]
      i += 1
    }
    exprs.push(expr.trim())
  }
  return exprs
}

/** True when every hostRpc call is what the method returns, and nothing else is. */
export function hostRpcIsMethodResult(body) {
  const replaced = replaceHostRpcCalls(maskNonCode(body))
  if (replaced.count === 0) return false
  const text = replaced.text
  const funAt = text.search(/\bfun\s/)
  if (funAt < 0) return false
  const parenAt = text.indexOf('(', funAt)
  let i = skipBalanced(text, parenAt, '(', ')')
  while (i < text.length && /[\s:]/.test(text[i])) i += 1
  const mark = text.slice(i).search(/[{=]/)
  if (mark < 0) return false
  const at = i + mark
  if (text[at] === '=') return new RegExp(`^\\s*${HOST_RPC_VALUE}\\s*$`).test(text.slice(at + 1))
  if (text[at] !== '{') return false
  const end = skipBalanced(text, at, '{', '}')
  const inner = text.slice(at + 1, end - 1)
  const bound = new Set()
  const valRe = new RegExp(
    `\\b(?:val|var)\\s+([A-Za-z_][A-Za-z0-9_]*)\\s*(?::\\s*[A-Za-z_][A-Za-z0-9_<>.?]*)?\\s*=\\s*${HOST_RPC_VALUE}\\b`,
    'g',
  )
  let vm
  while ((vm = valRe.exec(inner))) bound.add(vm[1])
  let rest = inner.replace(
    new RegExp(
      `\\b(?:val|var)\\s+[A-Za-z_][A-Za-z0-9_]*\\s*(?::\\s*[A-Za-z_][A-Za-z0-9_<>.?]*)?\\s*=\\s*${HOST_RPC_VALUE}\\b`,
      'g',
    ),
    ' ',
  )
  rest = rest.replace(new RegExp(`\\breturn\\s+${HOST_RPC_VALUE}\\b`, 'g'), ' ')
  for (const name of bound) rest = rest.replace(new RegExp(`\\breturn\\s+${name}\\b`, 'g'), ' ')
  if (rest.includes(HOST_RPC_VALUE)) return false
  const exprs = returnExpressions(inner)
  if (exprs.length === 0) return false
  return exprs.every((expr) => expr === HOST_RPC_VALUE || bound.has(expr))
}

/**
 * Direct check, or a returned call into the same file's `hostRpc` when that
 * helper checks the token. A discarded call, a comment, a string, or any
 * other helper does not count.
 */
export function bodyHasTokenGate(body, hostRpcOk) {
  const masked = maskNonCode(body)
  if (TOKEN_CHECK.test(masked)) return true
  return hostRpcOk && hostRpcIsMethodResult(body)
}

/**
 * @param {{ file: string, src: string }[]} files
 * @param {Map<string, { reason: string, mustContain?: RegExp }>} allowlist
 * @returns {string[]} problems
 */
export function checkBridgeTokens(files, allowlist = ALLOWLIST) {
  const problems = []
  const seenKeys = new Set()
  for (const { file, src } of files) {
    const methods = parseBridgeMethods(src)
    const hostRpcOk = hostRpcChecksToken(src)
    const ok = new Set(
      methods.filter((x) => bodyHasTokenGate(x.body, hostRpcOk)).map((x) => x.name),
    )
    for (const x of methods) {
      const key = `${file}#${x.name}`
      const entry = allowlist.get(key)
      if (entry) seenKeys.add(key)
      if (ok.has(x.name)) {
        if (entry) problems.push(`${key}: 已校验令牌，白名单条目多余，请删除`)
        continue
      }
      if (!entry) {
        problems.push(`${key}:${x.line}: @JavascriptInterface 方法没有校验宿主桥令牌，也不在白名单`)
        continue
      }
      if (!entry.reason || !entry.reason.trim()) {
        problems.push(`${key}: 白名单条目缺少理由`)
      }
      if (entry.mustContain && !entry.mustContain.test(x.body)) {
        problems.push(`${key}: 白名单理由要求方法体含 ${entry.mustContain}，实际没有`)
      }
    }
  }
  for (const key of allowlist.keys()) {
    const file = key.split('#')[0]
    if (!files.some((f) => f.file === file)) continue
    if (!seenKeys.has(key)) problems.push(`${key}: 白名单条目对应的方法已不存在，请删除`)
  }
  return problems
}

export function collectBridgeFiles(rootDir = root) {
  const dirs = [join(rootDir, 'apps/mobile-shell/android/app/src/main/java')]
  for (const top of ['plugins', 'packages']) {
    const base = join(rootDir, top)
    if (!existsSync(base)) continue
    for (const name of readdirSync(base)) {
      const android = join(base, name, 'android')
      if (existsSync(android)) dirs.push(android)
    }
  }
  const files = []
  for (const dir of dirs) {
    if (!existsSync(dir)) continue
    for (const full of listKotlin(dir)) {
      const src = readFileSync(full, 'utf8')
      if (!src.includes('@JavascriptInterface')) continue
      files.push({
        file: full.split('/').pop(),
        path: relative(rootDir, full),
        src,
      })
    }
  }
  return files
}

function main() {
  const files = collectBridgeFiles(root)
  const problems = checkBridgeTokens(files)
  if (problems.length) {
    console.error('check-android-bridge-token: FAIL')
    for (const p of problems) console.error(`  - ${p}`)
    console.error(`共 ${problems.length} 项。方法要么校验 validHostBridgeToken，要么带理由进白名单。`)
    process.exit(1)
  }
  const n = files.reduce((a, f) => a + parseBridgeMethods(f.src).length, 0)
  console.log(`check-android-bridge-token: ok (${n} bridge methods in ${files.length} files)`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
