/**
 * Plugin mention vocabulary. Every term is derived from plugin manifests.
 * Every plugin root (open, assembly, external; see plugin-roots.mjs).
 */
import { existsSync, realpathSync } from 'node:fs'
import { loadPlugins } from '../contract.mjs'
import { pluginDirs } from '../plugin-roots.mjs'

const FAMILIES = ['ondevice-engine-', 'ondevice-model-', 'ai-preset-', 'ai-protocol-']

/** Prefix tokens of the four manifest families. They are not mention terms. */
const GENERIC = new Set(['ondevice', 'engine', 'model', 'ai', 'preset', 'protocol'])

/** Syntax tokens. A plugin id segment that is one of these is not a mention term. */
const SYNTAX = new Set([
  'import',
  'export',
  'from',
  'const',
  'function',
  'return',
  'class',
  'read',
  'type',
  'default',
  'delete',
  'public',
  'private',
  'package',
  'interface',
  'extends',
  'undefined',
  'async',
  'await',
])

/**
 * @param {string} raw
 * @returns {string}
 */
export function normalizeTerm(raw) {
  if (typeof raw !== 'string') return ''
  const word = raw.trim().toLowerCase()
  if (word.length < 3 || !/[a-z]/.test(word)) return ''
  if (SYNTAX.has(word) || GENERIC.has(word)) return ''
  return word
}

/**
 * @param {Set<string>} words
 * @param {string} raw
 */
function addTerm(words, raw) {
  const word = normalizeTerm(raw)
  if (word) words.add(word)
}

/**
 * Role prefix declared by a slot (`example.slot` → `example-slot-`).
 * @param {string} slot
 */
function slotPrefix(slot) {
  return `${slot.trim().toLowerCase().replace(/\./g, '-')}-`
}

/**
 * Proper-name segments are the remainder after a family prefix or a slot
 * prefix, plus preset identity strings. A family remainder that is the same
 * segment on more than one plugin is a repeated label unless a preset field
 * names it. Other id segments stay inside the full id.
 * Single-word plugin ids are matched only as quoted literals.
 * @param {Array<{ id?: string, slots?: string[], preset?: Record<string, unknown> }>} manifests
 * @returns {{ boundary: string[], literal: string[] }}
 */
export function wordsFromManifests(manifests) {
  /** @type {Set<string>} */
  const boundary = new Set()
  /** @type {Set<string>} */
  const literal = new Set()
  /** @type {Set<string>} */
  const presetNames = new Set()
  /** @type {Map<string, number>} */
  const familyUses = new Map()

  for (const manifest of manifests) {
    if (typeof manifest?.id !== 'string') continue
    const id = manifest.id.trim().toLowerCase()
    if (!id) continue
    // Hyphenated ids match only as quoted literals (avoids /web-search URL paths).
    addTerm(literal, id)

    for (const prefix of FAMILIES) {
      if (!id.startsWith(prefix)) continue
      for (const part of id.slice(prefix.length).split('-')) {
        const word = normalizeTerm(part)
        if (!word) continue
        familyUses.set(word, (familyUses.get(word) || 0) + 1)
      }
    }

    if (Array.isArray(manifest.slots)) {
      for (const slot of manifest.slots) {
        if (typeof slot !== 'string' || !slot.trim()) continue
        const prefix = slotPrefix(slot)
        if (FAMILIES.includes(prefix)) continue
        if (!id.startsWith(prefix)) continue
        for (const part of id.slice(prefix.length).split('-')) addTerm(boundary, part)
      }
    }

    const preset = manifest.preset
    if (!preset || typeof preset !== 'object') continue
    for (const raw of presetIdentity(preset)) {
      const word = normalizeTerm(raw)
      if (!word) continue
      presetNames.add(word)
      boundary.add(word)
    }
  }

  for (const [word, count] of familyUses) {
    if (count === 1 || presetNames.has(word)) boundary.add(word)
  }
  for (const word of boundary) literal.delete(word)
  return {
    boundary: [...boundary].sort((a, b) => a.localeCompare(b)),
    literal: [...literal].sort((a, b) => a.localeCompare(b)),
  }
}

/**
 * @param {Record<string, unknown>} preset
 * @returns {string[]}
 */
function presetIdentity(preset) {
  /** @type {string[]} */
  const raw = []
  if (typeof preset.providerId === 'string') raw.push(preset.providerId)
  if (typeof preset.name === 'string') raw.push(preset.name)
  if (typeof preset.defaultModel === 'string') raw.push(preset.defaultModel)
  if (Array.isArray(preset.models)) {
    for (const model of preset.models) {
      if (typeof model === 'string') raw.push(model)
    }
  }
  if (preset.aliases && typeof preset.aliases === 'object') {
    for (const [alias, target] of Object.entries(preset.aliases)) {
      raw.push(alias)
      if (typeof target === 'string') raw.push(target)
    }
  }
  return raw
}

function pushDir(dirs, dir) {
  if (!dir || !existsSync(dir)) return
  let resolved
  try {
    resolved = realpathSync(dir)
  } catch {
    return
  }
  if (!dirs.includes(resolved)) dirs.push(resolved)
}

/**
 * @param {string} openRoot
 * @param {string} assemblyRoot
 * @returns {string[]}
 */
export function manifestDirectories(openRoot, assemblyRoot) {
  /** @type {string[]} */
  const dirs = []
  for (const dir of pluginDirs({ openRoot, assemblyRoot })) pushDir(dirs, dir)
  return dirs
}

/**
 * @param {string} openRoot
 * @param {string} assemblyRoot
 */
export function loadManifestRecords(openRoot, assemblyRoot) {
  /** @type {Array<Record<string, unknown>>} */
  const records = []
  for (const dir of manifestDirectories(openRoot, assemblyRoot)) {
    for (const plugin of loadPlugins(dir).values()) records.push(plugin)
  }
  return records
}
