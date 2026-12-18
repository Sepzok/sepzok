#!/usr/bin/env node
/**
 * prebuild* entry: stamp official packs + kit catalog.
 * Release already stamped once; skip when POCKET_SKIP_PACKAGES_STAMP=1.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

if (process.env.POCKET_SKIP_PACKAGES_STAMP === '1') {
  console.log('Skipping packages:stamp (already stamped this publish)')
  process.exit(0)
}

const r = spawnSync('npm', ['run', 'packages:stamp'], {
  stdio: 'inherit',
  cwd: root,
  env: process.env,
})
process.exit(r.status === null ? 1 : r.status)
