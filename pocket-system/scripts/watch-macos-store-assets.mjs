#!/usr/bin/env node
/**
 * Watch Vite macos build and copy each successful pack into
 * apps/macos-store/Sources/SepzokStore/www (stamp file for native reload).
 */
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const www = join(root, 'apps/macos-store/Sources/SepzokStore/www')
const stampName = '.macos-sync-stamp'
const denyScript = join(root, 'scripts/check-android-pack-deny.mjs')

function clearWww() {
  mkdirSync(www, { recursive: true })
  for (const name of readdirSync(www)) {
    if (name === '.gitkeep') continue
    rmSync(join(www, name), { recursive: true, force: true })
  }
}

function copyWww() {
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('macos watch: dist/index.html missing after build')
    return
  }
  clearWww()
  cpSync(dist, www, { recursive: true })
  const deny = spawnSync(
    process.execPath,
    [denyScript, '--strip-and-assert', www],
    { cwd: root, stdio: 'inherit' },
  )
  if (deny.status !== 0) {
    console.error('macos watch: pack-deny strip failed')
    return
  }
  writeFileSync(join(www, stampName), `${Date.now()}\n`, 'utf8')
  console.log(`macos watch: synced → ${www}`)
}

const watcher = await build({
  configFile: join(root, 'vite.config.ts'),
  mode: 'macos',
  build: {
    watch: {
      // Avoid thrashing on generated/test noise under src.
      exclude: ['**/node_modules/**', '**/.git/**', '**/dist/**'],
    },
  },
  plugins: [
    {
      name: 'macos-www-sync',
      closeBundle() {
        copyWww()
      },
    },
  ],
})

if (!watcher) {
  // Non-watch fallback (should not happen when build.watch is set).
  copyWww()
}
