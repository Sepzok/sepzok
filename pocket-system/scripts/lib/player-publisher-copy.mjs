import fs from 'node:fs'
import path from 'node:path'

const CHINESE_PHRASES = [
  ['随造云', '云端'],
  ['随造账号', '账号'],
  ['随造听写', '听写'],
  ['随造节点', '节点'],
  ['随造键盘', '键盘'],
  ['关于随造', '关于'],
  ['登录随造', '登录'],
  ['随造 — ', ''],
  ['随造—', ''],
  ['随造 - ', ''],
  ['随造', ''],
  ['造格', ''],
]

const ENGLISH_BRANDS = ['Sepzap', 'ZaoGet', 'Suizao', 'Sepzok']
const BRAND_RE = /随造|造格|Sepzok|Sepzap|ZaoGet|Suizao/

const TEXT_EXT = /\.(html|js|css|svg|json|txt|map)$/i

export function stripChinesePublisher(text) {
  let s = String(text)
  for (const [from, to] of CHINESE_PHRASES) s = s.split(from).join(to)
  return s
}

export function stripEnglishPublisher(text) {
  let s = String(text)
  for (const token of ENGLISH_BRANDS) {
    // Keep identifier suffixes such as SepzokAndroid. Drop the standalone product word.
    s = s.replace(new RegExp(`${token}(?![A-Za-z0-9_])`, 'g'), '')
  }
  return s.replace(/[ \t]{2,}/g, ' ')
}

function neutralizeQuoteBody(body) {
  if (!BRAND_RE.test(body)) return body
  const next = stripEnglishPublisher(stripChinesePublisher(body))
    .replace(/^[ \t]+|[ \t]+$/g, '')
    .replace(/[ \t]{2,}/g, ' ')
  if (!next) return '应用'
  return next
}

/** Product names inside string literals. Lowercase `sepzok` API tokens stay. */
export function neutralizePublisherScript(text) {
  const quoted = rewriteQuoted(String(text), neutralizeQuoteBody)
  return stripChinesePublisher(quoted)
}

/** Shell HTML: title and meta are text, not only quoted script strings. */
export function neutralizePublisherDocument(text) {
  let s = stripEnglishPublisher(stripChinesePublisher(text))
  s = s.replace(/<title>\s*<\/title>/gi, '<title>应用</title>')
  return s
}

export function neutralizePublisherFile(name, text) {
  if (String(name).toLowerCase().endsWith('.html')) return neutralizePublisherDocument(text)
  return neutralizePublisherScript(text)
}

export function neutralizePublisherTree(root) {
  walk(root)
}

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) {
      if (name === 'legal') continue
      walk(full)
      continue
    }
    if (!TEXT_EXT.test(name)) continue
    const before = fs.readFileSync(full, 'utf8')
    const after = neutralizePublisherFile(name, before)
    if (after !== before) fs.writeFileSync(full, after)
  }
}

function rewriteQuoted(text, mapBody) {
  let out = ''
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c !== '"' && c !== "'" && c !== '`') {
      out += c
      i += 1
      continue
    }
    let j = i + 1
    let body = ''
    while (j < text.length) {
      if (text[j] === '\\') {
        body += text[j] + (text[j + 1] || '')
        j += 2
        continue
      }
      if (text[j] === c) break
      body += text[j]
      j += 1
    }
    const closed = text[j] === c
    out += c + mapBody(body) + (closed ? c : '')
    i = closed ? j + 1 : j
  }
  return out
}

export function playerPublisherCopyPlugin(enabled) {
  return {
    name: 'player-publisher-copy',
    apply: 'build',
    generateBundle(_options, bundle) {
      if (!enabled) return
      for (const item of Object.values(bundle)) {
        const name = item.fileName || ''
        if (name === 'legal' || name.startsWith('legal/') || name.includes('/legal/')) continue
        if (item.type === 'chunk') {
          item.code = neutralizePublisherScript(item.code)
          continue
        }
        if (item.type !== 'asset' || typeof item.source !== 'string') continue
        if (!TEXT_EXT.test(name)) continue
        item.source = neutralizePublisherFile(name, item.source)
      }
    },
  }
}
