import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { PLAYER_TEMPLATE_PROFILE_ID, PLAYER_FIT_CAPABILITY } from './capabilityFitTable.ts'
import { PLAYER_ASSET_PROFILE, PLAYER_TEMPLATE_PLUGIN_IDS } from './playerAssetProfile.generated.ts'
import { playerStripAssetPrefixes } from './packStripAssets.ts'

const SHERPA = 'assets/sherpa-onnx/'

function app(
  partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>,
): PocketApp {
  return {
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

function requesting(...connectionIds: string[]): PocketApp {
  return app({
    id: 'a',
    name: 'a',
    requestedCapabilities: connectionIds.map((connectionId) => ({
      provider: 'host',
      connectionId,
    })) as PocketApp['requestedCapabilities'],
  })
}

describe('playerStripAssetPrefixes', () => {
  it('strips the speech assets for a media-only app', () => {
    const prefixes = playerStripAssetPrefixes(requesting('sepzok-media'))
    assert.ok(prefixes.includes(SHERPA))
  })

  it('keeps the speech assets when the app requests sepzok-speech', () => {
    const prefixes = playerStripAssetPrefixes(requesting('sepzok-media', 'sepzok-speech'))
    assert.equal(prefixes.includes(SHERPA), false)
  })

  it('strips nothing when the app requests a connection id the table does not know', () => {
    assert.deepEqual(playerStripAssetPrefixes(requesting('sepzok-media', 'vendor-unknown-x')), [])
  })

  it('strips nothing when the app requests an unknown provider connection', () => {
    const prefixes = playerStripAssetPrefixes(
      app({
        id: 'm',
        name: 'm',
        requestedCapabilities: [
          { provider: 'mcp', connectionId: 'some-external-server' },
        ] as PocketApp['requestedCapabilities'],
      }),
    )
    assert.deepEqual(prefixes, [])
  })

  it('returns sorted unique prefixes', () => {
    const prefixes = playerStripAssetPrefixes(requesting())
    assert.deepEqual(prefixes, [...new Set(prefixes)].sort())
  })
})

describe('PLAYER_ASSET_PROFILE consistency', () => {
  it('every profile plugin id is on the template channel', () => {
    for (const row of PLAYER_ASSET_PROFILE) {
      assert.ok(
        PLAYER_TEMPLATE_PLUGIN_IDS.includes(row.pluginId),
        `${row.pluginId} is not on ${PLAYER_TEMPLATE_PROFILE_ID}`,
      )
    }
  })

  it('the speech plugin owns the sherpa prefix and provides the speech capability', () => {
    const row = PLAYER_ASSET_PROFILE.find((r) => r.pluginId === 'ondevice-engine-sherpa')
    assert.ok(row)
    assert.deepEqual(row.prefixes, [SHERPA])
    assert.deepEqual(row.capabilities, ['ondevice.speech'])
    assert.equal(PLAYER_FIT_CAPABILITY['sepzok-speech'], 'ondevice.speech')
  })

  it('the generated profile matches the template channel and plugin manifests', async () => {
    const { buildPlayerAssetProfile, renderPlayerAssetProfile } = await import(
      '../../../packages/plugin-tools/generate-player-asset-profile.mjs'
    )
    const { readFileSync } = await import('node:fs')
    const generated = readFileSync(
      new URL('./playerAssetProfile.generated.ts', import.meta.url),
      'utf8',
    )
    assert.equal(renderPlayerAssetProfile(buildPlayerAssetProfile()), generated)
  })
})
