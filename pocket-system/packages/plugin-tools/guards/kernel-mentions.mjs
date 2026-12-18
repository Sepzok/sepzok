/**
 * Kernel source names no plugin id, provider, engine, or model. The word list
 * comes from the manifests of every discovered plugin root.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { loadManifestRecords, wordsFromManifests } from './terms.mjs'
import { resolveAssemblyRoot } from '../assembly-root.mjs'

const SOURCE_EXT = /\.(tsx?|jsx?|mjs|cjs)$/

function escapeTerm(word) {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Identifier boundary. Trailing digits still match (`qwen` matches `qwen35`).
 * A letter before the word does not (`vendor` does not match `padVendor`).
 * @param {string} word
 */
export function mentionPattern(word) {
  const body = escapeTerm(word)
  return new RegExp(`(?<![A-Za-z0-9_])${body}\\d*(?![A-Za-z0-9_])`, 'i')
}

/**
 * A single-word plugin id counts only as a quoted literal (`'ime'`, `"location"`, `` `update` ``).
 * @param {string} word
 */
export function literalIdPattern(word) {
  const body = escapeTerm(word)
  return new RegExp(`(?:'${body}'|"${body}"|\`${body}\`)`, 'i')
}

export function isKernelMentionFile(rel) {
  if (!rel.startsWith('src/')) return false
  if (!SOURCE_EXT.test(rel)) return false
  if (/\.test\./.test(rel)) return false
  if (/\.generated\./.test(rel)) return false
  if (/\.assembled\./.test(rel)) return false
  if (rel.includes('/commercial-host-units/')) return false
  if (rel.includes('/kernel-host-units/')) return false
  if (rel.includes('/i18n/locales/')) return false
  if (rel.includes('/studio/fixtures/')) return false
  if (rel.split('/').includes('presets')) return false
  if (rel.includes('/platform-examples/')) return false
  if (rel.includes('/credits/')) return false
  return true
}

/**
 * @param {string} line
 * @param {{ block: boolean, quote: string | null }} state
 */
export function stripCodeLine(line, state) {
  let block = state.block
  let quote = state.quote
  let out = ''
  let i = 0
  while (i < line.length) {
    if (block) {
      const end = line.indexOf('*/', i)
      if (end < 0) return { code: out, block: true, quote: null }
      block = false
      i = end + 2
      continue
    }
    const c = line[i]
    if (quote) {
      if (c === '\\' && quote !== '`') {
        out += c + (line[i + 1] || '')
        i += 2
        continue
      }
      if (c === quote) quote = null
      out += c
      i += 1
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      quote = c
      out += c
      i += 1
      continue
    }
    if (c === '/' && line[i + 1] === '*') {
      block = true
      i += 2
      continue
    }
    if (c === '/' && line[i + 1] === '/' && line[i - 1] !== ':') break
    out += c
    i += 1
  }
  return { code: out, block, quote }
}

function walkFiles(dir, out) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  for (const name of names) {
    if (name === 'node_modules' || name === 'dist') continue
    const path = join(dir, name)
    let st
    try {
      st = statSync(path)
    } catch {
      continue
    }
    if (st.isDirectory()) walkFiles(path, out)
    else out.push(path)
  }
}

/**
 * @param {string} openRoot
 * @param {{ boundary: string[], literal: string[] }} terms
 * @returns {Map<string, { count: number, lines: string[] }>}
 */
export function scanKernelMentions(openRoot, terms) {
  const words = [...terms.boundary, ...terms.literal]
  /** @type {Map<string, { count: number, lines: string[] }>} */
  const hits = new Map(words.map((word) => [word, { count: 0, lines: [] }]))
  const literal = new Set(terms.literal)
  const patterns = words.map((word) => [
    word,
    new RegExp((literal.has(word) ? literalIdPattern(word) : mentionPattern(word)).source, 'gi'),
  ])
  /** @type {string[]} */
  const files = []
  walkFiles(join(openRoot, 'src'), files)
  for (const file of files) {
    const rel = relative(openRoot, file)
    if (!isKernelMentionFile(rel)) continue
    const raw = readFileSync(file, 'utf8').split('\n')
    const state = { block: false, quote: null }
    raw.forEach((line, index) => {
      const stripped = stripCodeLine(line, state)
      state.block = stripped.block
      state.quote = stripped.quote
      if (!stripped.code.trim()) return
      for (const [word, pattern] of patterns) {
        pattern.lastIndex = 0
        const found = stripped.code.match(pattern)
        if (!found?.length) continue
        const bucket = hits.get(word)
        bucket.count += found.length
        bucket.lines.push(`${rel}:${index + 1}`)
      }
    })
  }
  for (const bucket of hits.values()) {
    bucket.lines = [...new Set(bucket.lines)]
  }
  return hits
}

/**
 * Zero tolerance: every word taken from a discovered plugin manifest (open,
 * assembly, external) must have no hit in kernel source.
 * @param {{ openRoot: string, assemblyRoot?: string | null }} roots
 * @returns {{ errors: string[], hints: string[], current: Record<string, number> }}
 */
export function kernelMentionReport(roots) {
  const assemblyRoot = roots.assemblyRoot === undefined ? resolveAssemblyRoot() : roots.assemblyRoot
  const vocab = wordsFromManifests(loadManifestRecords(roots.openRoot, assemblyRoot))
  const hits = scanKernelMentions(roots.openRoot, vocab)
  /** @type {Record<string, number>} */
  const current = {}
  /** @type {string[]} */
  const errors = []
  for (const word of [...vocab.boundary, ...vocab.literal].sort()) {
    const bucket = hits.get(word)
    current[word] = bucket?.count || 0
    if (!bucket?.count) continue
    errors.push(
      `kernel mention ${word} ${bucket.count} > 0: ${bucket.lines.join(', ')}`,
    )
  }
  return { errors, hints: [], current }
}
