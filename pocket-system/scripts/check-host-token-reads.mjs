#!/usr/bin/env node
// Host bridge token ratchet: product code reads window.__sepzokHostBridgeToken through
// nativeHostBridge (requireHostBridgeToken). The number of other direct reads and local
// requireHostBridgeToken copies may only go down. Baselines: scripts/guard-baselines.json.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')
const OWNER = 'src/lib/nativeHostBridge.ts'

export function hostTokenCounts(root = ROOT) {
  const files = trackedSourceFiles(root, ['.ts', '.tsx']).filter(
    (f) => f && f !== OWNER && !/\.(test|d)\.tsx?$/.test(f),
  )
  let directReads = 0
  let localCopies = 0
  for (const f of files) {
    const text = readFileSync(join(root, f), 'utf8')
    directReads += (text.match(/__sepzokHostBridgeToken\?\.trim\(\)/g) || []).length
    localCopies += (text.match(/function requireHostBridgeToken\(/g) || []).length
  }
  return { directReads, localCopies }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(runRatchet('check-host-token-reads', hostTokenCounts()))
}
