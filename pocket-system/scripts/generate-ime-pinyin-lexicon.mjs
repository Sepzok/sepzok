#!/usr/bin/env node
/**
 * Build plugins/composition-input/android/src/main/res/raw/ime_pinyin.gz
 *
 * Sources (MIT):
 *   mozillazg/pinyin-data
 *   mozillazg/phrase-pinyin-data
 *   fxsjy/jieba dict.txt (frequency only)
 */
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createGzip } from 'node:zlib'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = process.env.IME_PINYIN_SRC || '/tmp/ime-pinyin-src'
const OUT = join(
  ROOT,
  'plugins/composition-input/android/src/main/res/raw/ime_pinyin.gz',
)

const TONES = {
  ā: 'a',
  á: 'a',
  ǎ: 'a',
  à: 'a',
  ē: 'e',
  é: 'e',
  ě: 'e',
  è: 'e',
  ê: 'e',
  ī: 'i',
  í: 'i',
  ǐ: 'i',
  ì: 'i',
  ō: 'o',
  ó: 'o',
  ǒ: 'o',
  ò: 'o',
  ū: 'u',
  ú: 'u',
  ǔ: 'u',
  ù: 'u',
  ǖ: 'v',
  ǘ: 'v',
  ǚ: 'v',
  ǜ: 'v',
  ü: 'v',
  Ü: 'v',
  ń: 'n',
  ň: 'n',
  ǹ: 'n',
  ḿ: 'm',
}

function stripTone(raw) {
  let out = ''
  for (const ch of raw.normalize('NFC')) {
    if (ch === ':' || ch === ' ') continue
    out += TONES[ch] || ch
  }
  return out
    .toLowerCase()
    .replace(/u:/g, 'v')
    .replace(/[^a-z]/g, '')
}

function parseCharReadings(text) {
  /** @type {Map<string, string[]>} */
  const map = new Map()
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const m = line.match(/^U\+([0-9A-Fa-f]+):\s+([^#]+)#\s*(.+)$/)
    if (!m) continue
    const ch = m[3].trim().charAt(0)
    if (!ch) continue
    const code = ch.codePointAt(0) || 0
    const common =
      (code >= 0x4e00 && code <= 0x9fff) ||
      ch === '〇' ||
      (code >= 0x3400 && code <= 0x4dbf)
    if (!common) continue
    const readings = m[2]
      .split(',')
      .map((part) => stripTone(part))
      .filter(Boolean)
    if (!readings.length) continue
    const prev = map.get(ch) || []
    const seen = new Set(prev)
    for (const py of readings) {
      if (seen.has(py)) continue
      seen.add(py)
      prev.push(py)
    }
    map.set(ch, prev)
  }
  return map
}

function parsePhrases(text) {
  /** @type {Map<string, string>} */
  const map = new Map()
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf(':')
    if (idx < 1) continue
    const word = line.slice(0, idx).trim()
    const py = stripTone(line.slice(idx + 1))
    if (word.length < 2 || word.length > 6 || !py) continue
    if (![...word].every((ch) => /\p{Script=Han}/u.test(ch))) continue
    if (!map.has(word)) map.set(word, py)
  }
  return map
}

function parseJieba(text) {
  /** @type {Map<string, number>} */
  const map = new Map()
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue
    const parts = line.split(/\s+/)
    if (parts.length < 2) continue
    const word = parts[0]
    const freq = Number(parts[1])
    if (!word || !Number.isFinite(freq)) continue
    map.set(word, Math.max(map.get(word) || 0, freq))
  }
  return map
}

function addRow(rows, pinyin, word, freq) {
  if (!pinyin || !word) return
  const key = `${pinyin}\t${word}`
  const prev = rows.get(key)
  if (prev == null || freq > prev) rows.set(key, freq)
}

// Update these hashes together with the plugin's assets/licenses/ime-pinyin.txt.
// Check raw bytes before parsing or opening the output for writing.
async function verifiedInput(name, expected) {
  const data = await readFile(join(SRC, name))
  if (createHash('sha256').update(data).digest('hex') !== expected) {
    throw new Error(`${name}: SHA-256 mismatch. Use the revisions in LICENSES.md.`)
  }
  return data.toString('utf8')
}

const [charText, phraseText, jiebaText] = await Promise.all([
  verifiedInput('pinyin.txt', '621f8ca9eff8519f47e2b17b564fd318161e13bca07eea8c8e04993cd5d3b52e'),
  verifiedInput('phrase.txt', 'dcc769607c220b312fea3e71cb63421298b4b891b1f7356a95ab58f2c96fff81'),
  verifiedInput('dict.txt', '7197c3211ddd98962b036cdf40324d1ea2bfaa12bd028e68faa70111a88e12a8'),
])

const chars = parseCharReadings(charText)
const phrases = parsePhrases(phraseText)
const jieba = parseJieba(jiebaText)
/** @type {Map<string, number>} */
const rows = new Map()

for (const [ch, readings] of chars) {
  const freq = jieba.get(ch) || 1
  for (const py of readings) addRow(rows, py, ch, freq)
}

let phraseKept = 0
for (const [word, py] of phrases) {
  const freq = jieba.get(word) || 0
  const keep =
    (word.length === 2 && freq >= 3) ||
    (word.length >= 3 && word.length <= 4 && freq >= 15) ||
    (word.length >= 5 && freq >= 80)
  if (!keep) continue
  addRow(rows, py, word, freq)
  phraseKept += 1
}

for (const [word, freq] of jieba) {
  if (word.length < 2 || word.length > 4 || freq < 80) continue
  if (![...word].every((ch) => chars.has(ch))) continue
  if (phrases.has(word)) continue
  const py = [...word].map((ch) => chars.get(ch)?.[0] || '').join('')
  if (!py) continue
  addRow(rows, py, word, freq)
}

const lines = [...rows.entries()]
  .map(([key, freq]) => `${key}\t${freq}`)
  .sort((a, b) => {
    const [pa, wa, fa] = a.split('\t')
    const [pb, wb, fb] = b.split('\t')
    const na = Number(fa)
    const nb = Number(fb)
    if (nb !== na) return nb - na
    if (pa !== pb) return pa < pb ? -1 : 1
    return wa < wb ? -1 : 1
  })

const header = [
  '# Sepzok IME pinyin lexicon',
  '# Character readings: mozillazg/pinyin-data (MIT)',
  '# Phrases: mozillazg/phrase-pinyin-data (MIT)',
  '# Frequencies: fxsjy/jieba dict.txt (MIT)',
].join('\n')

await mkdir(dirname(OUT), { recursive: true })
const gzip = createGzip({ level: 9 })
const dest = createWriteStream(OUT)
gzip.pipe(dest)
gzip.end(`${header}\n${lines.join('\n')}\n`)
await new Promise((resolve, reject) => {
  dest.on('finish', resolve)
  dest.on('error', reject)
  gzip.on('error', reject)
})

console.log(
  `chars=${chars.size} phrases=${phraseKept} rows=${lines.length} → ${OUT}`,
)
