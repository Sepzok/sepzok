#!/usr/bin/env node
// e2e hygiene ratchet: force clicks, swallowed click/assert failures, unexplained
// long waits and raw backdrop removal may only go down.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')
const files = execFileSync('git', ['ls-files', '-z', '--', 'e2e/**/*.js', 'e2e/**/*.mjs', 'e2e/**/*.ts'], {
  cwd: ROOT,
  encoding: 'utf8',
}).split('\0').filter(Boolean).filter((f) => !f.includes('node_modules'))

export const counts = { forceClick: 0, swallowedAction: 0, unexplainedWait: 0, backdropRemoval: 0 }
for (const f of files) {
  const lines = readFileSync(join(ROOT, f), 'utf8').split('\n')
  lines.forEach((line, i) => {
    if (/\bforce:\s*true\b/.test(line)) counts.forceClick++
    if (/\.(click|waitFor|fill|press)\([^)]*\)\s*\.catch\(\s*\(\)\s*=>\s*(\{\s*\}|null|undefined|false)?\s*\)/.test(line)) {
      counts.swallowedAction++
    }
    if (/querySelectorAll\(['"`]\.modal-backdrop/.test(line)) counts.backdropRemoval++
    const wait = line.match(/waitForTimeout\(\s*(\d[\d_]*)/)
    if (wait && Number(wait[1].replace(/_/g, '')) > 500) {
      const note = `${lines[i - 1] ?? ''}${line}`
      if (!/waits for:/.test(note)) counts.unexplainedWait++
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(runRatchet('check-e2e-hygiene', counts))
}
