#!/usr/bin/env node
// Runs `npm run agent:test` and fails on any top-level suite that is red and not listed in
// scripts/agent-test-known-red.txt. The list is the debt: delete a line when its suite is fixed.
// Suites that now pass are reported so the list shrinks; some entries depend on local-only
// files, so a passing listed suite is a warning, not a failure.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')

export function parseRed(tap) {
  return new Set([...tap.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1].trim()))
}
export function compareRed(red, known) {
  return {
    fresh: [...red].filter((n) => !known.has(n)).sort(),
    fixed: [...known].filter((n) => !red.has(n)).sort(),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const known = new Set(
    readFileSync(join(ROOT, 'scripts/agent-test-known-red.txt'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean),
  )
  const r = spawnSync('npm', ['run', 'agent:test'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })
  const out = `${r.stdout}\n${r.stderr}`
  if (!/^# tests \d+/m.test(out)) {
    console.error(out.split('\n').slice(-30).join('\n'))
    console.error('check-agent-test-ratchet: agent:test did not produce a TAP summary (a pre-test guard failed?)')
    process.exit(1)
  }
  const { fresh, fixed } = compareRed(parseRed(out), known)
  if (fixed.length) console.warn(`check-agent-test-ratchet: now passing, remove from the list:\n  ${fixed.join('\n  ')}`)
  if (fresh.length) {
    console.error(`check-agent-test-ratchet: new red suites\n  ${fresh.join('\n  ')}`)
    process.exit(1)
  }
  console.log(`check-agent-test-ratchet: ok (${known.size} known-red suites remain)`)
}
