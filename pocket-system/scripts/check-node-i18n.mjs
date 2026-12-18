/**
 * Node text lives in the node plugins.
 *
 * - A host catalog key whose non-test uses are all in node-owned files is
 *   node text and moves to the plugin that uses it.
 * - Each plugin's web/i18n carries the same keys in zh-CN and en.
 * - A plugin key is not in the host catalog.
 * - A key two plugins both carry has the same text in each, so either plugin
 *   installed alone stays complete.
 *
 * Usage: node scripts/check-node-i18n.mjs
 */
import { createRequire } from 'node:module'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pluginDirs } from '../packages/plugin-tools/plugin-roots.mjs'
import { isNodeOwnedPath } from './check-node-boundary.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(join(root, 'package.json'))
const ts = require('typescript')

const KEY_RE = /^[a-zA-Z][a-zA-Z0-9_.]*$/
const SKIP_DIR = new Set(['node_modules', 'dist', 'build', 'coverage', 'tnd'])
const LOCALES = ['zh-CN', 'en']

function tsFilesIn(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    if (statSync(abs).isDirectory()) out.push(...tsFilesIn(abs))
    else if (name.endsWith('.ts')) out.push(abs)
  }
  return out
}

/** Key to source text for every property whose key looks like a message id. */
export function messageRows(file) {
  const text = readFileSync(file, 'utf8')
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const rows = new Map()
  const visit = (node) => {
    if (ts.isPropertyAssignment(node)) {
      const name = node.name
      const key = ts.isStringLiteralLike(name) ? name.text : ts.isIdentifier(name) ? name.text : null
      if (key && KEY_RE.test(key)) rows.set(key, node.initializer.getText(sf).replace(/\s+/g, ' '))
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return rows
}

function hostRows(rootDir, locale) {
  const rows = new Map()
  for (const file of tsFilesIn(join(rootDir, 'src/lib/i18n/locales', locale))) {
    for (const [key, value] of messageRows(file)) rows.set(key, value)
  }
  return rows
}

function pluginBundles(rootDir) {
  const out = []
  for (const plugins of pluginDirs({ openRoot: rootDir, assemblyRoot: null })) {
    for (const id of readdirSync(plugins)) {
      const dir = join(plugins, id, 'web/i18n')
      if (!existsSync(dir)) continue
      const bundle = { id, rows: {} }
      for (const locale of LOCALES) {
        const file = join(dir, `${locale}.ts`)
        bundle.rows[locale] = existsSync(file) ? messageRows(file) : new Map()
      }
      out.push(bundle)
    }
  }
  return out
}

/** The plugin.json of plugin `id`, looked up in every plugin root. */
function manifestPathOf(rootDir, id) {
  for (const plugins of pluginDirs({ openRoot: rootDir, assemblyRoot: null })) {
    const file = join(plugins, id, 'plugin.json')
    if (existsSync(file)) return file
  }
  return ''
}

function keyUses(rootDir, files, keys) {
  const exact = new Map()
  const prefixes = new Map()
  const quoted = /['"`]([a-zA-Z][a-zA-Z0-9_.]*)['"`]/g
  const template = /`([^`$]*)\$\{/g
  for (const rel of files) {
    if (rel.startsWith('src/lib/i18n/locales/')) continue
    if (/\/web\/i18n\//.test(rel)) continue
    if (/\.test\.[cm]?[jt]sx?$/.test(rel)) continue
    if (rel.startsWith('e2e/')) continue
    const text = readFileSync(join(rootDir, rel), 'utf8')
    for (const match of text.matchAll(quoted)) {
      if (!keys.has(match[1])) continue
      if (!exact.has(match[1])) exact.set(match[1], new Set())
      exact.get(match[1]).add(rel)
    }
    for (const match of text.matchAll(template)) {
      if (match[1].length < 4) continue
      if (!prefixes.has(match[1])) prefixes.set(match[1], new Set())
      prefixes.get(match[1]).add(rel)
    }
  }
  return { exact, prefixes }
}

function requiresOf(rootDir, id) {
  const file = manifestPathOf(rootDir, id)
  if (!file) return []
  return JSON.parse(readFileSync(file, 'utf8')).requires || []
}

function requiresClosure(rootDir, id, seen = new Set()) {
  if (seen.has(id)) return seen
  seen.add(id)
  for (const dep of requiresOf(rootDir, id)) requiresClosure(rootDir, dep, seen)
  return seen
}

/**
 * A plugin's text reaches the screen only while that plugin is installed. A use
 * is complete when it sits in the owning plugin, in a plugin that requires it,
 * or in a node-owned file that every owner of the key carries.
 */
function pluginKeyUseProblems(rootDir, sources, bundles) {
  const problems = []
  /** @type {Map<string, string[]>} */
  const owners = new Map()
  for (const bundle of bundles) {
    for (const key of bundle.rows['zh-CN'].keys()) {
      if (!owners.has(key)) owners.set(key, [])
      owners.get(key).push(bundle.id)
    }
  }
  if (owners.size === 0) return problems
  const { exact } = keyUses(rootDir, sources, new Set(owners.keys()))
  for (const [key, files] of [...exact].sort((a, b) => a[0].localeCompare(b[0]))) {
    const have = owners.get(key)
    for (const rel of [...files].sort()) {
      const inPlugin = /^plugins\/([^/]+)\//.exec(rel)
      if (inPlugin) {
        const closure = requiresClosure(rootDir, inPlugin[1])
        if (!have.some((id) => closure.has(id))) {
          problems.push(`${rel} uses ${key}, which ${have.join(', ')} carries and ${inPlugin[1]} does not require`)
        }
        continue
      }
      if (!isNodeOwnedPath(rel)) {
        problems.push(`${rel} is outside the node plugins and uses ${key}, which ${have.join(', ')} carries`)
      }
    }
  }
  return problems
}

/**
 * @param {string} rootDir
 * @param {string[]} [files] source files to scan for uses, relative to rootDir
 * @returns {string[]}
 */
export function nodeI18nProblems(rootDir = root, files) {
  const problems = []
  const sources =
    files ??
    trackedSourceFiles(rootDir, ['.ts', '.tsx', '.mjs', '.js', '.kt']).filter(
      (rel) => !rel.split('/').some((part) => SKIP_DIR.has(part)),
    )
  const host = Object.fromEntries(LOCALES.map((locale) => [locale, hostRows(rootDir, locale)]))
  const bundles = pluginBundles(rootDir)

  for (const bundle of bundles) {
    const zh = bundle.rows['zh-CN']
    const en = bundle.rows.en
    for (const key of zh.keys()) {
      if (!en.has(key)) problems.push(`${bundle.id} i18n has ${key} in zh-CN but not in en`)
    }
    for (const key of en.keys()) {
      if (!zh.has(key)) problems.push(`${bundle.id} i18n has ${key} in en but not in zh-CN`)
    }
    for (const locale of LOCALES) {
      for (const key of bundle.rows[locale].keys()) {
        if (host[locale].has(key)) problems.push(`${bundle.id} i18n key ${key} is already in the host ${locale} catalog`)
      }
    }
  }

  for (const locale of LOCALES) {
    const seen = new Map()
    for (const bundle of bundles) {
      for (const [key, value] of bundle.rows[locale]) {
        const prev = seen.get(key)
        if (prev && prev.value !== value) {
          problems.push(`${key} has different ${locale} text in ${prev.id} and ${bundle.id}`)
        } else if (!prev) seen.set(key, { id: bundle.id, value })
      }
    }
  }

  problems.push(...pluginKeyUseProblems(rootDir, sources, bundles))

  const keys = new Set(host['zh-CN'].keys())
  const { exact, prefixes } = keyUses(rootDir, sources, keys)
  for (const key of [...keys].sort()) {
    const used = exact.get(key)
    if (!used || used.size === 0) continue
    if ([...prefixes].some(([prefix, from]) => key.startsWith(prefix) && [...from].some((rel) => !isNodeOwnedPath(rel)))) {
      continue
    }
    if ([...used].every((rel) => isNodeOwnedPath(rel))) {
      problems.push(`host catalog key ${key} is used only by node plugins (${[...used].sort().join(', ')})`)
    }
  }
  return problems
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const problems = nodeI18nProblems()
  if (problems.length) {
    for (const line of problems) console.error(line)
    console.error(`check-node-i18n: ${problems.length} problem(s)`)
    process.exit(1)
  }
  console.log('check-node-i18n: ok')
}
