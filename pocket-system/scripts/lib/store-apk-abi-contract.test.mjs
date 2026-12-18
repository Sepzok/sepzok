/**
 * CN store packaging: fat 32/64 ABI on the store flavor only.
 * defaultConfig stays arm64-only so LLM-from-source (armv8.2) never targets v7a.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const gradle = join(root, 'apps/mobile-shell/android/app/build.gradle.kts')

describe('store APK ABI contract', () => {
  const text = readFileSync(gradle, 'utf8')

  it('defaultConfig abiFilters is arm64-v8a only (LLM-safe)', () => {
    const m = text.match(/ndk\s*\{\s*abiFilters\s*\+=\s*listOf\(([^)]+)\)\s*\}/)
    assert.ok(m, 'expected defaultConfig ndk.abiFilters listOf(...)')
    const listed = m[1]
    assert.match(listed, /"arm64-v8a"/)
    assert.doesNotMatch(listed, /armeabi-v7a/)
  })

  it('store flavor adds armeabi-v7a for CN store 32/64 packages', () => {
    const storeIdx = text.indexOf('create("store")')
    assert.ok(storeIdx >= 0, 'missing store product flavor')
    const nextFlavor = text.indexOf('create("dev")', storeIdx)
    assert.ok(nextFlavor > storeIdx, 'expected store block before create("dev")')
    const storeBlock = text.slice(storeIdx, nextFlavor)
    assert.match(
      storeBlock,
      /ndk\s*\{\s*abiFilters\s*\+=\s*"armeabi-v7a"\s*\}/,
      'store flavor must add armeabi-v7a (union with default arm64)',
    )
  })
})
