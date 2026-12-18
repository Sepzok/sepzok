#!/usr/bin/env node
/**
 * Merge plugin legal fragments into a legal tree copy.
 * Usage: apply-legal-patches.mjs --channel <id> [--legal-root <dir>] [--out <dir>]
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { materializePatchedLegalForChannels } from './legal-patches.mjs'
import { resolveAssemblyRoot } from './assembly-root.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')

function readArg(flag) {
  const i = process.argv.indexOf(flag)
  if (i === -1 || i + 1 >= process.argv.length) return ''
  return process.argv[i + 1].trim()
}

const channelsArg = readArg('--channels')
const channelId = readArg('--channel')
const channelIds = channelsArg
  ? channelsArg.split(',').map((s) => s.trim()).filter(Boolean)
  : channelId
    ? [channelId]
    : []
if (channelIds.length === 0) {
  console.error('apply-legal-patches: --channel <id> or --channels a,b is required')
  process.exit(2)
}
const legalRoot = readArg('--legal-root') || join(openRoot, 'public/legal')
const outRoot = readArg('--out')
if (!outRoot) {
  console.error('apply-legal-patches: --out <dir> is required')
  process.exit(2)
}

materializePatchedLegalForChannels({
  openRoot,
  assemblyRoot: resolveAssemblyRoot(),
  legalRoot,
  outRoot,
  channelIds,
})
console.log(`apply-legal-patches: ${channelIds.join(',')} -> ${outRoot}`)