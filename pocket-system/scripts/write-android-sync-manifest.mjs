#!/usr/bin/env node
/**
 * Write .pocket-android-sync.json after copying dist → Android assets.
 */

import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  androidAssetsDir,
  androidSyncManifestPath,
  computeAndroidWebInputDigest,
} from './lib/android-web-input-digest.mjs'

async function sha256File(absPath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(absPath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

function extractBundleRefs(html) {
  const refs = new Set()
  for (const match of html.matchAll(/\/assets\/([a-zA-Z0-9_.-]+)/g)) {
    refs.add(`assets/${match[1]}`)
  }
  return [...refs].sort()
}

async function main() {
  const assetsDir = androidAssetsDir()
  const indexPath = path.join(assetsDir, 'index.html')
  const html = await readFile(indexPath, 'utf8')
  const bundleRefs = extractBundleRefs(html)
  if (!bundleRefs.length) {
    throw new Error(`no /assets/ bundles found in ${indexPath}`)
  }

  const bundles = {}
  for (const rel of bundleRefs) {
    bundles[rel] = await sha256File(path.join(assetsDir, rel))
  }

  const manifest = {
    version: 1,
    syncedAt: new Date().toISOString(),
    channelId: process.env.VITE_CHANNEL_ID || '',
    webInputDigest: await computeAndroidWebInputDigest(),
    bundles,
  }

  await writeFile(androidSyncManifestPath(), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  console.log(`Wrote ${path.relative(process.cwd(), androidSyncManifestPath())}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
