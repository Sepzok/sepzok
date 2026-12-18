#!/usr/bin/env node
/**
 * Hard gate: Sepzok host tooling siblings must stay Cordis-only (no module.json).
 * Putting module.json on these packages re-enters Apps catalog and every-space install paths.
 *
 * Also: start.mjs must wire resolveHostToolingPluginRoots into dsh plugin add.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  HOST_TOOLING_SIBLINGS,
  resolveHostToolingPluginRoots,
} from './resolve-host-tooling-plugins.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const siblingsRoot = join(here, '../../../..')

export function assertHostToolingHasNoModuleJson(root = siblingsRoot) {
  /** @type {string[]} */
  const bad = []
  for (const row of HOST_TOOLING_SIBLINGS) {
    const dir = join(root, row.dirName)
    if (!existsSync(join(dir, 'package.json'))) continue
    if (existsSync(join(dir, 'module.json'))) {
      bad.push(
        `${row.dirName}: has module.json (${row.reason}). Remove module.json/data.json; keep Cordis-only.`,
      )
    }
    if (existsSync(join(dir, 'data.json'))) {
      bad.push(`${row.dirName}: has data.json — host tooling is not a space data module`)
    }
  }
  return bad
}

export function assertStartWiresHostTooling(startPath = join(here, 'start.mjs')) {
  const text = readFileSync(startPath, 'utf8')
  if (!text.includes('resolveHostToolingPluginRoots')) {
    return 'start.mjs must call resolveHostToolingPluginRoots and add those packages via dsh plugin add'
  }
  if (!text.includes('resolve-host-tooling-plugins')) {
    return 'start.mjs must import resolve-host-tooling-plugins.mjs'
  }
  return ''
}

export function assertPackBenchPathGate(packBenchRoot = join(siblingsRoot, 'dsh-pack-bench')) {
  const indexPath = join(packBenchRoot, 'src/client/index.tsx')
  if (!existsSync(indexPath)) return 'dsh-pack-bench client index missing'
  const text = readFileSync(indexPath, 'utf8')
  if (!text.includes('isDevAssemblyPath')) {
    return 'dsh-pack-bench must gate the rail entry with isDevAssemblyPath (开发空间 / pocket-system)'
  }
  if (/\.registerProjectAddonView\s*\(/.test(text)) {
    return 'dsh-pack-bench must not call registerProjectAddonView (would appear under every space Views folder)'
  }
  return ''
}

function main() {
  const bad = assertHostToolingHasNoModuleJson()
  for (const row of bad) console.error(`FAIL: ${row}`)
  const startBad = assertStartWiresHostTooling()
  if (startBad) console.error(`FAIL: ${startBad}`)
  // Community checkouts contain only the host, channels and plugins.
  // If the tooling sibling is present, require its full client path gate.
  const requireBench = !process.argv.includes('--community') || existsSync(join(siblingsRoot, 'dsh-pack-bench'))
  const gateBad = requireBench ? assertPackBenchPathGate() : ''
  if (gateBad) console.error(`FAIL: ${gateBad}`)
  const roots = resolveHostToolingPluginRoots()
  if (existsSync(join(siblingsRoot, 'dsh-pack-bench/package.json')) && !roots.length) {
    console.error('FAIL: dsh-pack-bench exists but resolveHostToolingPluginRoots returned empty')
    process.exit(2)
  }
  if (bad.length || startBad || gateBad) process.exit(2)
  console.log(
    `ok: host tooling Cordis-only (${HOST_TOOLING_SIBLINGS.map((r) => r.dirName).join(', ')}); start wires ${roots.map((r) => r.split('/').pop()).join(', ') || 'none present'}`,
  )
}

const isDirect =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]

if (isDirect) {
  main()
}
