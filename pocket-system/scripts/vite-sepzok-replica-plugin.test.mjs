import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginSrc = readFileSync(join(here, 'vite-sepzok-replica-plugin.mjs'), 'utf8')

describe('vite-sepzok-replica-plugin product owner', () => {
  it('starts product headless via macos-store.sh (ReplicaOwner.app path)', () => {
    assert.match(pluginSrc, /macos-store\.sh/)
    assert.match(pluginSrc, /headless/)
    assert.match(pluginSrc, /SEPZOK_PREFS_SUITE/)
    assert.match(pluginSrc, /PRODUCT_REPLICA_PREFS_SUITE/)
    assert.match(pluginSrc, /PRODUCT_PREFS_SUITE/)
    assert.match(pluginSrc, /SEPZOK_DATA_DIR/)
    assert.match(pluginSrc, /__sepzok_replica\/ok/)
    assert.match(pluginSrc, /__sepzok_replica\/rpc/)
    assert.match(pluginSrc, /replica-owner\.json/)
    assert.match(pluginSrc, /adoptExistingOwner/)
    assert.match(pluginSrc, /\/control\/set-exposed/)
    assert.match(pluginSrc, /forgetPeer/)
    assert.match(pluginSrc, /\/control\/forget-peer/)
    assert.match(pluginSrc, /setAutoConnect/)
    assert.match(pluginSrc, /setPeerAffinity/)
    assert.doesNotMatch(pluginSrc, /macos-shell/)
    assert.doesNotMatch(pluginSrc, /dev:macos-shell/)
    const storeSh = readFileSync(join(here, 'macos-store.sh'), 'utf8')
    assert.match(storeSh, /SepzokReplicaOwner\.app/)
    assert.match(storeSh, /package-sepzok-replica-owner\.sh/)
  })

  it('does not treat env-less headless READY as the product default path', () => {
    // Product spawn always sets SEPZOK_DATA_DIR + SEPZOK_PREFS_SUITE.
    assert.match(
      pluginSrc,
      /SEPZOK_DATA_DIR:\s*dataRoot[\s\S]*?SEPZOK_PREFS_SUITE:\s*PRODUCT_PREFS_SUITE/,
    )
  })

  it('configureServer does not await headless (listen before READY)', () => {
    assert.match(pluginSrc, /configureServer\(server\)/)
    assert.match(pluginSrc, /attachReplicaMiddleware\(server\)/)
    assert.match(pluginSrc, /void startProductHeadless\(dataRoot\)/)
    // Must not block Vite HTTP on owner READY.
    assert.doesNotMatch(
      pluginSrc,
      /async configureServer[\s\S]*await startProductHeadless/,
    )
  })
})
