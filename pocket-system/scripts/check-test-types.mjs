#!/usr/bin/env node
// Type errors in test files (tsconfig.test.json) may only go down.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')
const r = spawnSync('npx', ['--no-install', 'tsc', '-p', 'tsconfig.test.json', '--noEmit', '--incremental', 'false', '--pretty', 'false'], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
const errors = (r.stdout.match(/error TS\d+/g) ?? []).length
if (errors === 0 && r.status !== 0) {
  console.error(r.stdout || r.stderr)
  process.exit(1)
}
process.exit(runRatchet('check-test-types', { testTypeErrors: errors }))
