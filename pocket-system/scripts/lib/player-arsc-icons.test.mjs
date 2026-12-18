import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readZipEntries } from './apk-zip.mjs'
import { arscLauncherZipPaths, launcherSizeForZipPath } from './player-arsc-icons.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const template = join(
  here,
  '../../plugins/pack-apk/android/src/main/assets/player-template.apk',
)

describe('player arsc icons', () => {
  it('returns no launcher paths for empty input', () => {
    assert.equal(arscLauncherZipPaths(null).size, 0)
    assert.equal(arscLauncherZipPaths(Buffer.alloc(4)).size, 0)
  })

  it('maps named mipmap paths to pixel sizes', () => {
    assert.equal(launcherSizeForZipPath('res/mipmap-mdpi/ic_launcher.png'), 48)
    assert.equal(launcherSizeForZipPath('res/mipmap-xxxhdpi/ic_launcher.png'), 192)
    assert.equal(launcherSizeForZipPath('res/drawable/ic_launcher.png'), 96)
  })

  it('reads launcher zip paths from a local player template when present', () => {
    if (!existsSync(template)) return
    const zip = readFileSync(template)
    const arsc = readZipEntries(zip).find((row) => row.name === 'resources.arsc')
    assert.ok(arsc)
    const paths = arscLauncherZipPaths(arsc.data)
    assert.ok(paths.size > 0)
    for (const path of paths) {
      assert.match(path, /^res\/.+\.png$/)
    }
  })
})
