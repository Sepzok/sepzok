import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const repo = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const contentView = join(
  repo,
  'apps/macos-store/Sources/SepzokStore/ContentView.swift',
)
const adopt = join(
  repo,
  'apps/macos-store/Sources/SepzokStoreCore/ReplicaOwnerAdopt.swift',
)
const controlServer = join(
  repo,
  'apps/macos-store/Sources/SepzokStoreCore/ReplicaControlServer.swift',
)
const openAppRpc = join(
  repo,
  'apps/macos-store/Sources/SepzokStore/HostCore/Host/OpenAppReplicaRpc.swift',
)

/** SPA methods that must proxy through loopback control when adopted. */
const ADOPT_CONTROL_ROUTES = [
  ['setAutoConnect', '/control/set-auto-connect'],
  ['setPeerAffinity', '/control/set-peer-affinity'],
  ['forgetPeer', '/control/forget-peer'],
  ['peerCatalog', '/control/peer-catalog'],
  ['pullPackage', '/control/pull-package'],
  ['pushPackage', '/control/push-package'],
  ['invokeAction', '/control/invoke-action'],
  ['hostCapabilities', '/control/host-capabilities'],
  ['hostRpc', '/control/host-rpc'],
  ['hostSession', '/control/host-session'],
  ['setMinePeer', '/control/set-mine-peer'],
  ['setHostShare', '/control/set-host-share'],
  ['getHostShare', '/control/get-host-share'],
  ['grantLinkedStorage', '/control/grant-linked-storage'],
]

describe('desk adopt contract (ContentView)', () => {
  it('adopts live control without start or meta rewrite', () => {
    const src = readFileSync(contentView, 'utf8')
    assert.match(src, /ReplicaOwnerAdopt\.controlAlive/)
    assert.match(src, /OpenAppReplicaRpc\(controlBase:/)
    assert.match(src, /replicaAdopted = true/)
    assert.match(src, /UserDefaults\(suiteName: ReplicaOwnerAdopt\.productPrefsSuite\)/)
    // stop must not delete meta when adopted
    assert.match(src, /if !replicaAdopted/)
    assert.doesNotMatch(
      src,
      /try host\.start[\s\S]{0,200}replica-owner\.json/,
    )
  })

  it('product suite matches headless env constant', () => {
    const adoptSrc = readFileSync(adopt, 'utf8')
    assert.match(adoptSrc, /productPrefsSuite = "sepzok\.store\.headless\.product"/)
    const env = readFileSync(
      join(repo, 'scripts/lib/sepzok-replica-owner-env.mjs'),
      'utf8',
    )
    assert.match(env, /PRODUCT_REPLICA_PREFS_SUITE = 'sepzok\.store\.headless\.product'/)
  })

  it('control server + adopt proxy cover forget/pull-push/host mesh', () => {
    const server = readFileSync(controlServer, 'utf8')
    const rpc = readFileSync(openAppRpc, 'utf8')
    const controlFn = rpc.slice(rpc.indexOf('private func controlRpc'))
    assert.ok(controlFn.length > 200, 'controlRpc missing')
    for (const [method, path] of ADOPT_CONTROL_ROUTES) {
      assert.match(server, new RegExp(path.replace(/\//g, '\\/')))
      const methodIdx = controlFn.indexOf(`case "${method}"`)
      assert.ok(methodIdx >= 0, `controlRpc missing case ${method}`)
      const nextCase = controlFn.indexOf('\n      case "', methodIdx + 1)
      const block = controlFn.slice(
        methodIdx,
        nextCase >= 0 ? nextCase : methodIdx + 800,
      )
      assert.ok(
        block.includes(path),
        `${method} must proxy ${path}`,
      )
    }
    assert.match(server, /acceptPair\([\s\S]{0,160}affinity:/)
    const acceptIdx = controlFn.indexOf('case "acceptPair"')
    assert.ok(acceptIdx >= 0)
    const acceptNext = controlFn.indexOf('\n      case "', acceptIdx + 1)
    const acceptBlock = controlFn.slice(
      acceptIdx,
      acceptNext >= 0 ? acceptNext : acceptIdx + 400,
    )
    assert.ok(acceptBlock.includes('"affinity"'), 'acceptPair control proxy must send affinity')
    assert.match(server, /cleanPulledPackageJson/)
  })
})
