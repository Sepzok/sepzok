#!/usr/bin/env node
// Large-file test ratchet: a tracked src/**/*.{ts,tsx} file over 800 lines should be
// named by at least one test file. The number of large files with no test may only
// go down. Baselines: scripts/guard-baselines.json.
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')
export const LARGE_LINES = 800

export function untestedLargeFiles(root = ROOT) {
  const all = trackedSourceFiles(root, ['.ts', '.tsx'])
  const tests = all.filter((f) => /\.test\.tsx?$/.test(f))
  const testText = tests.map((f) => readFileSync(join(root, f), 'utf8')).join('\n')
  const testNames = tests.map((f) => basename(f))
  const result = []
  for (const f of all) {
    if (/\.(test|d|generated)\.tsx?$/.test(f) || /\/i18n\/locales\//.test(f)) continue
    const lines = readFileSync(join(root, f), 'utf8').split('\n').length
    if (lines <= LARGE_LINES) continue
    const stem = basename(f).replace(/\.tsx?$/, '')
    const named = testNames.some((n) => n.startsWith(`${stem}.`)) || testText.includes(stem)
    if (!named) result.push(f)
  }
  return result
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = untestedLargeFiles(ROOT)
  if (process.argv.includes('--list')) {
    console.log(list.join('\n'))
    process.exit(0)
  }
  process.exit(runRatchet('check-large-file-tests', { untestedLargeFiles: list.length }))
}
