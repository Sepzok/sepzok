import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { PRODUCT_REPLICA_PREFS_SUITE } from '../../../scripts/lib/sepzok-replica-owner-env.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, '..')
const repoRoot = join(pluginRoot, '../..')

describe('DSH Mac install base · StoreCore owner', () => {
  it('host-service and start pin product prefs suite (not macos-shell)', () => {
    const host = readFileSync(join(pluginRoot, 'scripts/host-service.mjs'), 'utf8')
    const start = readFileSync(join(pluginRoot, 'scripts/start.mjs'), 'utf8')
    assert.match(host, /productReplicaOwnerEnv/)
    assert.match(start, /productReplicaOwnerEnv/)
    assert.match(start, /__sepzok_replica\/ok/)
    assert.doesNotMatch(host, /macos-shell/)
    assert.doesNotMatch(start, /macos-shell/)
    assert.equal(PRODUCT_REPLICA_PREFS_SUITE, 'sepzok.store.headless.product')
  })

  it('does not inject a fake SepzokMac bridge into the plugin iframe path', () => {
    const client = readFileSync(join(pluginRoot, 'lib/client.js'), 'utf8')
    assert.doesNotMatch(client, /SepzokMac\s*=/)
    assert.doesNotMatch(client, /openAppReplicaRpc\s*:/)
  })

  it('macos-store keeps native SepzokMac openAppReplicaRpc for Desktop', () => {
    const bridge = readFileSync(
      join(repoRoot, 'apps/macos-store/Sources/SepzokStore/BridgeScript.swift'),
      'utf8',
    )
    assert.match(bridge, /openAppReplicaRpc/)
    assert.match(bridge, /__tokenRpc\('openAppReplicaRpc'/)
  })
})
