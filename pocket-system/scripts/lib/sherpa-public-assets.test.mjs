import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  pruneSherpaPublicFromDist,
  readSpaProductBudgetMeta,
  surfaceShipsSherpaPublic,
  writeSpaProductBudgetMeta,
  SHERPA_PUBLIC_DIR,
} from './sherpa-public-assets.mjs'

describe('sherpa-public-assets', () => {
  it('ships only when ondevice.speech is on', () => {
    assert.equal(surfaceShipsSherpaPublic({ 'ondevice.speech': 'on' }), true)
    assert.equal(surfaceShipsSherpaPublic({ 'ondevice.speech': 'off' }), false)
    assert.equal(surfaceShipsSherpaPublic({}), false)
  })

  it('prunes sherpa-onnx when speech is off', () => {
    const out = mkdtempSync(join(tmpdir(), 'sherpa-dist-'))
    const sherpa = join(out, SHERPA_PUBLIC_DIR)
    mkdirSync(sherpa, { recursive: true })
    writeFileSync(join(sherpa, 'marker.txt'), 'x')
    pruneSherpaPublicFromDist(out, false)
    assert.equal(existsSync(sherpa), false)
  })

  it('writes and reads spa product budget meta', () => {
    const out = mkdtempSync(join(tmpdir(), 'sherpa-meta-'))
    writeSpaProductBudgetMeta(out, {
      channelId: 'android-cn-store',
      shipsSherpaPublic: false,
      ondeviceSpeech: 'off',
    })
    assert.deepEqual(readSpaProductBudgetMeta(out), {
      channelId: 'android-cn-store',
      shipsSherpaPublic: false,
      ondeviceSpeech: 'off',
    })
  })
})