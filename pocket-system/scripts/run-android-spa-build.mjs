#!/usr/bin/env node
/**
 * Android / player SPA: tsc -b then vite, unless release already typechecked
 * (POCKET_SKIP_ANDROID_TSC=1). Default path still typechecks.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyLegalPatchesToDist } from '../packages/plugin-tools/legal-patches.mjs'
import { resolveAssemblyRoot } from '../packages/plugin-tools/assembly-root.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const mode = process.argv[2]
if (!mode) {
  console.error('usage: run-android-spa-build.mjs <vite-mode>')
  process.exit(2)
}

function run(bin, args) {
  const r = spawnSync(bin, args, {
    stdio: 'inherit',
    cwd: root,
    env: process.env,
  })
  if (r.status) process.exit(r.status === null ? 1 : r.status)
}

if (!process.env.VITE_CHANNEL_ID?.trim()) {
  console.error('Android SPA build requires VITE_CHANNEL_ID')
  process.exit(2)
}

if (process.env.POCKET_SKIP_ANDROID_TSC !== '1') {
  run(join(root, 'node_modules/.bin/tsc'), ['-b', '--pretty', 'false'])
} else {
  console.log('Skipping tsc -b (already typechecked this publish)')
}

run(join(root, 'node_modules/.bin/vite'), ['build', '--mode', mode])
const channelId = process.env.VITE_CHANNEL_ID?.trim()
if (channelId && resolveAssemblyRoot()) {
  applyLegalPatchesToDist({ openRoot: root, distRoot: join(root, 'dist'), channelId })
}
run(process.execPath, [join(root, 'scripts/check-dist-spa-chunks.mjs'), '--require'])
