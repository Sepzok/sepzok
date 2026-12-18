import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  loadPlayerStrippedCapabilities,
  resetPlayerStrippedCapabilitiesForTest,
  strippedCapabilityForConnection,
  strippedCapabilityIds,
} from './strippedCapabilities.ts'

function metaFetch(status: number, body?: unknown): typeof fetch {
  return (async () =>
    new Response(body === undefined ? null : JSON.stringify(body), { status })) as typeof fetch
}

describe('stripped capabilities of a packed player', () => {
  beforeEach(() => resetPlayerStrippedCapabilitiesForTest())

  it('maps dropped sherpa assets to the speech capability', () => {
    assert.deepEqual([...strippedCapabilityIds(['assets/sherpa-onnx/'])], ['ondevice.speech'])
    assert.deepEqual([...strippedCapabilityIds([])], [])
  })

  it('finds the capability behind a connection id only when it was dropped', () => {
    const stripped = strippedCapabilityIds(['assets/sherpa-onnx/'])
    assert.equal(strippedCapabilityForConnection('sepzok-speech', stripped), 'ondevice.speech')
    assert.equal(strippedCapabilityForConnection('sepzok-image', stripped), null)
    assert.equal(strippedCapabilityForConnection('sepzok-media', stripped), null)
  })

  it('reads the dropped list from export-meta', async () => {
    const set = await loadPlayerStrippedCapabilities(
      metaFetch(200, { strippedAssetPrefixes: ['assets/sherpa-onnx/'] }),
    )
    assert.ok(set.has('ondevice.speech'))
  })

  it('treats a pack from before stripping as nothing dropped', async () => {
    assert.equal((await loadPlayerStrippedCapabilities(metaFetch(404))).size, 0)
    resetPlayerStrippedCapabilitiesForTest()
    assert.equal((await loadPlayerStrippedCapabilities(metaFetch(200, { id: 'a' }))).size, 0)
  })

  it('fails when export-meta cannot be read or is malformed', async () => {
    await assert.rejects(loadPlayerStrippedCapabilities(metaFetch(500)), /player_meta_unreadable/)
    await assert.rejects(
      loadPlayerStrippedCapabilities(metaFetch(200, { strippedAssetPrefixes: 'x' })),
      /bad_stripped/,
    )
  })
})
