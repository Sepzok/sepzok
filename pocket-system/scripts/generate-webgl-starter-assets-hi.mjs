#!/usr/bin/env node
/**
 * Generate src/lib/presets/webgl-shared/starterAssetsHi.js
 * Thin wrapper → scripts/generate-webgl-starter-assets.mjs --hi
 *
 * Usage: node scripts/generate-webgl-starter-assets-hi.mjs
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = dirname(fileURLToPath(import.meta.url))
const script = join(dir, 'generate-webgl-starter-assets.mjs')
const r = spawnSync(process.execPath, [script, '--hi'], { stdio: 'inherit' })
process.exit(r.status ?? 1)
