#!/usr/bin/env node
/**
 * Fail when install-package assets (or a built APK) still contain help media.
 *
 * Usage:
 *   node scripts/check-android-pack-deny.mjs
 *   node scripts/check-android-pack-deny.mjs --apk path/to.apk
 *   node scripts/check-android-pack-deny.mjs --strip-and-assert <assetsRoot>
 *   node scripts/check-android-pack-deny.mjs --assert <assetsRoot>
 */

import { stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { androidAssetsDir, readAndroidSyncManifest } from './lib/android-web-input-digest.mjs'
import {
  stripAndAssertHelpDocAssets,
  violationsInApk,
  violationsInDir,
} from './lib/android-pack-deny.mjs'
import { channelKeepsIllustratedMedia } from './lib/help-media-assets.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function fail(lines) {
  console.error('\nandroid-pack-deny: forbidden help media in install package')
  for (const line of lines) console.error(`  ${line}`)
  console.error(
    'Fix: channels that do not both list help-media and carry an open channel id keep illustrated.json only.\n',
  )
  process.exit(1)
}

function mediaOptions(channelId) {
  return { media: channelKeepsIllustratedMedia(ROOT, channelId) }
}

function usage() {
  console.error(
    `usage:
  node scripts/check-android-pack-deny.mjs
  node scripts/check-android-pack-deny.mjs --apk <app.apk>
  node scripts/check-android-pack-deny.mjs --strip-and-assert <assetsRoot>
  node scripts/check-android-pack-deny.mjs --assert <assetsRoot>`,
  )
  process.exit(2)
}

async function main() {
  const args = process.argv.slice(2)
  if (args.length === 0) {
    const assetsDir = androidAssetsDir()
    const indexPath = path.join(assetsDir, 'index.html')
    try {
      await stat(indexPath)
    } catch {
      console.log(
        'android-pack-deny: skip (no embedded bundle yet; run npm run sync:android before packaging APK)',
      )
      return
    }
    const manifest = await readAndroidSyncManifest()
    const hits = await violationsInDir(assetsDir, mediaOptions(manifest?.channelId || process.env.VITE_CHANNEL_ID || ''))
    if (hits.length) fail(hits)
    console.log('android-pack-deny: OK (help/doc_assets allowlist)')
    return
  }

  if (args[0] === '--apk') {
    if (args.length !== 2) usage()
    const apk = path.resolve(args[1])
    try {
      await stat(apk)
    } catch {
      console.error(`android-pack-deny: missing ${apk}`)
      process.exit(2)
    }
    const hits = await violationsInApk(apk, apk, mediaOptions(process.env.VITE_CHANNEL_ID || ''))
    if (hits.length) fail(hits)
    console.log(`android-pack-deny: OK (${path.relative(ROOT, apk) || apk})`)
    return
  }

  if (args[0] === '--strip-and-assert') {
    if (args.length !== 2) usage()
    const root = path.resolve(args[1])
    const hits = await stripAndAssertHelpDocAssets(root, mediaOptions(process.env.VITE_CHANNEL_ID || ''))
    if (hits.length) fail(hits)
    console.log(
      `android-pack-deny: stripped+OK (${path.relative(ROOT, root) || root})`,
    )
    return
  }

  if (args[0] === '--assert') {
    if (args.length !== 2) usage()
    const root = path.resolve(args[1])
    const hits = await violationsInDir(root, mediaOptions(process.env.VITE_CHANNEL_ID || ''))
    if (hits.length) fail(hits)
    console.log(`android-pack-deny: OK (${path.relative(ROOT, root) || root})`)
    return
  }

  usage()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
