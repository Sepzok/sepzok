#!/usr/bin/env node
/**
 * Fail when embedded Android Web assets are missing or older than web sources.
 * Gradle preBuild runs sync automatically; this guard catches drift before commit/CI.
 */

import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  androidAssetsDir,
  androidSyncManifestPath,
  computeAndroidWebInputDigest,
  readAndroidSyncManifest,
} from './lib/android-web-input-digest.mjs'
import { collectPointsOffersAssetFailures } from './lib/android-points-offers-assets.mjs'
import { loadChannelDocument } from './lib/android-channel-sync.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FIX = 'npm run sync:android   # or build APK via Gradle (auto-syncs before compile)'

async function sha256File(absPath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(absPath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

function fail(message) {
  console.error(`\nandroid-assets-freshness: ${message}`)
  console.error(`Fix: ${FIX}\n`)
  process.exit(1)
}

async function main() {
  const assetsDir = androidAssetsDir()
  const indexPath = path.join(assetsDir, 'index.html')

  try {
    await stat(indexPath)
  } catch {
    console.log(
      'android-assets-freshness: skip (no embedded bundle yet; run npm run sync:android before packaging APK)',
    )
    return
  }

  const manifest = await readAndroidSyncManifest()
  if (!manifest?.webInputDigest || !manifest?.bundles) {
    fail(
      `missing or invalid ${path.relative(process.cwd(), androidSyncManifestPath())} — run sync after upgrading Sepzok`,
    )
  }

  const currentDigest = await computeAndroidWebInputDigest()
  if (currentDigest !== manifest.webInputDigest) {
    fail(
      'web sources changed since last Android asset sync (input digest mismatch)',
    )
  }

  for (const [rel, expectedHash] of Object.entries(manifest.bundles)) {
    const abs = path.join(assetsDir, rel)
    try {
      await stat(abs)
    } catch {
      fail(`missing synced bundle ${rel}`)
    }
    const actual = await sha256File(abs)
    if (actual !== expectedHash) {
      fail(`bundle ${rel} hash mismatch (file changed without sync)`)
    }
  }

  const indexHtml = await readFile(indexPath, 'utf8')
  for (const rel of Object.keys(manifest.bundles)) {
    const name = path.basename(rel)
    if (!indexHtml.includes(name)) {
      fail(`index.html does not reference synced bundle ${name}`)
    }
  }

  const channelId = typeof manifest.channelId === 'string' ? manifest.channelId : ''
  if (channelId) {
    let pluginIds = []
    try {
      const channel = loadChannelDocument(ROOT, channelId)
      pluginIds = Array.isArray(channel.plugins) ? channel.plugins : []
    } catch (err) {
      fail(
        `cannot load channel ${channelId} for points-offers asset check: ${
          err instanceof Error ? err.message : String(err)
        }`,
      )
    }
    const assetsJsDir = path.join(assetsDir, 'assets')
    let assetsText = ''
    try {
      const names = await readdir(assetsJsDir)
      for (const name of names) {
        if (!name.endsWith('.js')) continue
        assetsText += await readFile(path.join(assetsJsDir, name), 'utf8')
      }
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
        fail('synced assets/ directory missing')
      }
      throw err
    }
    const offerFailures = collectPointsOffersAssetFailures(assetsText, { channelId, pluginIds })
    if (offerFailures.length) {
      fail(offerFailures.join('\n'))
    }
  }

  console.log(
    `android-assets-freshness: OK (synced ${manifest.syncedAt}, ${Object.keys(manifest.bundles).length} bundles)`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
