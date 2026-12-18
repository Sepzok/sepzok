/**
 * Handwritten host registries only shrink: kernel units, spaces, kinds,
 * optional HostPlugin fields, and HostRuntimeInput fields.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compareCounts, planCountLower, readBaseline } from './ratchet.mjs'
import { hostUnitIndex } from '../catalog.mjs'

export const BASELINE_REL = 'docs/plugin-contract/central-registry-count.json'

const SOURCES = {
  kernelHostPlugins: 'src/lib/capability/kernel-host-units/*.ts',
  hostSpacesKeys: 'src/lib/capability/hostSpaces.ts',
  hostPluginKindMembers: 'src/lib/capability/hostPluginTypes.ts',
  hostPluginOptionalFields: 'src/lib/capability/hostPluginTypes.ts',
  hostRuntimeInputFields: 'src/lib/capability/context.ts',
}

/** Declarations the extension-point generator now owns; the handwritten file only re-exports them. */
const GENERATED_SYMBOLS = {
  hostSpacesKeys: 'HOST_SPACES',
  hostPluginKindMembers: 'HostPluginKind',
  hostRuntimeInputFields: 'HostRuntimeInput',
}

/**
 * True when the file takes the symbol from a generated module instead of declaring it.
 * @param {string} text
 * @param {string} symbol
 */
function importsFromGenerated(text, symbol) {
  const re = new RegExp(
    `(?:import|export)\\s+(?:type\\s+)?\\{[^}]*\\b${symbol}\\b[^}]*\\}\\s+from\\s+['"][^'"]*\\.generated\\.ts['"]`,
  )
  return re.test(text)
}

/**
 * @param {string} text
 * @param {string} marker
 * @param {string} open
 * @param {string} close
 */
function balancedFrom(text, marker, open, close) {
  const start = text.indexOf(marker)
  if (start < 0) return null
  const openAt = text.indexOf(open, start)
  if (openAt < 0) return null
  let depth = 0
  for (let i = openAt; i < text.length; i += 1) {
    if (text[i] === open) depth += 1
    else if (text[i] === close) {
      depth -= 1
      if (depth === 0) {
        return { start, end: i, bodyStart: openAt + 1 }
      }
    }
  }
  return null
}

/**
 * @param {string} text
 * @param {{ start: number, end: number }} span
 * @param {(line: string) => string | null} pick
 */
function lineHits(text, span, pick) {
  const prefix = text.slice(0, span.bodyStart)
  const body = text.slice(span.bodyStart, span.end)
  const base = prefix.split('\n').length
  /** @type {string[]} */
  const lines = []
  body.split('\n').forEach((line, index) => {
    const name = pick(line)
    if (!name) return
    lines.push(`${base + index}:${name}`)
  })
  return lines
}

function codeLine(line) {
  const trimmed = line.trim()
  if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
    return ''
  }
  const comment = trimmed.indexOf('//')
  return comment < 0 ? trimmed : trimmed.slice(0, comment)
}

/**
 * Kernel host units are the files in the kernel unit directory, so the count comes from the disk.
 * @param {string} openRoot
 */
export function kernelHostPluginUnits(openRoot) {
  return hostUnitIndex({ openRoot, assemblyRoot: null }).kernel
}

/**
 * @param {string} text
 */
export function hostSpaceLines(text) {
  const span = balancedFrom(text, 'export const HOST_SPACES = {', '{', '}')
  if (!span) return null
  return lineHits(text, span, (line) => {
    const code = codeLine(line)
    const match = code.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:/)
    return match ? match[1] : null
  })
}

/**
 * @param {string} text
 */
export function hostPluginKindLines(text) {
  const start = text.indexOf('export type HostPluginKind')
  if (start < 0) return null
  const next = text.slice(start + 1).search(/\nexport /)
  const end = next < 0 ? text.length : start + 1 + next
  const prefixLines = text.slice(0, start).split('\n').length
  /** @type {string[]} */
  const lines = []
  text
    .slice(start, end)
    .split('\n')
    .forEach((line, index) => {
      const code = codeLine(line)
      const match = code.match(/['"]([A-Za-z0-9-]+)['"]/)
      if (match) lines.push(`${prefixLines + index}:${match[1]}`)
    })
  return lines
}

function braceDelta(code) {
  let delta = 0
  let quote = null
  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i]
    if (quote) {
      if (ch === '\\') {
        i += 1
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch
      continue
    }
    if (ch === '{') delta += 1
    else if (ch === '}') delta -= 1
  }
  return delta
}

/**
 * @param {string} text
 * @param {string} name
 * @param {{ optionalOnly?: boolean }} [opts]
 */
export function interfaceFieldLines(text, name, opts = {}) {
  const lines = text.split('\n')
  const header = lines.findIndex((line) => line.includes(`export interface ${name} `) || line.includes(`export interface ${name}{`))
  if (header < 0) return null
  let depth = 0
  let started = false
  /** @type {string[]} */
  const hits = []
  for (let index = header; index < lines.length; index += 1) {
    const code = codeLine(lines[index])
    if (!started) {
      if (!code.includes('{') && !lines[index].includes('{')) continue
      started = true
    }
    if (depth === 1) {
      const match = code.match(/^([A-Za-z_][A-Za-z0-9_]*)(\??)\s*:/)
      if (match && (!opts.optionalOnly || match[2] === '?')) hits.push(`${index + 1}:${match[1]}`)
    }
    depth += braceDelta(code)
    if (started && depth <= 0) break
  }
  return hits
}

/**
 * @param {string} openRoot
 */
export function centralRegistryCounts(openRoot) {
  /** @type {string[]} */
  const missing = []
  const read = (rel) => {
    try {
      return readFileSync(join(openRoot, rel), 'utf8')
    } catch {
      missing.push(rel)
      return ''
    }
  }
  const spaces = read(SOURCES.hostSpacesKeys)
  const types = read(SOURCES.hostPluginKindMembers)
  const context = read(SOURCES.hostRuntimeInputFields)
  /** @type {Record<string, string[] | null>} */
  const found = {
    kernelHostPlugins: kernelHostPluginUnits(openRoot),
    hostSpacesKeys: spaces ? hostSpaceLines(spaces) : null,
    hostPluginKindMembers: types ? hostPluginKindLines(types) : null,
    hostPluginOptionalFields: types
      ? interfaceFieldLines(types, 'HostPlugin', { optionalOnly: true })
      : null,
    hostRuntimeInputFields: context ? interfaceFieldLines(context, 'HostRuntimeInput') : null,
  }
  const sourceText = {
    hostSpacesKeys: spaces,
    hostPluginKindMembers: types,
    hostRuntimeInputFields: context,
  }
  for (const [metric, lines] of Object.entries(found)) {
    if (lines) continue
    const symbol = GENERATED_SYMBOLS[metric]
    if (symbol && sourceText[metric] && importsFromGenerated(sourceText[metric], symbol)) {
      found[metric] = []
      continue
    }
    missing.push(`${SOURCES[metric]}:${metric}`)
  }
  /** @type {Record<string, number>} */
  const current = {}
  /** @type {Map<string, string[]>} */
  const hits = new Map()
  for (const [metric, lines] of Object.entries(found)) {
    if (!lines) continue
    current[metric] = lines.length
    const rel = SOURCES[metric]
    hits.set(
      metric,
      lines.map((line) => `${rel}:${line}`),
    )
  }
  return { missing, current, hits }
}

function baselinePath(openRoot) {
  return join(openRoot, BASELINE_REL)
}

/**
 * @param {{ openRoot: string }} roots
 */
export function centralRegistryReport(roots) {
  const counted = centralRegistryCounts(roots.openRoot)
  if (counted.missing.length) {
    return {
      errors: counted.missing.map((item) => `central registry declaration missing: ${item}`),
      hints: [],
      current: counted.current,
    }
  }
  const path = baselinePath(roots.openRoot)
  let baseline
  try {
    baseline = readBaseline(path)
  } catch {
    return { errors: [`missing ${BASELINE_REL}`], hints: [], current: counted.current }
  }
  const compared = compareCounts('central registry', counted.current, baseline, counted.hits)
  return { ...compared, current: counted.current }
}

/**
 * @param {{ openRoot: string }} roots
 */
export function planCentralLower(roots) {
  const counted = centralRegistryCounts(roots.openRoot)
  const path = baselinePath(roots.openRoot)
  if (counted.missing.length) {
    return {
      ok: false,
      file: BASELINE_REL,
      path,
      raised: counted.missing.map((item) => `missing ${item}`),
      diff: [],
      next: null,
    }
  }
  let baseline
  try {
    baseline = readBaseline(path)
  } catch {
    return {
      ok: false,
      file: BASELINE_REL,
      path,
      raised: [`missing ${BASELINE_REL}`],
      diff: [],
      next: null,
    }
  }
  return { file: BASELINE_REL, path, ...planCountLower(counted.current, baseline) }
}
