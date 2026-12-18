#!/usr/bin/env node
// Test registry. Every *.test.* under src/, scripts/, plugins/, and packages/ must run somewhere: either
// from a command named in an npm script (agent:test lists globs) or from the orphan
// runner (`--run`, npm run agent:test:orphans), which executes every test file that
// no npm script names. Files that are red today sit in KNOWN_RED and are skipped; that
// list may only shrink (ratchet), and fixing a file means deleting its entry.
import { execFileSync, spawnSync } from 'node:child_process'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')

const TEST_GLOBS = [
  'src/**/*.test.ts',
  'src/**/*.test.tsx',
  'scripts/**/*.test.mjs',
  'scripts/**/*.test.ts',
  'plugins/**/*.test.ts',
  'plugins/**/*.test.tsx',
  'plugins/**/*.test.mjs',
  'packages/**/*.test.ts',
  'packages/**/*.test.tsx',
  'packages/**/*.test.mjs',
]

export function testRegistry(root = ROOT) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const patterns = new Set()
  for (const cmd of Object.values(pkg.scripts)) {
    for (const tok of cmd.split(/\s+/)) {
      if (/\.test\.[cm]?[jt]sx?$/.test(tok)) patterns.add(tok)
    }
  }
  const registered = new Set()
  for (const pattern of patterns) for (const file of globSync(pattern, { cwd: root })) registered.add(file)
  const all = execFileSync('git', ['ls-files', '-z', '--', ...TEST_GLOBS], {
    cwd: root,
    encoding: 'utf8',
  }).split('\0').filter(Boolean)
  const orphans = all.filter((file) => !registered.has(file)).sort()
  return {
    all,
    registered,
    orphans,
    pluginOrphans: orphans.filter((file) => file.startsWith('plugins/') || file.startsWith('packages/')),
  }
}

const registry = testRegistry()

export const KNOWN_RED = new Set([
  'src/lib/bridgeChannel.test.ts',
  'src/lib/cloud/providers/supabase.register.test.ts',
  'src/lib/iosStoreReview.test.ts',
  'src/components/ExperienceConsentRow.test.ts',
])

export const orphans = registry.orphans
export const runnable = orphans.filter((f) => !KNOWN_RED.has(f))
export const counts = { knownRedTests: KNOWN_RED.size }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--run')) {
    const r = spawnSync(
      process.execPath,
      ['--import', './scripts/register-ts-resolve.mjs', '--experimental-strip-types', '--test', ...runnable],
      { cwd: ROOT, stdio: 'inherit' },
    )
    process.exit(r.status ?? 1)
  }
  if (process.argv.includes('--list')) console.log(orphans.join('\n'))
  if (registry.pluginOrphans.length) {
    console.error('check-test-registry: plugin and package tests are not named by an npm script')
    for (const file of registry.pluginOrphans) console.error(`  ${file}`)
    process.exit(1)
  }
  process.exit(runRatchet('check-test-registry', counts))
}
