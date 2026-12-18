#!/usr/bin/env node
/**
 * Write count baselines downward.
 *   npm run plugin:ratchet -- --lower
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lowerGuardBaselines } from './guards/index.mjs'
import { requireAssemblyRoot } from './assembly-root.mjs'

const openRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const assemblyRoot = requireAssemblyRoot()

if (!process.argv.includes('--lower')) {
  console.error('用法：npm run plugin:ratchet -- --lower')
  process.exit(1)
}

const plans = lowerGuardBaselines({ openRoot, assemblyRoot })
if (plans.some((plan) => !plan.ok)) {
  for (const plan of plans) {
    if (plan.ok) continue
    console.error(`plugin ratchet: ${plan.file} 拒绝上调`)
    for (const line of plan.raised) console.error(`  ${line}`)
  }
  process.exit(1)
}

let wrote = false
for (const plan of plans) {
  if (!plan.diff.length) continue
  wrote = true
  console.log(`plugin ratchet: lowered ${plan.file}`)
  for (const line of plan.diff) console.log(`  ${line}`)
}
if (!wrote) console.log('plugin ratchet: baselines already match')
