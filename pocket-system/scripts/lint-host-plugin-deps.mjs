#!/usr/bin/env node
/**
 * CI guard: catalog dependsOn ids must reference registered plugin ids.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const metaPath = path.join(root, 'src/lib/capability/hostPluginMeta.ts')
const capabilityDir = path.join(root, 'src/lib/capability')

const metaSrc = readFileSync(metaPath, 'utf8')

function collectPluginIdsFromDir(dir) {
  const ids = new Set()
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      for (const id of collectPluginIdsFromDir(full)) ids.add(id)
      continue
    }
    if (!entry.name.endsWith('.ts')) continue
    const src = readFileSync(full, 'utf8')
    for (const m of src.matchAll(/\bid: '([^']+)'/g)) ids.add(m[1])
  }
  return ids
}

const registeredIds = collectPluginIdsFromDir(capabilityDir)
for (const m of metaSrc.matchAll(/^\s+'([^']+)':\s*\{/gm)) {
  registeredIds.add(m[1])
}

const dependsBlocks = [
  ...metaSrc.matchAll(/dependsOn:\s*\[([^\]]*)\]/g),
].map((m) => m[1])

let failed = 0
for (const block of dependsBlocks) {
  const ids = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1])
  for (const dep of ids) {
    if (dep.startsWith('conn-') || dep.startsWith('gateway-host:') || dep.startsWith('app:')) {
      continue
    }
    if (!registeredIds.has(dep)) {
      console.error(`dependsOn references unknown plugin id: ${dep}`)
      failed++
    }
  }
}

if (failed) {
  process.exit(1)
}

console.log('host-plugin dependsOn lint: ok')
