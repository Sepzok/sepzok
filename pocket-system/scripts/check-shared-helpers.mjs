#!/usr/bin/env node
// Ratchet: product code must not grow local escapeHtml / base64 / sha256 copies.
// Canonical owners: src/lib/htmlEscape.ts, src/lib/bytes.ts.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')
const OWNERS = new Set(['src/lib/htmlEscape.ts', 'src/lib/bytes.ts'])

const RE =
  /(?:export\s+)?(?:async\s+)?function\s+(escapeHtml|bytesToBase64|base64ToBytes|bytesToB64|sha256Hex)\b/g

export function sharedHelperCounts(root = ROOT) {
  const files = trackedSourceFiles(root, ['.ts', '.tsx', '.js']).filter(
    (f) => f && !OWNERS.has(f) && !/\.(test|d)\.tsx?$/.test(f) && !f.startsWith('src/lib/presets/'),
  )
  let localCopies = 0
  for (const f of files) {
    const matches = readFileSync(join(root, f), 'utf8').match(RE)
    if (matches) localCopies += matches.length
  }
  return { localCopies }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(runRatchet('check-shared-helpers', sharedHelperCounts()))
}
