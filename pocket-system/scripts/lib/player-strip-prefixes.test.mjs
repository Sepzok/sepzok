import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertStripAssetPrefix,
  isStrippedAssetEntry,
  normalizeStripAssetPrefixes,
} from './player-strip-prefixes.mjs'
import { exportMeta } from './player-zip-rewriter.mjs'

describe('player strip asset prefixes', () => {
  it('accepts a well-formed prefix', () => {
    assert.equal(assertStripAssetPrefix('assets/sherpa-onnx/'), 'assets/sherpa-onnx/')
  })

  it('rejects prefixes outside assets/, without a trailing slash, with .., or in the meta dir', () => {
    assert.throws(() => assertStripAssetPrefix('lib/sherpa/'), /assets\//)
    assert.throws(() => assertStripAssetPrefix('assets/sherpa-onnx'), /结尾/)
    assert.throws(() => assertStripAssetPrefix('assets/../classes/'), /\.\./)
    assert.throws(() => assertStripAssetPrefix('assets/player/'), /assets\/player\//)
    assert.throws(() => assertStripAssetPrefix('assets/'), /assets\/player\//)
    assert.throws(() => assertStripAssetPrefix(3), /字符串/)
  })

  it('treats a missing value as no strip and refuses a non-array', () => {
    assert.deepEqual(normalizeStripAssetPrefixes(undefined), [])
    assert.deepEqual(normalizeStripAssetPrefixes(null), [])
    assert.deepEqual(normalizeStripAssetPrefixes([]), [])
    assert.throws(() => normalizeStripAssetPrefixes('assets/sherpa-onnx/'), /数组/)
  })

  it('dedupes and sorts normalized prefixes', () => {
    assert.deepEqual(
      normalizeStripAssetPrefixes(['assets/b/', 'assets/a/', 'assets/a/']),
      ['assets/a/', 'assets/b/'],
    )
  })

  it('matches only entries that start with a stripped prefix', () => {
    const prefixes = ['assets/sherpa-onnx/']
    assert.equal(isStrippedAssetEntry('assets/sherpa-onnx/sherpa-onnx-tts.js', prefixes), true)
    assert.equal(isStrippedAssetEntry('assets/sherpa-onnx-other/x.js', prefixes), false)
    assert.equal(isStrippedAssetEntry('assets/assets/a.png', prefixes), false)
    assert.equal(isStrippedAssetEntry('assets/sherpa-onnx/x.js', []), false)
  })

  it('records the stripped prefixes in export-meta', () => {
    const meta = JSON.parse(
      exportMeta(
        { appId: 'a', name: 'n', packageName: 'p.x', versionCode: 2, versionName: '1.0' },
        ['assets/sherpa-onnx/'],
      ).toString('utf8'),
    )
    assert.deepEqual(meta.strippedAssetPrefixes, ['assets/sherpa-onnx/'])
    const none = JSON.parse(
      exportMeta({ appId: 'a', name: 'n', packageName: 'p.x', versionCode: 2, versionName: '1.0' }).toString('utf8'),
    )
    assert.deepEqual(none.strippedAssetPrefixes, [])
  })
})
