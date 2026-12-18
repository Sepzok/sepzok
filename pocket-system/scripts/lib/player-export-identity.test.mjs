import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..')
const playerRes = join(
  repo,
  'apps/mobile-shell/android/app/src/player',
)
const brand = /随造|造格|Sepzok|Sepzap|ZaoGet|Suizao/

describe('player export identity', () => {
  it('player resources do not name the publisher', () => {
    for (const rel of ['res/values/strings.xml', 'res/values-en/strings.xml']) {
      const text = readFileSync(join(playerRes, rel), 'utf8')
      assert.doesNotMatch(text, brand, rel)
    }
    const manifest = readFileSync(join(playerRes, 'AndroidManifest.xml'), 'utf8')
    assert.doesNotMatch(manifest, /player_made_with|android:description|用随造做出/)
  })

  it('pack signing does not hard-code a publisher certificate name', () => {
    const core = readFileSync(
      join(repo, 'plugins/pack-apk/android/src/main/kotlin/app/sepzok/plugin/pack/AppPackerCore.kt'),
      'utf8',
    )
    const desktop = readFileSync(join(here, 'desktop-pack-apk-host.mjs'), 'utf8')
    const pem = readFileSync(join(here, 'player-pack-cert.mjs'), 'utf8')
    assert.doesNotMatch(core, /Sepzok Player/)
    assert.doesNotMatch(desktop, /Sepzok Player/)
    assert.doesNotMatch(pem, /Sepzok Player/)
    assert.match(core, /PackSignerName\.commonName/)
    assert.match(desktop, /packSignerCommonName/)
  })
})
