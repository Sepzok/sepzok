import Foundation
import SepzokStoreReplica
import XCTest

final class ReplicaTests: XCTestCase {
  func testBeaconRoundTrip() throws {
    let data = try OapBeacon.encode(
      origin: "http://192.168.1.8:8791/",
      anonymousId: "anon_desk_1"
    )
    let text = String(data: data, encoding: .utf8)!
    XCTAssertTrue(text.contains("open-app"))
    XCTAssertTrue(text.contains("anonymous_id"))
    XCTAssertTrue(text.contains("short_code"))
    XCTAssertFalse(text.contains("display_name"))
    XCTAssertFalse(text.contains("书房电脑"))
    XCTAssertFalse(text.lowercased().contains("sepzok"))
    let b = OapBeacon.parse(data)
    XCTAssertEqual(b?.origin, "http://192.168.1.8:8791")
    XCTAssertEqual(b?.anonymousId, "anon_desk_1")
    XCTAssertEqual(b?.shortCode, "TFZ2")
    XCTAssertEqual(OapBeacon.shortCode(anonymousId: "anon_desk_1"), "TFZ2")
    XCTAssertEqual(OapBeacon.shortCode(anonymousId: "anon_living_room"), "7A2S")
    XCTAssertEqual(OapBeacon.shortCode(anonymousId: "anon_abc"), "2ZFV")
    let legacy = OapBeacon.parse(#"{"protocol":"open-app","version":1,"origin":"http://192.168.1.8:9"}"#)
    XCTAssertEqual(legacy?.origin, "http://192.168.1.8:9")
    XCTAssertEqual(
      legacy?.anonymousId,
      OapBeacon.legacyAnonymousId(origin: "http://192.168.1.8:9")
    )
    XCTAssertEqual(
      OapBeacon.legacyAnonymousId(origin: "http://192.168.1.8:9/"),
      OapBeacon.legacyAnonymousId(origin: "http://192.168.1.8:9")
    )
    let wireOnly = OapBeacon.parse(
      #"{"protocol":"open-app","version":1,"origin":"http://192.168.1.8:9","short_code":"TFZ2"}"#
    )
    XCTAssertEqual(wireOnly?.shortCode, "TFZ2")
    XCTAssertNotEqual(
      wireOnly?.shortCode,
      OapBeacon.shortCode(
        anonymousId: OapBeacon.legacyAnonymousId(origin: "http://192.168.1.8:9")
      )
    )
    XCTAssertNil(OapBeacon.parse(#"{"protocol":"ocp","version":1,"origin":"http://x"}"#))
  }

  func testPeerPrunePicksPairedNewestKeeper() {
    XCTAssertEqual(
      ReplicaHost.peerIdentityKey(anonymousId: "anon_desk_1", shortCode: "TFZ2"),
      "anon:anon_desk_1"
    )
    XCTAssertEqual(
      ReplicaHost.peerIdentityKey(anonymousId: "", shortCode: "TFZ2"),
      "code:TFZ2"
    )
    XCTAssertEqual(ReplicaHost.peerIdentityKey(anonymousId: "", shortCode: "x"), "")
    let keeper = ReplicaHost.pickPeerKeeper([
      (origin: "http://127.0.0.1:1", seenAt: 100, paired: false),
      (origin: "http://127.0.0.1:2", seenAt: 50, paired: true),
      (origin: "http://127.0.0.1:3", seenAt: 200, paired: false),
    ])
    XCTAssertEqual(keeper, "http://127.0.0.1:2")
    let newest = ReplicaHost.pickPeerKeeper([
      (origin: "http://127.0.0.1:1", seenAt: 100, paired: false),
      (origin: "http://127.0.0.1:3", seenAt: 200, paired: false),
    ])
    XCTAssertEqual(newest, "http://127.0.0.1:3")
  }

  func testRankRelocationCandidatesPrefersAnonymousId() {
    let ranked = ReplicaHost.rankRelocationCandidates(
      staleOrigin: "http://192.168.1.188:55766",
      bondAnonymousId: "anon_handpan",
      peers: [
        (origin: "http://192.168.1.188:111", anonymousId: "anon_other", seenAt: 9_000),
        (origin: "http://192.168.1.188:52096", anonymousId: "anon_handpan", seenAt: 5_000),
        (origin: "http://10.0.0.2:9", anonymousId: "anon_handpan", seenAt: 8_000),
      ]
    )
    XCTAssertEqual(ranked, ["http://10.0.0.2:9", "http://192.168.1.188:52096"])
    let hostOnly = ReplicaHost.rankRelocationCandidates(
      staleOrigin: "http://192.168.1.188:55766",
      bondAnonymousId: "",
      peers: [
        (origin: "http://192.168.1.188:52096", anonymousId: "anon_x", seenAt: 1),
        (origin: "http://10.0.0.2:9", anonymousId: "anon_y", seenAt: 9),
      ]
    )
    XCTAssertEqual(hostOnly, ["http://192.168.1.188:52096"])
    XCTAssertTrue(
      ReplicaHost.shouldRelocateBond(
        bondOrigin: "http://192.168.1.188:55766",
        freshOrigin: "http://192.168.1.188:52096",
        bondAnonymousId: "anon_handpan",
        beaconAnonymousId: "anon_handpan"
      )
    )
    XCTAssertFalse(
      ReplicaHost.shouldRelocateBond(
        bondOrigin: "http://192.168.1.188:55766",
        freshOrigin: "http://192.168.1.188:52096",
        bondAnonymousId: "anon_handpan",
        beaconAnonymousId: "anon_other"
      )
    )
  }

  func testBondAnonymousIdSurvivesPersistAndBeaconRelocate() throws {
    let prefs = UserDefaults(suiteName: UUID().uuidString)!
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let host = ReplicaHost(store: PackageStore(root: dir), preferences: prefs)
    host.pairsBroker.setBond(
      for: "http://192.168.1.188:55766",
      token: "tok_handpan",
      autoConnect: true,
      anonymousId: "anon_handpan"
    )
    let reloaded = ReplicaHost(store: PackageStore(root: dir), preferences: prefs)
    XCTAssertEqual(
      reloaded.pairsBroker.bond(for: "http://192.168.1.188:55766")?.anonymousId,
      "anon_handpan"
    )
    // Fresh beacon with same identity relocates the bond key.
    reloaded.notePeer(
      "http://192.168.1.188:52096",
      anonymousId: "anon_handpan",
      shortCode: "HNDP"
    )
    XCTAssertNil(reloaded.pairsBroker.bond(for: "http://192.168.1.188:55766"))
    XCTAssertEqual(
      reloaded.pairsBroker.bond(for: "http://192.168.1.188:52096")?.token,
      "tok_handpan"
    )
    XCTAssertEqual(
      reloaded.pairsBroker.bond(for: "http://192.168.1.188:52096")?.anonymousId,
      "anon_handpan"
    )
    _ = host
  }

  func testPruneCollapsesSameAnonymousOrigins() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let host = ReplicaHost(
      store: PackageStore(root: dir),
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    try host.start(preferLan: false)
    defer { host.stop() }
    host.notePeer("http://127.0.0.1:60001", anonymousId: "anon_same", shortCode: "AAAA")
    host.notePeer("http://127.0.0.1:60002", anonymousId: "anon_same", shortCode: "AAAA")
    let list = host.listPeers().filter { $0.anonymousId == "anon_same" }
    XCTAssertEqual(list.count, 1)
    XCTAssertEqual(list.first?.origin, "http://127.0.0.1:60002")
  }

  func testPeerLabelKeepsShortCodeWhenPaired() {
    let peer = PeerInfo(
      origin: "http://127.0.0.1:9",
      anonymousId: "anon_desk_1",
      advertisedShortCode: "TFZ2",
      displayName: "Li的MacBook Air",
      seenAt: 0,
      lastAlignAt: 1,
      paired: true,
      autoConnect: true
    )
    XCTAssertEqual(peer.shortCode, "TFZ2")
    XCTAssertEqual(peer.label, "TFZ2")
    XCTAssertNotEqual(peer.label, peer.displayName)
  }

  func testNotePeerPrefersWireShortCode() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let host = ReplicaHost(
      store: PackageStore(root: dir),
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    try host.start(preferLan: false)
    defer { host.stop() }
    let origin = "http://127.0.0.1:59998"
    let legacyCode = OapBeacon.shortCode(
      anonymousId: OapBeacon.legacyAnonymousId(origin: origin)
    )
    XCTAssertNotEqual(legacyCode, "TFZ2")
    host.notePeer(origin, anonymousId: "", shortCode: "TFZ2")
    let peer = host.listPeers().first { $0.origin == origin }
    XCTAssertEqual(peer?.shortCode, "TFZ2")
    XCTAssertNotEqual(peer?.shortCode, legacyCode)
  }

  func testMulticastReceiveOkSelfEchoAndFault() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let host = ReplicaHost(
      store: PackageStore(root: dir),
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    try host.start(preferLan: false)
    defer { host.stop() }
    XCTAssertNil(host.multicastReceiveOk)
    host.testingSetMulticastReceiveFault()
    XCTAssertEqual(host.multicastReceiveOk, false)
    host.testingMarkHeardOwnBeacon()
    XCTAssertEqual(host.multicastReceiveOk, true)
    // Local-origin note must not create a peer.
    let before = host.listPeers().count
    host.notePeer(host.origin, anonymousId: host.anonymousId, shortCode: "AAAA")
    XCTAssertEqual(host.listPeers().count, before)
  }

  /// Locks that beacon send is not starved by the blocking multicast recv loop.
  func testMulticastSelfEchoAfterExpose() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let host = ReplicaHost(
      store: PackageStore(root: dir),
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    try host.start(preferLan: true)
    defer { host.stop() }
    host.setExposed(true)
    let deadline = Date().addingTimeInterval(8)
    var ok: Bool?
    while Date() < deadline {
      ok = host.multicastReceiveOk
      if ok == true { break }
      Thread.sleep(forTimeInterval: 0.2)
    }
    XCTAssertEqual(
      ok,
      true,
      "expected self-echo within 8s (beacon timer must not share a serial queue with blocking recv)"
    )
  }

  func testStorageMergeLinkedOnly() {
    let local = StorageRecord(
      packageKey: "demo.notes",
      key: "title",
      value: "旧",
      updatedAt: "2026-01-01T00:00:00Z",
      sync: .linked
    )
    let n = StorageRecord(
      packageKey: "demo.notes",
      key: "title",
      value: "新",
      updatedAt: "2026-01-02T00:00:00Z",
      sync: .linked
    )
    let (merged, conflict) = StorageRecords.merge(local: local, remote: n)
    XCTAssertNil(conflict)
    XCTAssertEqual(merged.value, "新")
    let (kept, c2) = StorageRecords.merge(
      local: local,
      remote: StorageRecord(
        packageKey: "demo.notes",
        key: "title",
        value: "冲突",
        updatedAt: local.updatedAt,
        sync: .linked
      )
    )
    XCTAssertNotNil(c2)
    XCTAssertEqual(kept.value, "旧")
    let (ignored, _) = StorageRecords.merge(
      local: local,
      remote: StorageRecord(
        packageKey: "demo.notes",
        key: "title",
        value: "走私",
        updatedAt: "2099-01-01T00:00:00Z",
        sync: .local
      )
    )
    XCTAssertEqual(ignored.value, "旧")
  }

  func testHttpAlignBetweenTwoHosts() throws {
    let dirA = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let dirB = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer {
      try? FileManager.default.removeItem(at: dirA)
      try? FileManager.default.removeItem(at: dirB)
    }
    let storeA = PackageStore(root: dirA)
    let storeB = PackageStore(root: dirB)
    _ = try storeB.install(pack: [
      "package_key": "demo.notes",
      "name": "记事",
      "files": ["index.html": "<p>b</p>"],
      "entry": "index.html",
    ])
    storeB.setStorage(packageKey: "demo.notes", key: "title", value: "手机侧", sync: .linked)

    let hostB = ReplicaHost(store: storeB, preferences: UserDefaults(suiteName: UUID().uuidString)!)
    try hostB.start(preferLan: false)
    defer { hostB.stop() }

    let result = try ReplicaClient.alignWithPeer(
      peerOrigin: hostB.origin,
      peerOwnerToken: hostB.ownerToken,
      localOrigin: "http://127.0.0.1:9",
      localRecords: storeA.listStorageRecords(),
      applyRemote: { storeA.importStorage($0) }
    )
    XCTAssertGreaterThanOrEqual(result.applied, 1)
    let title = storeA.listStorageRecords().first { $0.key == "title" }
    XCTAssertEqual(title?.value, "手机侧")
  }

  func testExportPackageJsonIncludesEntryAndCatalogIcon() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = PackageStore(root: dir)
    _ = try store.install(pack: [
      "package_key": "demo.icon",
      "name": "带图标",
      "entry": "index.html",
      "files": ["index.html": "<p>hi</p>"],
      "icon": ["kind": "catalog", "id": "note", "color": "#111"],
    ])
    let apps = store.listApps()
    XCTAssertEqual(apps.first?.icon?["id"], "note")
    let raw = store.exportPackageJson(packageKey: "demo.icon", includeLinkedStorage: false)
    XCTAssertNotNil(raw)
    let data = try JSONSerialization.jsonObject(with: Data(raw!.utf8)) as? [String: Any]
    XCTAssertEqual(data?["entry"] as? String, "index.html")
    let icon = data?["icon"] as? [String: Any]
    XCTAssertEqual(icon?["id"] as? String, "note")
    let annexIcon =
      ((data?["annex"] as? [String: Any])?["sepzok.app"] as? [String: Any])?["iconCatalog"]
      as? [String: Any]
    XCTAssertEqual(annexIcon?["id"] as? String, "note")
  }

  func testStatusShortCodeMatchesBeaconWire() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let prefs = UserDefaults(suiteName: UUID().uuidString)!
    prefs.set("anon_desk_1", forKey: ReplicaHost.preferenceAnonymousId)
    let store = PackageStore(root: dir)
    let host = ReplicaHost(store: store, preferences: prefs)
    try host.start(preferLan: false)
    defer { host.stop() }
    host.setExposed(true)
    let statusCode = OapBeacon.shortCode(anonymousId: host.anonymousId)
    XCTAssertEqual(statusCode, "TFZ2")
    let packet = try OapBeacon.encode(origin: host.origin, anonymousId: host.anonymousId)
    let beacon = OapBeacon.parse(packet)
    XCTAssertEqual(beacon?.shortCode, statusCode)
    XCTAssertEqual(beacon?.anonymousId, host.anonymousId)
  }

  func testNotePeerRegistersPeerWithoutAlignToken() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = PackageStore(root: dir)
    let host = ReplicaHost(store: store, preferences: UserDefaults(suiteName: UUID().uuidString)!)
    try host.start(preferLan: false)
    defer { host.stop() }
    host.notePeer("http://127.0.0.1:59999")
    XCTAssertTrue(host.listPeers().contains { $0.origin == "http://127.0.0.1:59999" })
  }

  func testHttpAnnounceRegistersPeerIdentity() throws {
    let dirA = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let dirB = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer {
      try? FileManager.default.removeItem(at: dirA)
      try? FileManager.default.removeItem(at: dirB)
    }
    let prefsA = UserDefaults(suiteName: UUID().uuidString)!
    prefsA.set("anon_desk_1", forKey: ReplicaHost.preferenceAnonymousId)
    let hostA = ReplicaHost(
      store: PackageStore(root: dirA),
      preferences: prefsA
    )
    let hostB = ReplicaHost(
      store: PackageStore(root: dirB),
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    try hostA.start(preferLan: false)
    try hostB.start(preferLan: false)
    defer {
      hostA.stop()
      hostB.stop()
    }
    let expected = OapBeacon.shortCode(anonymousId: "anon_desk_1")
    try ReplicaClient.postAnnounce(
      peerOrigin: hostB.origin,
      origin: hostA.origin,
      anonymousId: "anon_desk_1",
      shortCode: expected
    )
    let peer = hostB.listPeers().first { $0.origin == hostA.origin }
    XCTAssertEqual(peer?.anonymousId, "anon_desk_1")
    XCTAssertEqual(peer?.shortCode, expected)
    XCTAssertNotEqual(
      peer?.shortCode,
      OapBeacon.shortCode(anonymousId: OapBeacon.legacyAnonymousId(origin: hostA.origin))
    )
  }

  func testConfirmPairExchangesOwnerTokens() throws {
    let dirA = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let dirB = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer {
      try? FileManager.default.removeItem(at: dirA)
      try? FileManager.default.removeItem(at: dirB)
    }
    let hostA = ReplicaHost(
      store: PackageStore(root: dirA),
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    let hostB = ReplicaHost(
      store: PackageStore(root: dirB),
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    try hostA.start(preferLan: false)
    try hostB.start(preferLan: false)
    defer {
      hostA.stop()
      hostB.stop()
    }
    hostA.notePeer(hostB.origin)
    let code = try hostA.requestPair(peerOrigin: hostB.origin)
    XCTAssertEqual(code.count, 6)
    let offers = hostB.listIncomingOffers()
    XCTAssertEqual(offers.count, 1)
    XCTAssertEqual(offers[0].pairCode, code)
    XCTAssertEqual(offers[0].anonymousId, hostA.anonymousId)
    let expectedA = OapBeacon.shortCode(anonymousId: hostA.anonymousId)
    XCTAssertEqual(offers[0].shortCode, expectedA)
    // Offer registers initiator identity before Allow — not a legacy hash of origin.
    let seenA = hostB.listPeers().first { $0.origin == hostA.origin }
    XCTAssertEqual(seenA?.shortCode, expectedA)
    XCTAssertEqual(seenA?.anonymousId, hostA.anonymousId)
    try hostB.acceptPair(offerId: offers[0].id, autoConnect: false)
    XCTAssertNotNil(hostA.pairsBroker.token(for: hostB.origin))
    XCTAssertNotNil(hostB.pairsBroker.token(for: hostA.origin))
    XCTAssertEqual(hostA.pairsBroker.token(for: hostB.origin), hostB.ownerToken)
    XCTAssertEqual(hostB.pairsBroker.token(for: hostA.origin), hostA.ownerToken)
    // Accepter opted out of auto-connect; initiator still defaults auto.
    XCTAssertTrue(hostA.pairsBroker.autoConnect(for: hostB.origin))
    XCTAssertFalse(hostB.pairsBroker.autoConnect(for: hostA.origin))
    // Trusted reconnect: no new offer.
    let aligned = try hostB.connect(peerOrigin: hostA.origin)
    XCTAssertGreaterThanOrEqual(aligned.exported, 0)
  }

  func testCloudStorageNeverOnReplicaWire() {
    let local = StorageRecord(
      packageKey: "pkg", key: "a", value: "1", updatedAt: "2026-01-01T00:00:00Z", sync: .local
    )
    let linked = StorageRecord(
      packageKey: "pkg", key: "b", value: "2", updatedAt: "2026-01-01T00:00:00Z", sync: .linked
    )
    let cloud = StorageRecord(
      packageKey: "pkg", key: "c", value: "3", updatedAt: "2026-01-01T00:00:00Z", sync: .cloud
    )
    let wire = StorageRecords.forReplicaWire([local, linked, cloud])
    XCTAssertEqual(wire.map(\.key), ["b"])
    XCTAssertEqual(StorageRecords.filterCloud([local, linked, cloud]).map(\.key), ["c"])
    let merged = StorageRecords.merge(local: linked, remote: cloud)
    XCTAssertEqual(merged.0.sync, .linked)
    XCTAssertNil(merged.1)
  }

  func testLanAddressPrefersEnOverVpnPointToPoint() {
    let picked = LanAddress.pickIPv4(from: [
      LanAddress.Candidate(
        name: "utun4",
        host: "198.18.0.1",
        pointToPoint: true
      ),
      LanAddress.Candidate(name: "en0", host: "192.168.2.173"),
    ])
    XCTAssertEqual(picked, "192.168.2.173")
  }

  func testLanAddressSkipsCgNatEvenIfNotMarkedPtp() {
    let picked = LanAddress.pickIPv4(from: [
      LanAddress.Candidate(name: "utun4", host: "198.18.0.1"),
      LanAddress.Candidate(name: "en0", host: "10.0.0.5"),
    ])
    XCTAssertEqual(picked, "10.0.0.5")
  }

  func testLanAddressSkipsLinkLocalAndDown() {
    XCTAssertNil(
      LanAddress.pickIPv4(from: [
        LanAddress.Candidate(name: "en0", host: "169.254.1.2"),
        LanAddress.Candidate(name: "en1", host: "192.168.1.2", up: false),
      ])
    )
  }

  func testIsCurrentLocalHostRejectsAbsentAddress() {
    XCTAssertFalse(LanAddress.isCurrentLocalHost("192.168.1.188"))
    XCTAssertTrue(LanAddress.isCurrentLocalHost("127.0.0.1"))
  }

  func testOapBleDiscoverModeMapping() {
    XCTAssertEqual(
      OapBleLink.discoverMode(bleAvailable: true, bleAdvertising: true, running: true),
      "ble"
    )
    XCTAssertEqual(
      OapBleLink.discoverMode(bleAvailable: true, bleAdvertising: false, running: true),
      "lan_multicast"
    )
    XCTAssertEqual(
      OapBleLink.discoverMode(bleAvailable: false, bleAdvertising: false, running: true),
      "lan_multicast"
    )
    XCTAssertEqual(
      OapBleLink.discoverMode(bleAvailable: false, bleAdvertising: false, running: false),
      "scan_only"
    )
    XCTAssertEqual(
      OapBleLink.discoverMode(
        bleAvailable: true,
        bleAdvertising: true,
        running: true,
        transport: "lan_multicast"
      ),
      "lan_multicast"
    )
    XCTAssertEqual(
      OapBleLink.discoverMode(
        bleAvailable: true,
        bleAdvertising: true,
        running: true,
        transport: "ble"
      ),
      "ble"
    )
  }

  func testOapBleWireIdentityForbidsDisplayNameAndRoundTrips() throws {
    let id = OapBleWire.Identity(
      anonymousId: "anon_desk_1",
      shortCode: "TFZ2",
      lanOrigins: ["http://192.168.2.173:9"]
    )
    let data = try OapBleWire.encodeIdentity(id)
    let decoded = try OapBleWire.decodeIdentity(data)
    XCTAssertEqual(decoded, id)
    XCTAssertFalse(String(data: data, encoding: .utf8)!.contains("display_name"))
    var banned: [String: Any] = [
      "v": 1,
      "kind": "identity",
      "anonymous_id": "anon_x",
      "short_code": "AAAA",
      "lan_origins": [] as [String],
      "display_name": "secret",
    ]
    XCTAssertThrowsError(try OapBleWire.assertNoForbiddenKeys(banned))
    banned["files"] = ["index.html": "<p/>"]
    banned.removeValue(forKey: "display_name")
    XCTAssertThrowsError(try OapBleWire.assertNoForbiddenKeys(banned))
  }

  func testOapBleWireShareLanRoundTripsWithoutPackageKeys() throws {
    let share = OapBleWire.ShareLan(ssid: "Sepzok-Share", password: "secret12", active: true)
    let data = try OapBleWire.encodeShareLan(share)
    let decoded = try OapBleWire.decodeShareLan(data)
    XCTAssertEqual(decoded.ssid, "Sepzok-Share")
    XCTAssertEqual(decoded.password, "secret12")
    XCTAssertTrue(decoded.active)
    var banned: [String: Any] = [
      "v": 1,
      "kind": "share_lan",
      "ssid": "x",
      "password": "y",
      "active": true,
      "display_name": "nope",
    ]
    XCTAssertThrowsError(try OapBleWire.assertNoForbiddenKeys(banned))
    banned.removeValue(forKey: "display_name")
    banned["package_key"] = "pk"
    XCTAssertThrowsError(try OapBleWire.assertNoForbiddenKeys(banned))
  }

  func testOapBleWirePairOfferMatchesBrokerShape() throws {
    let offer = OapBleWire.PairOffer(
      offerId: "po_abc",
      pairCode: "123456",
      fromOrigin: "http://192.168.2.1:8",
      anonymousId: "anon_phone",
      shortCode: "PH01"
    )
    let data = try OapBleWire.encodePairOffer(offer)
    let decoded = try OapBleWire.decodePairOffer(data)
    XCTAssertEqual(decoded, offer)
    XCTAssertFalse(String(data: data, encoding: .utf8)!.contains("package_key"))
  }

  func testRefreshLanBindRebindsWhenClaimedHostLeftMachine() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let host = ReplicaHost(
      store: PackageStore(root: dir),
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    try host.start(preferLan: false, expose: false)
    defer { host.stop() }
    XCTAssertEqual(host.lanBindHostForProbe, "127.0.0.1")
    // Claim a dead LAN IP while still listening on loopback — status path must rebind
    // when a real Wi‑Fi address exists (not “kill the process”).
    host.testingForceLanBindHost("192.168.1.188")
    XCTAssertFalse(LanAddress.isCurrentLocalHost("192.168.1.188"))
    let next = LanAddress.firstIPv4()
    let rebound = host.refreshLanBindIfStale()
    if let next {
      XCTAssertTrue(rebound, "status-driven rebind must replace dead advertise IP")
      XCTAssertTrue(
        host.origin.contains(next),
        "origin \(host.origin) should advertise \(next)"
      )
      XCTAssertEqual(host.lanBindHostForProbe, next)
    } else {
      XCTAssertFalse(rebound, "no usable LAN — cannot rebind")
    }
  }

  func testPackageStorePersists() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = PackageStore(root: dir)
    let app = try store.install(pack: [
      "package_key": "demo.notes",
      "name": "记事",
      "files": ["index.html": "<p>hi</p>"],
      "entry": "index.html",
    ])
    store.setStorage(packageKey: "demo.notes", key: "k", value: "v")
    let again = PackageStore(root: dir)
    XCTAssertEqual(again.listApps().count, 1)
    XCTAssertEqual(again.listApps().first?.instanceId, app.instanceId)
    XCTAssertEqual(again.bag(for: "demo.notes")["k"], "v")
  }

  func testHostMeshCircleVerdictMatchesConformanceLayer() {
    XCTAssertEqual(MineHostCapabilityMesh.hostMeshCircleVerdict(role: "none", inMineCircle: false), "unauthorized")
    XCTAssertEqual(MineHostCapabilityMesh.hostMeshCircleVerdict(role: "peer", inMineCircle: false), "forbidden")
    XCTAssertEqual(MineHostCapabilityMesh.hostMeshCircleVerdict(role: "owner", inMineCircle: false), "forbidden")
    XCTAssertEqual(MineHostCapabilityMesh.hostMeshCircleVerdict(role: "peer", inMineCircle: true), "allow")
  }
}
