#!/usr/bin/env node
/**
 * Vendor SepzokStoreCore (+ OpenAppReplicaRpc) into the node plugins.
 * Source of truth remains apps/macos-store; re-run after Core changes.
 * The core Apple target does not compile these files.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const coreSrc = path.join(root, 'apps/macos-store/Sources/SepzokStoreReplica')
const rpcSrc = path.join(root, 'plugins/node-nearby/macos/OpenAppReplicaRpc.swift')
const meshDir = path.join(root, 'plugins/node-mesh/ios')
const nearbyDir = path.join(root, 'plugins/node-nearby/ios')
const pbx = path.join(root, 'apps/ios-shell/Sepzok.xcodeproj/project.pbxproj')

const SKIP = new Set([
  'ReplicaControlServer.swift',
  'ReplicaOwnerAdopt.swift',
  // iOS DeliveryCache still contains spill and uses the runtime URL prefix.
  'DeliveryCacheSpill.swift',
])

const MESH = new Set([
  'CapabilityRegistry.swift',
  'CapabilityVerdict.swift',
  'MineHostCapabilityMesh.swift',
  'DeliveryCache.swift',
  'SlotAlias.swift',
  'SessionDataHttp.swift',
])

const NEARBY = new Set([
  'LanAddress.swift',
  'MineClaimBroker.swift',
  'OapBeacon.swift',
  'OapBleLink.swift',
  'OapBleWire.swift',
  'PackageStore.swift',
  'PairBroker.swift',
  'ReplicaClient.swift',
  'ReplicaHost.swift',
  'ReplicaHttp.swift',
  'SpeechRecordProbeMath.swift',
  'StorageRecords.swift',
  'WorkspaceAppCatalog.swift',
])

fs.mkdirSync(meshDir, { recursive: true })
fs.mkdirSync(nearbyDir, { recursive: true })

const copied = []
for (const name of fs.readdirSync(coreSrc).filter((n) => n.endsWith('.swift')).sort()) {
  if (SKIP.has(name)) continue
  const destDir = MESH.has(name) ? meshDir : NEARBY.has(name) ? nearbyDir : ''
  if (!destDir) throw new Error(`unmapped store core file ${name}`)
  fs.copyFileSync(path.join(coreSrc, name), path.join(destDir, name))
  copied.push(name)
}

let rpc = fs.readFileSync(rpcSrc, 'utf8')
rpc = rpc.replace(/^import SepzokStoreCore\n/m, '')
fs.writeFileSync(path.join(nearbyDir, 'OpenAppReplicaRpc.swift'), rpc)
copied.push('OpenAppReplicaRpc.swift')

let proj = fs.readFileSync(pbx, 'utf8')
proj = proj.replace(
  /\/\* Begin ios-replica-vendor-build \*\/[\s\S]*?\/\* End ios-replica-vendor-build \*\/\n?/g,
  '',
)
proj = proj.replace(
  /\/\* Begin ios-replica-vendor-refs \*\/[\s\S]*?\/\* End ios-replica-vendor-refs \*\/\n?/g,
  '',
)
proj = proj.replace(
  /\/\* Begin ios-replica-vendor-sources \*\/[\s\S]*?\/\* End ios-replica-vendor-sources \*\/\n?/g,
  '',
)
proj = proj.replace(/^\t\t\t\tF1[0-9A-Fa-f]{22} \/\* .+ in Sources \*\/,\n/gm, '')
proj = proj.replace(/^\t\t\t\tF10000000000000000000900 \/\* Replica \*\/,\n/gm, '')
fs.writeFileSync(pbx, proj)

console.log(`vendored ${copied.length} swift files into node plugins`)
