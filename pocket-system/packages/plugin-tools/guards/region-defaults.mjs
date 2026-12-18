/**
 * Build scripts and configs must not select a channel with a retired
 * variable, and must not fill cloud region or provider from a mode or a cn default.
 * The channel id is VITE_CHANNEL_ID. Cloud values come from that channel document.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const RETIRED = [
  ['VITE', 'SHIPPING', 'PROFILE', 'ID'].join('_'),
  ['VITE', 'SHIPPING', 'REGION'].join('_'),
  ['POCKET', 'SHIPPING', 'REGION'].join('_'),
  ['SEPZOK', 'SHIPPING', 'REGION'].join('_'),
  ['VITE', 'DISTRIBUTION'].join('_'),
]

const REGION_DEFAULTS = [
  /:-cn\b/,
  /:-cloudbase\b/,
  /(?:VITE_CLOUD_REGION|VITE_CLOUD_PROVIDER)\s*[:=]\s*['"]?(?:cn|global|cloudbase|supabase)\b/,
  /\?\s*['"]global['"]\s*:\s*['"]cn['"]/,
  /\?\s*['"]supabase['"]\s*:\s*['"]cloudbase['"]/,
]

const SKIP_REL = new Set([])

const TEXT_EXT = new Set(['.sh', '.mjs', '.js', '.ts', '.tsx', '.yml', '.yaml', '.json', '.md', '.mdc'])

function retiredPattern() {
  return new RegExp(RETIRED.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'))
}

/**
 * @param {string} rel
 * @param {string} text
 * @returns {string[]}
 */
export function regionDefaultErrorsInText(rel, text) {
  const retired = retiredPattern()
  /** @type {string[]} */
  const errors = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (retired.test(line)) errors.push(`${rel}:${i + 1}: retired channel selector`)
    for (const pattern of REGION_DEFAULTS) {
      pattern.lastIndex = 0
      if (pattern.test(line)) errors.push(`${rel}:${i + 1}: region default`)
    }
  }
  return errors
}

function skipped(rel, name) {
  if (SKIP_REL.has(rel)) return true
  if (rel.startsWith('scripts/oss/')) return true
  if (name.includes('.test.')) return true
  return false
}

function collect(dir, openRoot, out) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue
    const path = join(dir, name)
    const rel = relative(openRoot, path)
    if (statSync(path).isDirectory()) {
      collect(path, openRoot, out)
      continue
    }
    if (skipped(rel, name)) continue
    const dot = name.lastIndexOf('.')
    if (dot < 0 || !TEXT_EXT.has(name.slice(dot))) continue
    out.push(path)
  }
}

/**
 * @param {string} openRoot
 * @returns {string[]}
 */
export function regionDefaultErrors(openRoot) {
  /** @type {string[]} */
  const files = []
  for (const rel of ['scripts', '.github/workflows', 'docs', '.cursor/skills']) {
    const dir = join(openRoot, rel)
    if (existsSync(dir)) collect(dir, openRoot, files)
  }
  for (const rel of [
    'vite.config.ts',
    'package.json',
    'src/lib/cloud/loginDebug.ts',
    'src/lib/cloud/commercial-core.ts',
    'src/lib/cloud/cloudRegion.ts',
    'src/lib/cloud/stub.ts',
  ]) {
    const path = join(openRoot, rel)
    if (existsSync(path)) files.push(path)
  }
  /** @type {string[]} */
  const errors = []
  for (const path of files) {
    errors.push(...regionDefaultErrorsInText(relative(openRoot, path), readFileSync(path, 'utf8')))
  }
  return errors
}
