import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ALERT_FIRE,
  LEGACY_PLACEHOLDER_PACKAGE,
  PLACEHOLDER_PACKAGE,
  REMIND_FIRE,
  packageNameFor,
  padVersionName,
} from './player-package-rewriter.mjs'
import { detectPlaceholderLength, rewritePlayerZipEntry } from './player-zip-rewriter.mjs'
import { ZIP_DEFLATED, writeZipEntries } from './apk-zip.mjs'

describe('player zip rewriter', () => {
  it('leaves DEX bytes untouched even when package placeholder is present', () => {
    const pkg = packageNameFor('dex-skip')
    const dex = Buffer.from(`dex\n${PLACEHOLDER_PACKAGE}`, 'utf8')
    const out = rewritePlayerZipEntry(
      'classes3.dex',
      dex,
      {
        packageJson: '{}',
        name: '试玩',
        appId: 'id',
        packageName: pkg,
        versionCode: 1,
        versionName: padVersionName('1.0.0'),
      },
      new Set(),
      () => Buffer.from([0]),
    )
    assert.equal(out.equals(dex), true)
  })

  it('does not rewrite protected alarm actions in the manifest', () => {
    const pkg = packageNameFor('alert')
    const raw = Buffer.from(
      `${PLACEHOLDER_PACKAGE}|${ALERT_FIRE}|${REMIND_FIRE}`,
      'utf8',
    )
    const out = rewritePlayerZipEntry(
      'AndroidManifest.xml',
      raw,
      {
        packageJson: '{}',
        name: '名',
        appId: 'id',
        packageName: pkg,
        versionCode: 1,
        versionName: padVersionName('1.0.0'),
      },
      new Set(),
      () => Buffer.from([0]),
    )
    assert.equal(out.toString('utf8').includes(ALERT_FIRE), true)
    assert.equal(out.toString('utf8').includes(PLACEHOLDER_PACKAGE), false)
  })

  it('detectPlaceholderLengthReadsNewAndLegacyManifests', () => {
    const next = writeZipEntries([
      {
        name: 'AndroidManifest.xml',
        method: ZIP_DEFLATED,
        data: Buffer.from(PLACEHOLDER_PACKAGE, 'utf8'),
      },
    ])
    assert.equal(detectPlaceholderLength(next), 30)
    const legacy = writeZipEntries([
      {
        name: 'AndroidManifest.xml',
        method: ZIP_DEFLATED,
        data: Buffer.from(LEGACY_PLACEHOLDER_PACKAGE, 'utf8'),
      },
    ])
    assert.equal(detectPlaceholderLength(legacy), 28)
  })
})
