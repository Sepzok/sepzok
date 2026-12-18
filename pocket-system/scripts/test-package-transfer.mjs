/**
 * Contract tests for nearby transfer v2 + link-install ban.
 * Run: node scripts/test-package-transfer.mjs
 *
 * JS types keep the current join prefix and `_sepzok-xfer`.
 * Native startPresence / startSendFiles / file kind markers stay in the
 * Android and iOS files until those lanes move with the plugin.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

test('JS transport exposes v2 presence/file RPCs as member calls', () => {
  const transport = readFileSync(
    join(root, 'plugins/nearby-transfer/web/packageTransfer/transport.ts'),
    'utf8',
  )
  assert.match(transport, /packageTransferRpc/)
  assert.match(transport, /sepzok-transfer-native/)
  assert.match(transport, /unavailable/)
  assert.match(transport, /startPresence/)
  assert.match(transport, /stopPresence/)
  assert.match(transport, /listPeers/)
  assert.match(transport, /pickFiles/)
  assert.match(transport, /startSendFiles/)
  assert.match(transport, /offerToPeer/)
  assert.match(transport, /respondOffer/)
  assert.match(transport, /startPick/)
  assert.match(transport, /pickApp/)
  assert.match(transport, /fulfillPick/)
  assert.match(transport, /probeLocalDataStore/)
  assert.match(transport, /start-send-files/)
  assert.match(transport, /BrowserNearbyReceive/)
  assert.match(transport, /android\.packageTransferRpc\(/)
  assert.match(transport, /ios\.packageTransferRpc\(/)
  assert.doesNotMatch(
    transport,
    /const\s+\w+\s*=\s*(?:window\.)?(?:SepzokAndroid|android|ios)\?\.packageTransferRpc/,
  )
})

test('JS types keep v1 join prefix and document file vs pocket-app limits', () => {
  const types = readFileSync(
    join(root, 'src/lib/transferTypes.ts'),
    'utf8',
  )
  assert.match(types, /sepzok-transfer:v1:/)
  assert.match(types, /_sepzok-xfer/)
  assert.match(types, /TRANSFER_MAX_PACKAGE_BYTES = 4 \* 1024 \* 1024/)
  assert.match(types, /TRANSFER_MAX_FILE_BYTES = 2_000_000_000/)
  assert.match(types, /TRANSFER_MAX_DESKTOP_FILE_BYTES = 32 \* 1024 \* 1024/)
  assert.match(types, /kind\?: TransferKind/)
  assert.match(types, /peerFound/)
  assert.match(types, /incomingOffer/)
})

test('MainActivity wires packageTransferRpc + native events', () => {
  const kt = readFileSync(
    join(
      root,
      'plugins/nearby-transfer/android/src/main/kotlin/app/sepzok/plugin/transfer/NearbyTransferPlugin.kt',
    ),
    'utf8',
  )
  assert.match(kt, /PackageTransferCore/)
  assert.match(kt, /fun packageTransferRpc/)
  assert.match(kt, /sepzok-transfer-native/)
  assert.doesNotMatch(kt, /CustomEvent\('pocket-transfer-native'/)
})

test('PackageTransferCore.kt contains v2 markers (Wave 2 gate)', () => {
  const kt = readFileSync(
    join(
      root,
      'plugins/nearby-transfer/android/src/main/kotlin/app/sepzok/runtime/lan/PackageTransferCore.kt',
    ),
    'utf8',
  )
  assert.match(kt, /_sepzok-xfer/)
  assert.match(kt, /startPresence/)
  assert.match(kt, /startSendFiles/)
  assert.match(kt, /"type", "file"/)
  assert.match(kt, /startPick/)
  assert.match(kt, /KIND_PICK/)
  assert.match(kt, /KIND_POCKET_APP = "pocket-app"/)
  assert.match(kt, /KIND_POCKET_APP_LEGACY = "sepzok-app"/)
  assert.match(kt, /"type", "catalog"/)
  assert.match(kt, /return joinReceive\(JSONObject\(\)\.put\("joinText"/)
})

test('PackageTransferCore.swift contains v2 markers (Wave 2 gate)', () => {
  const swift = readFileSync(
    join(root, 'plugins/nearby-transfer/ios/PackageTransferCore.swift'),
    'utf8',
  )
  assert.match(swift, /_sepzok-xfer/)
  assert.match(swift, /startPresence/)
  assert.match(swift, /startSendFiles/)
  assert.match(swift, /"type": "file"/)
  assert.match(swift, /kind: "pocket-app"/)
  assert.match(swift, /normalizeTransferKind/)
  assert.match(swift, /return try joinReceive\(/)
})

test('DiscoverView exposes nearby transfer and no 从本站包导入', () => {
  const discover = readFileSync(join(root, 'src/views/DiscoverView.tsx'), 'utf8')
  assert.match(discover, /NearbyTransferPanel/)
  assert.match(discover, /library\.menu\.nearby/)
  assert.match(discover, /currentTransferBridge\(\)/)
  assert.doesNotMatch(discover, /从本站包导入/)
  assert.doesNotMatch(discover, /fetchPackageFromSource/)
})

test('fetchPackageFromSource is hard-banned', () => {
  const exp = readFileSync(join(root, 'src/lib/exportImport.ts'), 'utf8')
  assert.match(exp, /linkInstallForbiddenMessage/)
  const policy = readFileSync(
    join(root, 'src/lib/packageImportPolicy.ts'),
    'utf8',
  )
  assert.match(policy, /linkInstallForbiddenMessage/)
  assert.match(policy, /library\.import\.linkForbidden/)
})
