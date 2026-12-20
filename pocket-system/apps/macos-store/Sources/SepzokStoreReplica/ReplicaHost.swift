import Foundation
#if canImport(Darwin)
import Darwin
#endif
#if canImport(UIKit)
import UIKit
#endif

public struct PeerInfo: Equatable, Sendable, Identifiable {
  public var origin: String
  public var anonymousId: String
  /// Wire short_code from the peer when known; else empty and [shortCode] recomputes.
  public var advertisedShortCode: String
  public var displayName: String
  public var seenAt: TimeInterval
  public var lastAlignAt: TimeInterval?
  public var paired: Bool
  public var autoConnect: Bool
  public var affinity: String
  public var seenViaBle: Bool
  public var seenViaMulticast: Bool
  public var seenViaScan: Bool
  public var id: String { origin }
  public var shortCode: String {
    if OapBeacon.isWireShortCode(advertisedShortCode) { return advertisedShortCode }
    return OapBeacon.shortCode(anonymousId: anonymousId)
  }
  /// Primary list title: always the 4-char code so peers stay distinguishable after pair.
  public var label: String {
    let code = shortCode
    if code.isEmpty || code == "----" { return paired ? "附近" : "附近 ----" }
    return paired ? code : "附近 \(code)"
  }

  public init(
    origin: String,
    anonymousId: String,
    advertisedShortCode: String = "",
    displayName: String,
    seenAt: TimeInterval,
    lastAlignAt: TimeInterval?,
    paired: Bool,
    autoConnect: Bool,
    affinity: String = PairBroker.affinityNone,
    seenViaBle: Bool = false,
    seenViaMulticast: Bool = false,
    seenViaScan: Bool = false
  ) {
    self.origin = origin
    self.anonymousId = anonymousId
    self.advertisedShortCode = advertisedShortCode
    self.displayName = displayName
    self.seenAt = seenAt
    self.lastAlignAt = lastAlignAt
    self.paired = paired
    self.autoConnect = autoConnect
    self.affinity = PairBroker.normalizeAffinity(affinity)
    self.seenViaBle = seenViaBle
    self.seenViaMulticast = seenViaMulticast
    self.seenViaScan = seenViaScan
  }
}

/// Native OAP replica host: HTTP + UDP multicast (product Mac surface).
public final class ReplicaHost: @unchecked Sendable {
  public let store: PackageStore
  /// SPA / create-app durable tree (`sepzok-data`). Linked catalog + export use this only.
  public let workspaceRoot: URL
  public let ownerToken: String
  /// Legacy single peer token (advanced / harness). Prefer per-peer tokens from confirm pair.
  public private(set) var peerOwnerToken: String
  public private(set) var origin: String = ""
  public private(set) var port: Int = 0
  public private(set) var running = false
  public private(set) var exposed = false
  public let pairsBroker = PairBroker()
  public let mineClaimBroker = MineClaimBroker()
  public let anonymousId: String

  /// Engine readiness for host-capabilities (without share gate).
  public var hostSlotReady: ((String) -> Bool)?
  /// Mine host-rpc → `{ok,status,body}` envelope.
  public var onHostRpc: ((String, String, [String: Any]) -> [String: Any])?
  /// Sensor / session consent; return true if allowed.
  public var onHostSessionConsent: ((String, String) -> Bool)?
  /// Owner UI: pick space id from [(id, name)] for session.data multi-space.
  public var onSessionDataSpacePick: (([(String, String)]) -> String?)?

  private let preferences: UserDefaults
  private var http: ReplicaHttp?
  private var serverFD: Int32 = -1
  private var multicastFD: Int32 = -1
  private var lanBindHost: String = ""
  private var acceptQueue = DispatchQueue(label: "sepzok.store.accept", attributes: .concurrent)
  /// Beacon timer + unicast helpers only — must never run a blocking recv.
  private var discoverQueue = DispatchQueue(label: "sepzok.store.discover")
  /// Blocking UDP recv lives here so it cannot starve beacon sends on discoverQueue.
  private var multicastRecvQueue = DispatchQueue(label: "sepzok.store.multicast.recv")
  private var beaconTimer: DispatchSourceTimer?
  private let lock = NSLock()
  private var peers: [String: PeerInfo] = [:]
  private var alignInFlight = Set<String>()
  private let alignCooldownMs: TimeInterval = 15
  private let multicastRecvProbeSec: TimeInterval = 6
  private var heardOwnBeacon = false
  private var exposedAt: TimeInterval = 0
  /// Last unicast identity reply per peer (seconds since 1970).
  private var lastUnicastReplyAt: [String: TimeInterval] = [:]
  /// Trusted name after pair only — never in beacons.
  public let displayName: String

  /// nil while probing / not exposed; true/false after probe window.
  public var multicastReceiveOk: Bool? {
    lock.lock()
    defer { lock.unlock() }
    guard exposed else { return nil }
    if heardOwnBeacon || !peers.isEmpty { return true }
    guard exposedAt > 0 else { return nil }
    if Date().timeIntervalSince1970 - exposedAt < multicastRecvProbeSec { return nil }
    return false
  }

  public static let preferenceOwnerToken = "sepzok.store.owner_token"
  public static let preferencePeerToken = "sepzok.store.peer_owner_token"
  public static let preferencePeerTokensMap = "sepzok.store.peer_tokens_map"
  public static let preferencePeerBondsMap = "sepzok.store.peer_bonds_map"
  public static let preferenceAnonymousId = "sepzok.store.anonymous_id"
  public static let preferenceDiscoverTransport = "sepzok.store.discover_transport"
  public static let preferenceDiscoverBle = "sepzok.store.discover_ble"
  public static let preferenceDiscoverLan = "sepzok.store.discover_lan"
  public static let transportBle = "ble"
  public static let transportLan = "lan_multicast"

  private var externalIncomingOffersChanged: (() -> Void)?
  public var onIncomingOffersChanged: (() -> Void)? {
    get { externalIncomingOffersChanged }
    set { externalIncomingOffersChanged = newValue }
  }

  /// BLE rendezvous (default on; `SEPZOK_BLE_OWNER=0` disables).
  private let bleLink = OapBleLink()
  public var bleAvailable: Bool { bleLink.available }
  public var bleAdvertising: Bool { bleLink.advertising }
  /// Legacy exclusive label derived from channels (status / older clients).
  public private(set) var discoverTransport: String = ReplicaHost.transportBle
  /// Independent Bluetooth + Wi‑Fi discovery (both may be on).
  public private(set) var discoverBle: Bool = true
  public private(set) var discoverLan: Bool = true

  /// Local hotspot credentials (Android) or peer-pushed share sheet (Mac display).
  private var shareLanLocalActive = false
  private var shareLanDisplaySsid = ""
  private var shareLanDisplayPassword = ""
  public var shareLanActive: Bool { shareLanLocalActive || !shareLanDisplaySsid.isEmpty }
  public var shareLanSsid: String { shareLanDisplaySsid }
  public var shareLanPassword: String { shareLanDisplayPassword }

  public init(
    store: PackageStore,
    workspaceRoot: URL = WorkspaceAppCatalog.defaultRoot(),
    preferences: UserDefaults = .standard
  ) {
    self.store = store
    self.workspaceRoot = workspaceRoot
    self.preferences = preferences
    displayName = Self.resolveLocalDisplayName(preferences: preferences)
    if let existing = preferences.string(forKey: Self.preferenceAnonymousId)?
      .trimmingCharacters(in: .whitespacesAndNewlines),
      !existing.isEmpty
    {
      anonymousId = existing
    } else {
      let created = "anon_" + UUID().uuidString.replacingOccurrences(of: "-", with: "")
      anonymousId = created
      preferences.set(created, forKey: Self.preferenceAnonymousId)
    }
    if let existing = preferences.string(forKey: Self.preferenceOwnerToken), !existing.isEmpty {
      ownerToken = existing
    } else {
      let created = "mac_" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(24)
      ownerToken = String(created)
      preferences.set(ownerToken, forKey: Self.preferenceOwnerToken)
    }
    peerOwnerToken = preferences.string(forKey: Self.preferencePeerToken) ?? ""
    if preferences.object(forKey: Self.preferenceDiscoverBle) != nil
      || preferences.object(forKey: Self.preferenceDiscoverLan) != nil
    {
      discoverBle = preferences.object(forKey: Self.preferenceDiscoverBle) as? Bool ?? true
      discoverLan = preferences.object(forKey: Self.preferenceDiscoverLan) as? Bool ?? true
    } else if let raw = preferences.string(forKey: Self.preferenceDiscoverTransport)?
      .trimmingCharacters(in: .whitespacesAndNewlines),
      raw == Self.transportLan
    {
      discoverBle = false
      discoverLan = true
    } else if preferences.string(forKey: Self.preferenceDiscoverTransport) != nil {
      discoverBle = true
      discoverLan = false
    } else {
      discoverBle = true
      discoverLan = true
    }
    syncDiscoverTransportLabel()
    loadBondsFromPreferences()
    wireBleCallbacks()
    pairsBroker.onIncomingChanged = { [weak self] in
      guard let self else { return }
      if let first = self.pairsBroker.listIncoming().first {
        self.notePeer(
          first.fromOrigin,
          anonymousId: first.anonymousId,
          shortCode: first.shortCode
        )
      }
      self.externalIncomingOffersChanged?()
    }
    pairsBroker.onBonded = { [weak self] peer, auto in
      guard let self else { return }
      self.persistBonds()
      self.lock.lock()
      if let prev = self.peers[peer] {
        self.peers[peer] = PeerInfo(
          origin: prev.origin,
          anonymousId: prev.anonymousId,
          advertisedShortCode: prev.advertisedShortCode,
          displayName: prev.displayName,
          seenAt: prev.seenAt,
          lastAlignAt: prev.lastAlignAt,
          paired: true,
          autoConnect: auto,
          affinity: self.pairsBroker.affinity(for: peer),
          seenViaBle: prev.seenViaBle,
          seenViaMulticast: prev.seenViaMulticast,
          seenViaScan: prev.seenViaScan
        )
      } else {
        let now = Date().timeIntervalSince1970
        self.peers[peer] = PeerInfo(
          origin: peer,
          anonymousId: "",
          advertisedShortCode: "",
          displayName: "",
          seenAt: now,
          lastAlignAt: nil,
          paired: true,
          autoConnect: auto,
          affinity: self.pairsBroker.affinity(for: peer)
        )
      }
      self.lock.unlock()
      if auto {
        self.scheduleAlign(peer)
      }
    }
  }

  public static let preferenceDisplayName = "sepzok.store.display_name"

  public static func resolveLocalDisplayName(preferences: UserDefaults = .standard) -> String {
    if let custom = preferences.string(forKey: preferenceDisplayName)?
      .trimmingCharacters(in: .whitespacesAndNewlines),
      !custom.isEmpty
    {
      return custom
    }
    #if canImport(UIKit)
    let host = UIDevice.current.name.trimmingCharacters(in: .whitespacesAndNewlines)
    if !host.isEmpty { return host }
    return "手机"
    #else
    let host = Host.current().localizedName?
      .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    if !host.isEmpty { return host }
    return "电脑"
    #endif
  }

  private func loadBondsFromPreferences() {
    if let data = preferences.data(forKey: Self.preferencePeerBondsMap),
       let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    {
      var map: [String: PairBroker.Bond] = [:]
      for (k, v) in obj {
        guard let row = v as? [String: Any],
              let token = row["token"] as? String,
              !token.isEmpty
        else { continue }
        let auto = (row["auto_connect"] as? Bool) ?? true
        let affinity = PairBroker.normalizeAffinity(row["affinity"] as? String)
        let anon = (row["anonymous_id"] as? String)?
          .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        map[k] = PairBroker.Bond(
          token: token,
          autoConnect: auto,
          affinity: affinity,
          anonymousId: anon
        )
      }
      pairsBroker.loadBonds(map)
      return
    }
    if let data = preferences.data(forKey: Self.preferencePeerTokensMap),
       let obj = try? JSONSerialization.jsonObject(with: data) as? [String: String]
    {
      pairsBroker.loadPeerTokens(obj)
    }
  }

  public func setPeerOwnerToken(_ token: String) {
    peerOwnerToken = token.trimmingCharacters(in: .whitespacesAndNewlines)
    preferences.set(peerOwnerToken, forKey: Self.preferencePeerToken)
  }

  public func listPeers() -> [PeerInfo] {
    lock.lock()
    let bondsChanged = prunePeersLocked(now: Date().timeIntervalSince1970)
    let list = Array(peers.values).sorted { $0.origin < $1.origin }
    lock.unlock()
    if bondsChanged { persistBonds() }
    return list
  }

  /// Drop stale unpaired rows and collapse same-device origins (port churn).
  @discardableResult
  private func prunePeersLocked(now: TimeInterval) -> Bool {
    var bondsChanged = false
    let staleBefore = now - Self.peerStaleSec
    for (origin, p) in peers {
      let paired = p.paired || pairsBroker.isPaired(origin)
      if !paired && p.seenAt < staleBefore {
        peers.removeValue(forKey: origin)
      }
    }
    var groups: [String: [PeerInfo]] = [:]
    for p in peers.values {
      let key = Self.peerIdentityKey(
        anonymousId: p.anonymousId,
        shortCode: p.shortCode
      )
      guard !key.isEmpty else { continue }
      groups[key, default: []].append(p)
    }
    for (_, group) in groups where group.count > 1 {
      guard let keeper = Self.pickPeerKeeper(
        group.map {
          (
            origin: $0.origin,
            seenAt: $0.seenAt,
            paired: $0.paired || pairsBroker.isPaired($0.origin)
          )
        }
      )
      else { continue }
      for p in group where p.origin != keeper {
        if pairsBroker.bond(for: p.origin) != nil {
          let hadKeeper = pairsBroker.bond(for: keeper) != nil
          if pairsBroker.moveBond(from: p.origin, to: hadKeeper ? nil : keeper) {
            bondsChanged = true
          }
          if !hadKeeper, let bond = pairsBroker.bond(for: keeper), let kept = peers[keeper] {
            peers[keeper] = PeerInfo(
              origin: kept.origin,
              anonymousId: kept.anonymousId.isEmpty ? p.anonymousId : kept.anonymousId,
              advertisedShortCode: kept.advertisedShortCode.isEmpty
                ? p.advertisedShortCode : kept.advertisedShortCode,
              displayName: kept.displayName.isEmpty ? p.displayName : kept.displayName,
              seenAt: max(kept.seenAt, p.seenAt),
              lastAlignAt: kept.lastAlignAt ?? p.lastAlignAt,
              paired: true,
              autoConnect: bond.autoConnect,
              affinity: bond.affinity,
              seenViaBle: kept.seenViaBle || p.seenViaBle,
              seenViaMulticast: kept.seenViaMulticast || p.seenViaMulticast,
              seenViaScan: kept.seenViaScan || p.seenViaScan
            )
          }
        }
        peers.removeValue(forKey: p.origin)
      }
    }
    return bondsChanged
  }

  /// Identity for dedupe: anonymous_id, else wire short code. Empty → no merge.
  public static func peerIdentityKey(anonymousId: String, shortCode: String) -> String {
    let anon = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    if !anon.isEmpty { return "anon:" + anon }
    let code = shortCode.trimmingCharacters(in: .whitespacesAndNewlines)
    if OapBeacon.isWireShortCode(code) { return "code:" + code }
    return ""
  }

  /// Prefer paired, then newest seenAt.
  public static func pickPeerKeeper(
    _ rows: [(origin: String, seenAt: TimeInterval, paired: Bool)]
  ) -> String? {
    guard !rows.isEmpty else { return nil }
    return rows.max { a, b in
      if a.paired != b.paired { return !a.paired && b.paired }
      if a.seenAt != b.seenAt { return a.seenAt < b.seenAt }
      return a.origin < b.origin
    }?.origin
  }

  private static let peerStaleSec: TimeInterval = 45

  public func listIncomingOffers() -> [PairBroker.Offer] {
    pairsBroker.listIncoming()
  }

  /// Inject a peer origin (emulator host bridge / tests). Same path as a UDP beacon.
  public func notePeer(
    _ peerOrigin: String,
    anonymousId: String = "",
    shortCode: String = "",
    viaBle: Bool = false,
    viaMulticast: Bool = false,
    viaScan: Bool = false
  ) {
    var cleaned = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while cleaned.hasSuffix("/") { cleaned.removeLast() }
    guard !cleaned.isEmpty, cleaned != origin else { return }
    onPeer(
      cleaned,
      anonymousId: anonymousId,
      shortCode: shortCode,
      viaBle: viaBle,
      viaMulticast: viaMulticast,
      viaScan: viaScan
    )
  }

  /// First-time or re-bond: deliver offer with pair code; returns code for local UI.
  @discardableResult
  public func requestPair(peerOrigin: String) throws -> String {
    var peer = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while peer.hasSuffix("/") { peer.removeLast() }
    guard !peer.isEmpty, running, !origin.isEmpty else {
      throw ReplicaError.message("副本服务未启动")
    }
    if pairsBroker.isPaired(peer) {
      throw ReplicaError.message("已信任该设备，请直接连接")
    }
    guard probePeerReachable(peer, forceFresh: true) else {
      throw ReplicaError.message("对端局域网未通：请先进入同一网络后再连接")
    }
    let session = pairsBroker.beginOutgoing(peerOrigin: peer)
    let localCode = OapBeacon.shortCode(anonymousId: anonymousId)
    let bleOffer = OapBleWire.PairOffer(
      offerId: session.offerId,
      pairCode: session.pairCode,
      fromOrigin: origin,
      anonymousId: anonymousId,
      shortCode: localCode
    )
    do {
      try ReplicaClient.postPairOffer(
        peerOrigin: peer,
        offerId: session.offerId,
        fromOrigin: origin,
        displayName: displayName,
        pairCode: session.pairCode,
        anonymousId: anonymousId,
        shortCode: localCode
      )
      return session.pairCode
    } catch {
      if bleLink.available {
        try bleLink.sendPairOffer(bleOffer)
        return session.pairCode
      }
      throw error
    }
  }

  /// Trusted peer: connect/align with stored token — no pair code.
  public func connect(peerOrigin: String) throws -> AlignResult {
    var peer = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while peer.hasSuffix("/") { peer.removeLast() }
    peer = ensureReachableBondOrigin(peer)
    guard pairsBroker.isPaired(peer) || !peerOwnerToken.isEmpty else {
      throw ReplicaError.message("尚未信任该设备，请先连接并确认配对码")
    }
    guard probePeerReachable(peer, forceFresh: true) else {
      throw ReplicaError.message("对端局域网未通：请先进入同一网络后再连接")
    }
    return try alignNow(peerOrigin: peer)
  }

  /// User allowed an incoming offer: exchange tokens; `autoConnect` remembered on this device.
  /// LAN HTTP first; BLE when HTTP unreachable. Align runs after bond — failure means share-LAN (wave 3), bond stays.
  public func acceptPair(
    offerId: String,
    autoConnect: Bool = true,
    affinity: String = PairBroker.affinityNone
  ) throws {
    guard let offer = pairsBroker.takeIncoming(offerId) else {
      throw ReplicaError.message("连接请求已过期")
    }
    guard running, !origin.isEmpty else {
      throw ReplicaError.message("副本服务未启动")
    }
    let localCode = OapBeacon.shortCode(anonymousId: anonymousId)
    let aff = PairBroker.normalizeAffinity(affinity)
    var peerToken = ownerToken
    var bondOrigin = offer.fromOrigin
    do {
      let result = try ReplicaClient.postPairAccept(
        initiatorOrigin: offer.fromOrigin,
        offerId: offer.id,
        fromOrigin: origin,
        ownerToken: ownerToken,
        anonymousId: anonymousId,
        shortCode: localCode
      )
      peerToken = result.ownerToken
      bondOrigin = result.origin
    } catch {
      guard bleLink.available else { throw error }
      try bleLink.sendPairAccept(
        OapBleWire.PairAccept(
          offerId: offer.id,
          peerToken: ownerToken,
          fromOrigin: origin,
          anonymousId: anonymousId,
          shortCode: localCode,
          autoConnect: autoConnect
        )
      )
    }
    pairsBroker.setBond(
      for: bondOrigin,
      token: peerToken,
      autoConnect: autoConnect,
      affinity: aff,
      anonymousId: offer.anonymousId
    )
    if bondOrigin != offer.fromOrigin {
      pairsBroker.setBond(
        for: offer.fromOrigin,
        token: peerToken,
        autoConnect: autoConnect,
        affinity: aff,
        anonymousId: offer.anonymousId
      )
    }
    persistBonds()
    notePeer(
      offer.fromOrigin,
      anonymousId: offer.anonymousId,
      shortCode: offer.shortCode
    )
    // Same-LAN align; unreachable peer stays paired until share-network (wave 3).
    _ = try? alignNow(peerOrigin: offer.fromOrigin)
  }

  public func rejectPair(offerId: String) {
    pairsBroker.rejectIncoming(offerId)
  }

  public func listIncomingMineClaims() -> [MineClaimBroker.Claim] {
    mineClaimBroker.listIncoming()
  }

  public func listResolvedMineClaims() -> [MineClaimBroker.ResolvedOutgoing] {
    mineClaimBroker.listResolvedOutgoing()
  }

  @discardableResult
  public func takeResolvedMineClaim(_ claimId: String) -> MineClaimBroker.ResolvedOutgoing? {
    mineClaimBroker.takeResolvedOutgoing(claimId)
  }

  @discardableResult
  public func requestMineClaim(
    peerOrigin: String,
    targetDeviceId: String,
    targetName: String,
    fromDeviceId: String
  ) throws -> String {
    var peer = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while peer.hasSuffix("/") { peer.removeLast() }
    guard !peer.isEmpty, running, !origin.isEmpty else {
      throw ReplicaError.message("副本服务未启动")
    }
    guard pairsBroker.isPaired(peer) else {
      throw ReplicaError.message("尚未信任该设备，请先连接")
    }
    let session = mineClaimBroker.beginOutgoing(
      peerOrigin: peer,
      targetDeviceId: targetDeviceId,
      targetName: targetName
    )
    try ReplicaClient.postMineClaim(
      peerOrigin: peer,
      claimId: session.claimId,
      fromOrigin: origin,
      fromDisplayName: displayName,
      fromDeviceId: fromDeviceId,
      fromAnonymousId: anonymousId,
      nameForTarget: targetName
    )
    return session.claimId
  }

  public func acceptMineClaim(claimId: String) throws {
    guard let claim = mineClaimBroker.takeIncoming(claimId) else {
      throw ReplicaError.message("加入请求已过期")
    }
    guard running, !origin.isEmpty else {
      throw ReplicaError.message("副本服务未启动")
    }
    try ReplicaClient.postMineClaimAccept(
      initiatorOrigin: claim.fromOrigin,
      claimId: claim.id,
      fromOrigin: origin,
      fromDeviceId: anonymousId,
      fromDisplayName: displayName,
      fromAnonymousId: anonymousId
    )
  }

  public func rejectMineClaim(claimId: String) {
    guard let claim = mineClaimBroker.takeIncoming(claimId) else { return }
    try? ReplicaClient.postMineClaimReject(
      initiatorOrigin: claim.fromOrigin,
      claimId: claim.id
    )
  }

  public func setAutoConnect(peerOrigin: String, enabled: Bool) {
    pairsBroker.setAutoConnect(for: peerOrigin, enabled)
    persistBonds()
    lock.lock()
    if let prev = peers[peerOrigin] {
      peers[peerOrigin] = PeerInfo(
        origin: prev.origin,
        anonymousId: prev.anonymousId,
        advertisedShortCode: prev.advertisedShortCode,
        displayName: prev.displayName,
        seenAt: prev.seenAt,
        lastAlignAt: prev.lastAlignAt,
        paired: prev.paired,
        autoConnect: pairsBroker.autoConnect(for: peerOrigin),
        affinity: pairsBroker.affinity(for: peerOrigin)
      )
    }
    lock.unlock()
  }

  public func setPeerAffinity(peerOrigin: String, affinity: String) {
    pairsBroker.setAffinity(for: peerOrigin, affinity)
    persistBonds()
    lock.lock()
    if let prev = peers[peerOrigin] {
      peers[peerOrigin] = PeerInfo(
        origin: prev.origin,
        anonymousId: prev.anonymousId,
        advertisedShortCode: prev.advertisedShortCode,
        displayName: prev.displayName,
        seenAt: prev.seenAt,
        lastAlignAt: prev.lastAlignAt,
        paired: prev.paired,
        autoConnect: pairsBroker.autoConnect(for: peerOrigin),
        affinity: pairsBroker.affinity(for: peerOrigin)
      )
    }
    lock.unlock()
  }

  public func forgetPeer(peerOrigin: String) {
    let peer = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    pairsBroker.forget(peer)
    persistBonds()
    lock.lock()
    peers.removeValue(forKey: peer)
    lock.unlock()
  }

  /// Listen-only by default. Pass expose=true or call setExposed after start.
  public func start(preferLan: Bool = true, expose: Bool = false) throws {
    lock.lock()
    if running {
      lock.unlock()
      if expose { setExposed(true) }
      return
    }
    // iOS Simulator's getifaddrs often returns the Mac LAN IP, but binding that
    // address is not reachable from the host. Bind any + advertise loopback so
    // same-Mac DSH / Vite can reach the sim over 127.0.0.1.
    #if targetEnvironment(simulator)
    let bindHost = "0.0.0.0"
    let advertiseHost = "127.0.0.1"
    #else
    let bindHost = preferLan ? (LanAddress.firstIPv4() ?? "127.0.0.1") : "127.0.0.1"
    let advertiseHost = bindHost
    #endif
    lanBindHost = advertiseHost
    let fd = socket(AF_INET, SOCK_STREAM, 0)
    guard fd >= 0 else {
      lock.unlock()
      throw ReplicaError.message("socket failed")
    }
    var yes: Int32 = 1
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout.size(ofValue: yes)))
    var addr = sockaddr_in()
    addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    addr.sin_family = sa_family_t(AF_INET)
    addr.sin_port = 0
    addr.sin_addr.s_addr = inet_addr(bindHost)
    let bindOk = withUnsafePointer(to: &addr) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        Darwin.bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
      }
    }
    guard bindOk == 0, Darwin.listen(fd, 16) == 0 else {
      Darwin.close(fd)
      lock.unlock()
      throw ReplicaError.message("bind/listen failed on \(bindHost)")
    }
    var got = sockaddr_in()
    var len = socklen_t(MemoryLayout<sockaddr_in>.size)
    _ = withUnsafeMutablePointer(to: &got) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        getsockname(fd, $0, &len)
      }
    }
    port = Int(UInt16(bigEndian: got.sin_port))
    origin = "http://\(advertiseHost):\(port)"
    serverFD = fd
    http = ReplicaHttp(
      ownerToken: ownerToken,
      localOrigin: { [weak self] in self?.origin ?? "" },
      displayName: displayName,
      pairsBroker: pairsBroker,
      mineClaimBroker: mineClaimBroker,
      listRecords: { [store] in store.listStorageRecords() },
      importRecords: { [store] rows in store.importStorage(rows) },
      localAnonymousId: { [weak self] in self?.anonymousId ?? "" },
      localShortCode: { [weak self] in
        guard let self else { return "" }
        return OapBeacon.shortCode(anonymousId: self.anonymousId)
      },
      onAcceptPeerIdentity: { [weak self] peer, anon, code in
        self?.notePeer(peer, anonymousId: anon, shortCode: code)
      },
      onAnnouncePeer: { [weak self] peer, anon, code in
        self?.notePeer(peer, anonymousId: anon, shortCode: code)
      },
      isMinePeerOrigin: { MineHostCapabilityMesh.isMinePeerOrigin($0) }
    ).withCatalog(
      list: { [workspaceRoot] in
        WorkspaceAppCatalog.listCatalogApps(durableRoot: workspaceRoot).map { row in
          ReplicaHttp.CatalogApp(
            packageKey: row.packageKey,
            name: row.name,
            icon: row.icon,
            actions: row.actions,
            ports: row.ports
          )
        }
      },
      export: { [workspaceRoot] pk, includeStorage in
        WorkspaceAppCatalog.exportOpenAppPackageJson(
          durableRoot: workspaceRoot,
          packageKey: pk,
          includeLinkedStorage: includeStorage
        )
      }
    ).withImportPackage { [workspaceRoot] pack in
      WorkspaceAppCatalog.importOpenAppPackage(durableRoot: workspaceRoot, pack: pack) != nil
    }.withActionHandler { [workspaceRoot] pk, action, _ in
      let rows = WorkspaceAppCatalog.listCatalogApps(durableRoot: workspaceRoot)
      guard let row = rows.first(where: { $0.packageKey == pk }) else { return false }
      return row.actions.contains(action) || row.ports.contains(action)
    }.withHostCapabilityHandlers(
      list: { [weak self] in
        MineHostCapabilityMesh.listAdverts { slot in
          self?.hostSlotReady?(slot) ?? false
        }
      },
      rpc: { [weak self] slot, method, body, peerOrigin in
        self?.dispatchHostRpc(
          slot: slot,
          method: method,
          body: body,
          peerOrigin: peerOrigin
        )
          ?? [
            "ok": false,
            "status": 501,
            "body": ["error": "host_rpc_unwired"],
          ]
      },
      session: { [weak self] op, peer, body in
        self?.dispatchHostSession(op: op, peerOrigin: peer, body: body)
          ?? [
            "ok": false,
            "status": 501,
            "body": ["error": "host_session_unwired"],
          ]
      }
    )
    running = true
    lock.unlock()
    acceptLoop()
    startMulticastReceive()
    applyDiscoverTransport()
    if expose { setExposed(true) }
  }

  /// Prefer BLE or LAN multicast for nearby discovery / pair (legacy exclusive).
  public func setDiscoverTransport(_ transport: String) {
    if transport == Self.transportLan {
      setDiscoverChannels(ble: false, lan: true)
    } else {
      setDiscoverChannels(ble: true, lan: false)
    }
  }

  /// Independent Bluetooth + Wi‑Fi discovery switches (both may be on).
  public func setDiscoverChannels(ble: Bool, lan: Bool) {
    discoverBle = ble
    discoverLan = lan
    syncDiscoverTransportLabel()
    preferences.set(discoverBle, forKey: Self.preferenceDiscoverBle)
    preferences.set(discoverLan, forKey: Self.preferenceDiscoverLan)
    preferences.set(discoverTransport, forKey: Self.preferenceDiscoverTransport)
    if running { applyDiscoverTransport() }
  }

  private func syncDiscoverTransportLabel() {
    if discoverBle && !discoverLan {
      discoverTransport = Self.transportBle
    } else if !discoverBle && discoverLan {
      discoverTransport = Self.transportLan
    } else {
      discoverTransport = Self.transportBle
    }
  }

  private func applyDiscoverTransport() {
    guard running else { return }
    if discoverBle {
      startBleIfOwner()
    } else {
      bleLink.stop()
    }
    if discoverLan && exposed {
      startBeaconSend()
    } else {
      stopBeaconSend()
    }
  }

  private func stopBeaconSend() {
    lock.lock()
    beaconTimer?.cancel()
    beaconTimer = nil
    lock.unlock()
  }

  private func wireBleCallbacks() {
    bleLink.onPeerIdentity = { [weak self] id in
      guard let self else { return }
      for origin in id.lanOrigins {
        self.notePeer(
          origin,
          anonymousId: id.anonymousId,
          shortCode: id.shortCode,
          viaBle: true
        )
      }
    }
    bleLink.onPairOffer = { [weak self] offer in
      guard let self else { return }
      _ = self.pairsBroker.ingestIncoming(
        offerId: offer.offerId,
        fromOrigin: offer.fromOrigin,
        displayName: "",
        pairCode: offer.pairCode,
        anonymousId: offer.anonymousId,
        shortCode: offer.shortCode
      )
      self.notePeer(
        offer.fromOrigin,
        anonymousId: offer.anonymousId,
        shortCode: offer.shortCode,
        viaBle: true
      )
    }
    bleLink.onPairAccept = { [weak self] accept in
      guard let self else { return }
      if self.pairsBroker.finishOutgoingAccept(
        offerId: accept.offerId,
        fromOrigin: accept.fromOrigin,
        peerToken: accept.peerToken,
        autoConnect: accept.autoConnect,
        anonymousId: accept.anonymousId
      ) {
        self.persistBonds()
        self.notePeer(
          accept.fromOrigin,
          anonymousId: accept.anonymousId,
          shortCode: accept.shortCode,
          viaBle: true
        )
      }
    }
    bleLink.onOriginPush = { [weak self] id in
      guard let self else { return }
      for origin in id.lanOrigins {
        self.notePeer(
          origin,
          anonymousId: id.anonymousId,
          shortCode: id.shortCode,
          viaBle: true
        )
      }
    }
    bleLink.onShareLan = { [weak self] share in
      guard let self else { return }
      self.lock.lock()
      if share.active {
        self.shareLanDisplaySsid = share.ssid
        self.shareLanDisplayPassword = share.password
      } else {
        self.shareLanDisplaySsid = ""
        self.shareLanDisplayPassword = ""
      }
      self.lock.unlock()
    }
  }

  /// Mac: guidance only (no LocalOnlyHotspot). Prefer phone hotspot; Sharing prefs stay manual.
  public func startShareLan() throws -> (ssid: String, password: String) {
    throw ReplicaError.message("请在手机上点「由本机开网络」，或打开系统「共享」设置里的互联网共享")
  }

  public func stopShareLan() {
    lock.lock()
    shareLanLocalActive = false
    shareLanDisplaySsid = ""
    shareLanDisplayPassword = ""
    lock.unlock()
    bleLink.pushShareLan(OapBleWire.ShareLan(ssid: "", password: "", active: false))
  }

  /// Apply credentials after LocalOnlyHotspot (Android) and push over BLE.
  public func noteLocalShareLan(ssid: String, password: String) {
    lock.lock()
    shareLanLocalActive = true
    shareLanDisplaySsid = ssid
    shareLanDisplayPassword = password
    lock.unlock()
    bleLink.pushShareLan(
      OapBleWire.ShareLan(ssid: ssid, password: password, active: true)
    )
  }

  private func startBleIfOwner() {
    guard OapBleLink.ownerEnabled else { return }
    let code = OapBeacon.shortCode(anonymousId: anonymousId)
    let origins = origin.isEmpty ? [] : [origin]
    bleLink.start(
      identity: OapBleWire.Identity(
        anonymousId: anonymousId,
        shortCode: code,
        lanOrigins: origins
      )
    )
  }

  private func bleIdentityNow() -> OapBleWire.Identity {
    OapBleWire.Identity(
      anonymousId: anonymousId,
      shortCode: OapBeacon.shortCode(anonymousId: anonymousId),
      lanOrigins: origin.isEmpty ? [] : [origin]
    )
  }

  /// After LAN rebind / hotspot join: refresh local advertise and push new origins over BLE.
  public func pushLanOriginsOverBle() {
    let id = bleIdentityNow()
    bleLink.updateIdentity(id)
    bleLink.pushOrigins(id)
  }

  /// Short HTTP probe used before align / share-LAN sheet.
  private let probeCacheLock = NSLock()
  private var probeCache: [String: (at: TimeInterval, reachable: Bool)] = [:]
  private let probeCacheTtl: TimeInterval = 3
  private var probeRefreshInFlight = Set<String>()

  public func probePeerReachable(
    _ peerOrigin: String,
    forceFresh: Bool = false
  ) -> Bool {
    var peer = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while peer.hasSuffix("/") { peer.removeLast() }
    guard !peer.isEmpty else { return false }
    if !forceFresh {
      probeCacheLock.lock()
      if let entry = probeCache[peer],
        Date().timeIntervalSince1970 - entry.at < probeCacheTtl
      {
        let reachable = entry.reachable
        probeCacheLock.unlock()
        return reachable
      }
      probeCacheLock.unlock()
    }
    guard let url = URL(string: peer + "/v1") else { return false }
    var req = URLRequest(url: url, timeoutInterval: 1.2)
    req.httpMethod = "GET"
    req.setValue("application/vnd.open-app+json", forHTTPHeaderField: "Accept")
    let sem = DispatchSemaphore(value: 0)
    var ok = false
    // Ephemeral session: do not inherit system HTTP proxy for LAN peers.
    let session = URLSession(configuration: .ephemeral)
    session.dataTask(with: req) { _, res, _ in
      if let http = res as? HTTPURLResponse, (200..<300).contains(http.statusCode) {
        ok = true
      }
      sem.signal()
    }.resume()
    _ = sem.wait(timeout: .now() + 1.5)
    probeCacheLock.lock()
    probeCache[peer] = (Date().timeIntervalSince1970, ok)
    probeCacheLock.unlock()
    return ok
  }

  /// Status polls: return cache immediately and refresh off the bridge thread.
  public func probePeerReachableCached(_ peerOrigin: String) -> Bool {
    var peer = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while peer.hasSuffix("/") { peer.removeLast() }
    guard !peer.isEmpty else { return false }
    probeCacheLock.lock()
    if let entry = probeCache[peer],
      Date().timeIntervalSince1970 - entry.at < probeCacheTtl
    {
      let reachable = entry.reachable
      probeCacheLock.unlock()
      return reachable
    }
    let stale = probeCache[peer]?.reachable
    let needRefresh = !probeRefreshInFlight.contains(peer)
    if needRefresh { probeRefreshInFlight.insert(peer) }
    probeCacheLock.unlock()
    if needRefresh {
      DispatchQueue.global(qos: .utility).async { [weak self] in
        defer {
          self?.probeCacheLock.lock()
          self?.probeRefreshInFlight.remove(peer)
          self?.probeCacheLock.unlock()
        }
        _ = self?.probePeerReachable(peer, forceFresh: true)
      }
    }
    return stale ?? false
  }

  /**
   User-driven connect/align/probe: if [requested] is dead but the bonded peer
   is already heard (or token-proves) at another origin, relocate first.
   Stops the false 「需要同一网络」 path after replica port churn.
   */
  public func ensureReachableBondOrigin(_ requested: String) -> String {
    var req = requested.trimmingCharacters(in: .whitespacesAndNewlines)
    while req.hasSuffix("/") { req.removeLast() }
    if req.isEmpty { return req }
    if probePeerReachable(req) { return req }
    guard let live = tryRelocateBondToLivePeer(staleOrigin: req) else { return req }
    return probePeerReachable(live) ? live : req
  }

  /// Prefer same bond anonymousId peers (newest first), else same-host peers.
  public static func rankRelocationCandidates(
    staleOrigin: String,
    bondAnonymousId: String,
    peers: [(origin: String, anonymousId: String, seenAt: TimeInterval)]
  ) -> [String] {
    var stale = staleOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while stale.hasSuffix("/") { stale.removeLast() }
    if stale.isEmpty { return [] }
    let anon = bondAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    if !anon.isEmpty {
      let byAnon =
        peers
        .filter {
          $0.origin != stale
            && $0.anonymousId.trimmingCharacters(in: .whitespacesAndNewlines) == anon
        }
        .sorted {
          if $0.seenAt != $1.seenAt { return $0.seenAt > $1.seenAt }
          return $0.origin < $1.origin
        }
        .map(\.origin)
      if !byAnon.isEmpty { return byAnon }
    }
    return peers
      .filter { $0.origin != stale && sameLanHost($0.origin, stale) }
      .sorted {
        if $0.seenAt != $1.seenAt { return $0.seenAt > $1.seenAt }
        return $0.origin < $1.origin
      }
      .map(\.origin)
  }

  public static func shouldRelocateBond(
    bondOrigin: String,
    freshOrigin: String,
    bondAnonymousId: String,
    beaconAnonymousId: String,
    matchByTokenProbe: Bool = false
  ) -> Bool {
    var from = bondOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    var to = freshOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while from.hasSuffix("/") { from.removeLast() }
    while to.hasSuffix("/") { to.removeLast() }
    if from.isEmpty || to.isEmpty || from == to { return false }
    let beaconAnon = beaconAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    if beaconAnon.isEmpty { return false }
    let bondAnon = bondAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    if !bondAnon.isEmpty { return bondAnon == beaconAnon }
    return matchByTokenProbe
  }

  public static func sameLanHost(_ originA: String, _ originB: String) -> Bool {
    guard let hostA = hostFromOrigin(originA), let hostB = hostFromOrigin(originB) else {
      return false
    }
    return hostA.caseInsensitiveCompare(hostB) == .orderedSame
  }

  private func tryRelocateBondToLivePeer(staleOrigin: String) -> String? {
    var stale = staleOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while stale.hasSuffix("/") { stale.removeLast() }
    guard !stale.isEmpty, let bond = pairsBroker.bond(for: stale) else { return nil }
    let anon = bond.anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    lock.lock()
    let peerRows = peers.values.map {
      (origin: $0.origin, anonymousId: $0.anonymousId, seenAt: $0.seenAt)
    }
    lock.unlock()
    let ranked = Self.rankRelocationCandidates(
      staleOrigin: stale,
      bondAnonymousId: anon,
      peers: peerRows
    )
    for candidate in ranked {
      lock.lock()
      let peerAnon = peers[candidate]?.anonymousId ?? ""
      lock.unlock()
      let matchByAnon = !anon.isEmpty && peerAnon == anon
      let matchLegacy =
        !matchByAnon
        && probeTokenAccepted(candidate, bond.token)
        && !probeTokenAccepted(stale, bond.token)
      if !matchByAnon && !matchLegacy { continue }
      if matchByAnon && !probePeerReachable(candidate) { continue }
      if pairsBroker.moveBond(from: stale, to: candidate) {
        let liveAnon = anon.isEmpty ? peerAnon : anon
        if !liveAnon.isEmpty {
          _ = pairsBroker.setBondAnonymousId(for: candidate, liveAnon)
        }
        lock.lock()
        peers.removeValue(forKey: stale)
        lock.unlock()
        persistBonds()
        return candidate
      }
    }
    return nil
  }

  private func reconcileBondOriginsByAnonymousId(
    freshOrigin: String,
    beaconAnonymousId: String
  ) {
    var fresh = freshOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    let anon = beaconAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    while fresh.hasSuffix("/") { fresh.removeLast() }
    if fresh.isEmpty || anon.isEmpty { return }
    var bondsChanged = false
    if pairsBroker.setBondAnonymousId(for: fresh, anon) {
      bondsChanged = true
    }
    for (origin, bond) in pairsBroker.allBonds() {
      if origin == fresh { continue }
      guard Self.shouldRelocateBond(
        bondOrigin: origin,
        freshOrigin: fresh,
        bondAnonymousId: bond.anonymousId,
        beaconAnonymousId: anon,
        matchByTokenProbe: false
      ) else { continue }
      if pairsBroker.moveBond(from: origin, to: fresh) {
        bondsChanged = true
        lock.lock()
        peers.removeValue(forKey: origin)
        lock.unlock()
        _ = pairsBroker.setBondAnonymousId(for: fresh, anon)
      }
    }
    if bondsChanged { persistBonds() }
  }

  private func reconcileLegacyBondOrigins(
    freshOrigin: String,
    beaconAnonymousId: String
  ) {
    var fresh = freshOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    let anon = beaconAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    while fresh.hasSuffix("/") { fresh.removeLast() }
    if fresh.isEmpty || anon.isEmpty { return }
    var bondsChanged = false
    for (origin, bond) in pairsBroker.allBonds() {
      if origin == fresh { continue }
      if !bond.anonymousId.isEmpty { continue }
      if !Self.sameLanHost(origin, fresh) { continue }
      let matchLegacy =
        probeTokenAccepted(fresh, bond.token) && !probeTokenAccepted(origin, bond.token)
      guard Self.shouldRelocateBond(
        bondOrigin: origin,
        freshOrigin: fresh,
        bondAnonymousId: "",
        beaconAnonymousId: anon,
        matchByTokenProbe: matchLegacy
      ) else { continue }
      if pairsBroker.moveBond(from: origin, to: fresh) {
        bondsChanged = true
        lock.lock()
        peers.removeValue(forKey: origin)
        lock.unlock()
        _ = pairsBroker.setBondAnonymousId(for: fresh, anon)
      }
    }
    if bondsChanged {
      persistBonds()
      if pairsBroker.autoConnect(for: fresh) {
        scheduleAlign(fresh)
      }
    }
  }

  private func probeTokenAccepted(_ peerOrigin: String, _ token: String) -> Bool {
    let t = token.trimmingCharacters(in: .whitespacesAndNewlines)
    var base = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while base.hasSuffix("/") { base.removeLast() }
    guard !t.isEmpty, !base.isEmpty, let url = URL(string: base + "/v1/replica/changes") else {
      return false
    }
    var req = URLRequest(url: url, timeoutInterval: 2.5)
    req.httpMethod = "GET"
    req.setValue("application/vnd.open-app+json", forHTTPHeaderField: "Accept")
    req.setValue("Bearer \(t)", forHTTPHeaderField: "Authorization")
    let sem = DispatchSemaphore(value: 0)
    var ok = false
    URLSession.shared.dataTask(with: req) { _, res, _ in
      if let http = res as? HTTPURLResponse, (200..<300).contains(http.statusCode) {
        ok = true
      }
      sem.signal()
    }.resume()
    _ = sem.wait(timeout: .now() + 3)
    return ok
  }

  /// Open-app GET for the SPA. `/v1` stays anonymous; menus and space-open send the bond token.
  public func peerGetJson(peerOrigin: String, path: String) throws -> [String: Any] {
    let token = pairsBroker.token(for: peerOrigin) ?? ""
    return try Self.peerGetJson(peerOrigin: peerOrigin, path: path, bearerToken: token)
  }

  /// Discovery, menus, and `/v1/space-open/{actionId}` (single segment).
  public static func isAllowedPeerGetJsonPath(_ path: String) -> Bool {
    if path == "/v1" || path == "/v1/space-menus" { return true }
    let prefix = "/v1/space-open/"
    guard path.hasPrefix(prefix) else { return false }
    let rest = String(path.dropFirst(prefix.count))
    return !rest.isEmpty && !rest.contains("/") && !rest.contains("?")
  }

  public static func peerGetJson(
    peerOrigin: String, path: String, bearerToken: String = ""
  ) throws -> [String: Any] {
    var peer = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while peer.hasSuffix("/") { peer.removeLast() }
    let p = path.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !peer.isEmpty, !p.isEmpty else {
      throw NSError(
        domain: "ReplicaHost", code: 400,
        userInfo: [NSLocalizedDescriptionKey: "peer_origin and path required"])
    }
    guard Self.isAllowedPeerGetJsonPath(p) else {
      throw NSError(
        domain: "ReplicaHost", code: 400,
        userInfo: [NSLocalizedDescriptionKey: "path not allowed"])
    }
    guard let url = URL(string: peer + p),
          let scheme = url.scheme?.lowercased(),
          scheme == "http" || scheme == "https"
    else {
      throw NSError(
        domain: "ReplicaHost", code: 400,
        userInfo: [NSLocalizedDescriptionKey: "peer_origin must be http(s)"])
    }
    var req = URLRequest(url: url, timeoutInterval: 8)
    req.httpMethod = "GET"
    req.setValue(
      "application/json, application/vnd.open-app+json", forHTTPHeaderField: "Accept")
    let bearer = bearerToken.trimmingCharacters(in: .whitespacesAndNewlines)
    if p != "/v1", !bearer.isEmpty {
      req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
    }
    let sem = DispatchSemaphore(value: 0)
    var httpStatus = 0
    var payload: Any = [String: Any]()
    var fail: String?
    URLSession.shared.dataTask(with: req) { data, res, err in
      defer { sem.signal() }
      if let err {
        fail = err.localizedDescription
        return
      }
      guard let http = res as? HTTPURLResponse else {
        fail = "no response"
        return
      }
      httpStatus = http.statusCode
      guard (200..<300).contains(http.statusCode) else {
        fail = "peer GET \(p) HTTP \(http.statusCode)"
        return
      }
      if let data, !data.isEmpty,
         let obj = try? JSONSerialization.jsonObject(with: data)
      {
        payload = obj
      }
    }.resume()
    _ = sem.wait(timeout: .now() + 9)
    if let fail {
      throw NSError(
        domain: "ReplicaHost", code: httpStatus == 0 ? 503 : httpStatus,
        userInfo: [NSLocalizedDescriptionKey: fail])
    }
    return [
      "ok": true,
      "http_status": httpStatus,
      "json": payload,
    ]
  }

  public func setExposed(_ on: Bool) {
    if on {
      // Wi‑Fi IP may have changed since start — rebind before advertising.
      _ = refreshLanBindIfStale()
    }
    lock.lock()
    guard running else {
      lock.unlock()
      return
    }
    if on {
      if exposed {
        lock.unlock()
        return
      }
      exposed = true
      heardOwnBeacon = false
      exposedAt = Date().timeIntervalSince1970
      let known = Array(peers.keys)
      lock.unlock()
      applyDiscoverTransport()
      // Heard peers while listen-only — push identity now that we allow discovery.
      for peer in known {
        maybeUnicastIdentityReply(peer, force: true)
      }
    } else {
      if !exposed {
        lock.unlock()
        return
      }
      exposed = false
      heardOwnBeacon = false
      exposedAt = 0
      beaconTimer?.cancel()
      beaconTimer = nil
      lock.unlock()
    }
  }

  /// When the bound LAN IP left the machine (Wi‑Fi roam / VPN), rebind HTTP + origin.
  /// Keeps peers and pair bonds; restores prior `exposed`. Returns true if rebound.
  @discardableResult
  public func refreshLanBindIfStale() -> Bool {
    lock.lock()
    guard running else {
      lock.unlock()
      return false
    }
    let bound = lanBindHost
    let wasExposed = exposed
    // Loopback product path: do not chase LAN.
    if bound == "127.0.0.1" || bound.isEmpty {
      lock.unlock()
      return false
    }
    if LanAddress.isCurrentLocalHost(bound) {
      lock.unlock()
      return false
    }
    guard let next = LanAddress.firstIPv4(), next != bound else {
      lock.unlock()
      return false
    }
    lock.unlock()
    stop()
    do {
      try start(preferLan: true, expose: wasExposed)
      pushLanOriginsOverBle()
      return true
    } catch {
      // Do not call setExposed here — it re-enters refreshLanBindIfStale.
      try? start(preferLan: true, expose: false)
      if running { pushLanOriginsOverBle() }
      return running
    }
  }

  /// Test hook: expose with probe window elapsed and no self-echo / peers.
  public func testingSetMulticastReceiveFault() {
    lock.lock()
    exposed = true
    heardOwnBeacon = false
    peers.removeAll()
    exposedAt = Date().timeIntervalSince1970 - multicastRecvProbeSec - 1
    lock.unlock()
  }

  /// Test hook: mark that this host heard its own beacon.
  public func testingMarkHeardOwnBeacon() {
    lock.lock()
    heardOwnBeacon = true
    lock.unlock()
  }

  /// Test hook: claim a LAN bind host without rebinding the socket (stale-IP simulation).
  public func testingForceLanBindHost(_ host: String) {
    lock.lock()
    lanBindHost = host.trimmingCharacters(in: .whitespacesAndNewlines)
    lock.unlock()
  }

  /// Bound advertise host (for tests / probes).
  public var lanBindHostForProbe: String {
    lock.lock()
    defer { lock.unlock() }
    return lanBindHost
  }

  public func stop() {
    bleLink.stop()
    lock.lock()
    running = false
    exposed = false
    beaconTimer?.cancel()
    beaconTimer = nil
    if serverFD >= 0 { Darwin.close(serverFD); serverFD = -1 }
    if multicastFD >= 0 { Darwin.close(multicastFD); multicastFD = -1 }
    http = nil
    origin = ""
    port = 0
    lock.unlock()
  }

  public func alignNow(peerOrigin: String, ownerToken: String? = nil) throws -> AlignResult {
    var peer = peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)
    while peer.hasSuffix("/") { peer.removeLast() }
    peer = ensureReachableBondOrigin(peer)
    let token =
      (ownerToken?.isEmpty == false ? ownerToken! : nil)
      ?? pairsBroker.token(for: peer)
      ?? (peerOwnerToken.isEmpty ? nil : peerOwnerToken)
    guard let token, !peer.isEmpty else {
      throw ReplicaError.message("尚未配对：请先选择设备并确认配对")
    }
    guard probePeerReachable(peer, forceFresh: true) else {
      throw ReplicaError.message("对端局域网未通：请先进入同一网络后再对齐")
    }
    let local = origin.isEmpty ? "http://127.0.0.1:\(port)" : origin
    let result = try ReplicaClient.alignWithPeer(
      peerOrigin: peer,
      peerOwnerToken: token,
      localOrigin: local,
      localRecords: store.listStorageRecords(),
      applyRemote: { [store] rows in store.importStorage(rows) }
    )
    touchAlign(peer)
    return result
  }

  private func persistBonds() {
    let bonds = pairsBroker.allBonds()
    var obj: [String: [String: Any]] = [:]
    for (k, b) in bonds {
      var row: [String: Any] = [
        "token": b.token,
        "auto_connect": b.autoConnect,
        "affinity": PairBroker.normalizeAffinity(b.affinity),
      ]
      if !b.anonymousId.isEmpty {
        row["anonymous_id"] = b.anonymousId
      }
      obj[k] = row
    }
    if let data = try? JSONSerialization.data(withJSONObject: obj) {
      preferences.set(data, forKey: Self.preferencePeerBondsMap)
    }
    // Keep legacy flat map in sync for older headless readers.
    let flat = bonds.mapValues(\.token)
    if let data = try? JSONSerialization.data(withJSONObject: flat) {
      preferences.set(data, forKey: Self.preferencePeerTokensMap)
    }
  }

  private func acceptLoop() {
    let fd = serverFD
    acceptQueue.async { [weak self] in
      while let self, self.running {
        var addr = sockaddr_in()
        var len = socklen_t(MemoryLayout<sockaddr_in>.size)
        let client = withUnsafeMutablePointer(to: &addr) {
          $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            accept(fd, $0, &len)
          }
        }
        if client < 0 {
          if self.running { continue } else { break }
        }
        self.acceptQueue.async {
          self.serve(client)
        }
      }
    }
  }

  private func serve(_ client: Int32) {
    defer { Darwin.close(client) }
    var buffer = [UInt8](repeating: 0, count: 64 * 1024)
    var received = 0
    var headerEnd = -1
    while received < buffer.count {
      let n = read(client, &buffer[received], buffer.count - received)
      if n <= 0 { return }
      received += n
      if received >= 4 {
        for i in 3..<received {
          if buffer[i - 3] == 13, buffer[i - 2] == 10, buffer[i - 1] == 13, buffer[i] == 10 {
            headerEnd = i + 1
            break
          }
        }
      }
      if headerEnd >= 0 { break }
    }
    guard headerEnd > 0,
          let headerText = String(bytes: buffer[0..<headerEnd], encoding: .utf8)
    else { return }
    let lines = headerText.split(separator: "\r\n", omittingEmptySubsequences: false).map(String.init)
    guard let requestLine = lines.first else { return }
    let parts = requestLine.split(separator: " ")
    guard parts.count >= 2 else { return }
    let method = String(parts[0])
    let path = String(parts[1])
    var contentLength = 0
    var authorization: String?
    for line in lines.dropFirst() {
      if line.isEmpty { break }
      guard let colon = line.firstIndex(of: ":") else { continue }
      let name = line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()
      let value = line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
      if name == "content-length" { contentLength = Int(value) ?? 0 }
      if name == "authorization" { authorization = value }
    }
    var body: String?
    if contentLength > 0 {
      var bodyBytes = Array(buffer[headerEnd..<received])
      while bodyBytes.count < contentLength {
        var chunk = [UInt8](repeating: 0, count: contentLength - bodyBytes.count)
        let n = read(client, &chunk, chunk.count)
        if n <= 0 { break }
        bodyBytes.append(contentsOf: chunk.prefix(n))
      }
      body = String(bytes: bodyBytes.prefix(contentLength), encoding: .utf8)
    }
    guard let http else { return }
    let res = http.handle(
      method: method,
      pathRaw: path,
      authorization: authorization,
      bodyText: body
    )
    let statusText: String
    switch res.status {
    case 201: statusText = "Created"
    case 204: statusText = "No Content"
    case 400: statusText = "Bad Request"
    case 401: statusText = "Unauthorized"
    case 404: statusText = "Not Found"
    default: statusText = (200...299).contains(res.status) ? "OK" : "Error"
    }
    let bodyData = Data(res.body.utf8)
    let head =
      "HTTP/1.1 \(res.status) \(statusText)\r\n" +
      "Content-Type: \(res.contentType)\r\n" +
      "Content-Length: \(bodyData.count)\r\n" +
      "Access-Control-Allow-Origin: *\r\n" +
      "Access-Control-Allow-Headers: Authorization, Content-Type, Accept\r\n" +
      "Connection: close\r\n\r\n"
    var payload = Data(head.utf8)
    if res.status != 204 { payload.append(bodyData) }
    _ = payload.withUnsafeBytes { raw in
      guard let base = raw.bindMemory(to: UInt8.self).baseAddress else { return 0 }
      return write(client, base, payload.count)
    }
  }

  /** Join multicast and receive only — no outbound identity until setExposed. */
  private func startMulticastReceive() {
    let fd = socket(AF_INET, SOCK_DGRAM, 0)
    guard fd >= 0 else {
      Self.discoverLog("socket_failed", ["error": "fd"])
      return
    }
    var yes: Int32 = 1
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout.size(ofValue: yes)))
    // Allow tests / second host on same machine to join discover (macOS needs REUSEPORT).
    setsockopt(fd, SOL_SOCKET, SO_REUSEPORT, &yes, socklen_t(MemoryLayout.size(ofValue: yes)))
    var addr = sockaddr_in()
    addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    addr.sin_family = sa_family_t(AF_INET)
    addr.sin_port = OapBeacon.port.bigEndian
    addr.sin_addr.s_addr = INADDR_ANY
    let bindOk = withUnsafePointer(to: &addr) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        Darwin.bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
      }
    }
    guard bindOk == 0 else {
      Self.discoverLog("bind_failed", ["port": "\(OapBeacon.port)", "errno": "\(errno)"])
      Darwin.close(fd)
      return
    }
    let ifAddr = lanBindHost.isEmpty ? INADDR_ANY : inet_addr(lanBindHost)
    let ifaceLabel = lanBindHost.isEmpty ? "any" : lanBindHost
    Self.discoverLog("bind_iface", ["iface": ifaceLabel, "lan_ip": lanBindHost])
    var mreq = ip_mreq()
    mreq.imr_multiaddr.s_addr = inet_addr(OapBeacon.group)
    mreq.imr_interface.s_addr = ifAddr
    let joinRc =
      setsockopt(fd, IPPROTO_IP, IP_ADD_MEMBERSHIP, &mreq, socklen_t(MemoryLayout.size(ofValue: mreq)))
    if joinRc == 0 {
      Self.discoverLog("join_ok", ["iface": ifaceLabel])
    } else {
      Self.discoverLog("join_failed", ["iface": ifaceLabel, "errno": "\(errno)"])
    }
    var ttl: UInt8 = 1
    setsockopt(fd, IPPROTO_IP, IP_MULTICAST_TTL, &ttl, 1)
    var loop: u_char = 1
    setsockopt(fd, IPPROTO_IP, IP_MULTICAST_LOOP, &loop, 1)
    if ifAddr != INADDR_ANY {
      var ifa = ifAddr
      let ifRc =
        setsockopt(fd, IPPROTO_IP, IP_MULTICAST_IF, &ifa, socklen_t(MemoryLayout.size(ofValue: ifa)))
      if ifRc != 0 {
        Self.discoverLog("multicast_if_failed", ["iface": ifaceLabel, "errno": "\(errno)"])
      }
    }
    multicastFD = fd
    multicastRecvQueue.async { [weak self] in
      var buf = [UInt8](repeating: 0, count: 2048)
      while let self, self.running {
        let n = recv(fd, &buf, buf.count, 0)
        if n <= 0 { continue }
        guard let beacon = OapBeacon.parse(Data(buf.prefix(n))) else { continue }
        self.lock.lock()
        let localOrigin = self.origin
        self.lock.unlock()
        if beacon.origin == localOrigin {
          self.lock.lock()
          self.heardOwnBeacon = true
          self.lock.unlock()
          continue
        }
        self.onPeer(
          beacon.origin,
          anonymousId: beacon.anonymousId,
          shortCode: beacon.shortCode,
          viaMulticast: true
        )
      }
    }
  }

  private func startBeaconSend() {
    beaconTimer?.cancel()
    beaconTimer = nil
    let fd = multicastFD
    guard fd >= 0 else { return }
    let timer = DispatchSource.makeTimerSource(queue: discoverQueue)
    timer.schedule(deadline: .now(), repeating: 2.0)
    timer.setEventHandler { [weak self] in
      guard let self, self.running, self.exposed else { return }
      guard let packet = try? OapBeacon.encode(origin: self.origin, anonymousId: self.anonymousId)
      else { return }
      var dest = sockaddr_in()
      dest.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
      dest.sin_family = sa_family_t(AF_INET)
      dest.sin_port = OapBeacon.port.bigEndian
      dest.sin_addr.s_addr = inet_addr(OapBeacon.group)
      _ = packet.withUnsafeBytes { raw in
        guard let base = raw.bindMemory(to: UInt8.self).baseAddress else { return 0 }
        return withUnsafePointer(to: &dest) {
          $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            sendto(fd, base, packet.count, 0, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
          }
        }
      }
    }
    timer.resume()
    beaconTimer = timer
  }

  private func onPeer(
    _ peerOrigin: String,
    anonymousId: String = "",
    shortCode: String = "",
    viaBle: Bool = false,
    viaMulticast: Bool = false,
    viaScan: Bool = false
  ) {
    let now = Date().timeIntervalSince1970
    lock.lock()
    let prev = peers[peerOrigin]
    let trimmedAnon = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    let anon: String = {
      if !trimmedAnon.isEmpty { return trimmedAnon }
      let kept = prev?.anonymousId.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      if !kept.isEmpty { return kept }
      return OapBeacon.legacyAnonymousId(origin: peerOrigin)
    }()
    lock.unlock()
    // Relocate before reading bond flags so PeerInfo matches the moved key.
    if !anon.isEmpty {
      reconcileBondOriginsByAnonymousId(freshOrigin: peerOrigin, beaconAnonymousId: anon)
      acceptQueue.async { [weak self] in
        self?.reconcileLegacyBondOrigins(freshOrigin: peerOrigin, beaconAnonymousId: anon)
      }
    }
    let bond = pairsBroker.bond(for: peerOrigin)
    let paired = bond != nil || !peerOwnerToken.isEmpty
    let auto = bond?.autoConnect == true || (bond == nil && !peerOwnerToken.isEmpty)
    lock.lock()
    let prevAfter = peers[peerOrigin] ?? prev
    let wire = shortCode.trimmingCharacters(in: .whitespacesAndNewlines)
    let advertised: String = {
      if OapBeacon.isWireShortCode(wire) { return wire }
      if let prevAfter, OapBeacon.isWireShortCode(prevAfter.advertisedShortCode) {
        return prevAfter.advertisedShortCode
      }
      return OapBeacon.shortCode(anonymousId: anon)
    }()
    let keptName = paired ? (prevAfter?.displayName ?? "") : ""
    peers[peerOrigin] = PeerInfo(
      origin: peerOrigin,
      anonymousId: anon,
      advertisedShortCode: advertised,
      displayName: keptName,
      seenAt: now,
      lastAlignAt: prevAfter?.lastAlignAt,
      paired: paired || (prevAfter?.paired ?? false),
      autoConnect: auto,
      affinity: pairsBroker.affinity(for: peerOrigin),
      seenViaBle: (prevAfter?.seenViaBle == true) || viaBle,
      seenViaMulticast: (prevAfter?.seenViaMulticast == true) || viaMulticast,
      seenViaScan: (prevAfter?.seenViaScan == true) || viaScan
    )
    let shouldAlign =
      auto
      && (bond != nil || !peerOwnerToken.isEmpty)
      && (prevAfter?.lastAlignAt == nil || now - (prevAfter?.lastAlignAt ?? 0) >= alignCooldownMs)
    let needsNameFetch = paired && keptName.isEmpty
    lock.unlock()
    maybeUnicastIdentityReply(peerOrigin)
    if needsNameFetch {
      acceptQueue.async { [weak self] in self?.refreshPeerDisplayName(peerOrigin) }
    }
    guard shouldAlign else { return }
    scheduleAlign(peerOrigin)
  }

  private func refreshPeerDisplayName(_ peerOrigin: String) {
    guard let name = try? ReplicaClient.fetchDisplayName(peerOrigin: peerOrigin),
          !name.isEmpty
    else { return }
    lock.lock()
    if var prev = peers[peerOrigin], prev.paired, prev.displayName.isEmpty {
      prev.displayName = name
      peers[peerOrigin] = prev
    }
    lock.unlock()
  }

  private func scheduleAlign(_ peerOrigin: String) {
    lock.lock()
    if alignInFlight.contains(peerOrigin) {
      lock.unlock()
      return
    }
    alignInFlight.insert(peerOrigin)
    lock.unlock()
    acceptQueue.async { [weak self] in
      guard let self else { return }
      defer {
        self.lock.lock()
        self.alignInFlight.remove(peerOrigin)
        self.lock.unlock()
      }
      do {
        _ = try self.alignNow(peerOrigin: peerOrigin)
      } catch {
        self.touchAlign(peerOrigin)
      }
    }
  }

  private func touchAlign(_ peerOrigin: String) {
    let now = Date().timeIntervalSince1970
    lock.lock()
    let prev = peers[peerOrigin]
    let bond = pairsBroker.bond(for: peerOrigin)
    peers[peerOrigin] = PeerInfo(
      origin: peerOrigin,
      anonymousId: prev?.anonymousId ?? "",
      advertisedShortCode: prev?.advertisedShortCode ?? "",
      displayName: prev?.displayName ?? "",
      seenAt: prev?.seenAt ?? now,
      lastAlignAt: now,
      paired: prev?.paired == true || bond != nil || !peerOwnerToken.isEmpty,
      autoConnect: bond?.autoConnect ?? prev?.autoConnect ?? false,
      affinity: pairsBroker.affinity(for: peerOrigin),
      seenViaBle: prev?.seenViaBle == true,
      seenViaMulticast: prev?.seenViaMulticast == true,
      seenViaScan: prev?.seenViaScan == true
    )
    lock.unlock()
  }

  /// Multicast is often one-way; UDP unicast + HTTP announce so peers see our short code.
  private func maybeUnicastIdentityReply(_ peerOrigin: String, force: Bool = false) {
    lock.lock()
    let canSend = running && exposed
    let now = Date().timeIntervalSince1970
    let prevAt = lastUnicastReplyAt[peerOrigin] ?? 0
    if canSend, force || now - prevAt >= Self.unicastReplyCooldownSec {
      lastUnicastReplyAt[peerOrigin] = now
    } else {
      lock.unlock()
      return
    }
    let fd = multicastFD
    let localOrigin = origin
    let anon = anonymousId
    let localCode = OapBeacon.shortCode(anonymousId: anon)
    lock.unlock()
    if fd >= 0, let host = Self.hostFromOrigin(peerOrigin),
       let packet = try? OapBeacon.encode(origin: localOrigin, anonymousId: anon)
    {
      var dest = sockaddr_in()
      dest.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
      dest.sin_family = sa_family_t(AF_INET)
      dest.sin_port = OapBeacon.port.bigEndian
      dest.sin_addr.s_addr = inet_addr(host)
      if dest.sin_addr.s_addr != INADDR_NONE {
        _ = packet.withUnsafeBytes { raw in
          guard let base = raw.bindMemory(to: UInt8.self).baseAddress else { return 0 }
          return withUnsafePointer(to: &dest) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
              sendto(fd, base, packet.count, 0, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
          }
        }
      }
    }
    // TCP often works when UDP does not (same path as pair-offer).
    acceptQueue.async {
      try? ReplicaClient.postAnnounce(
        peerOrigin: peerOrigin,
        origin: localOrigin,
        anonymousId: anon,
        shortCode: localCode
      )
    }
  }

  private static let unicastReplyCooldownSec: TimeInterval = 8

  /// Developer Console / log — not Linked UI. Same key style as Android `oap_discover`.
  private static func discoverLog(_ event: String, _ fields: [String: String]) {
    let body =
      fields
      .map { key, value in
        "\(key)=\(value.replacingOccurrences(of: " ", with: "_"))"
      }
      .sorted()
      .joined(separator: " ")
    NSLog("oap_discover %@ %@", event, body)
  }

  private static func hostFromOrigin(_ peerOrigin: String) -> String? {
    guard let url = URL(string: peerOrigin.trimmingCharacters(in: .whitespacesAndNewlines)),
          let host = url.host?.trimmingCharacters(in: .whitespacesAndNewlines),
          !host.isEmpty
    else { return nil }
    return host
  }

  fileprivate func dispatchHostRpc(
    slot: String,
    method: String,
    body: [String: Any],
    peerOrigin: String
  ) -> [String: Any] {
    let share = MineHostCapabilityMesh.loadShare()
    let sid = (body["sessionId"] as? String ?? "")
      .trimmingCharacters(in: .whitespacesAndNewlines)
    let session = sid.isEmpty ? nil : MineHostCapabilityMesh.getSession(sid)
    let code = MineHostCapabilityMesh.slotVerdict(
      slot: slot,
      method: method,
      share: share,
      session: session,
      callerPeerOrigin: peerOrigin
    )
    if code != "allow" {
      let status = code == "unknown_slot" ? 404 : 403
      return [
        "ok": false,
        "status": status,
        "body": ["error": code, "code": code],
      ]
    }
    if MineHostCapabilityMesh.isProductSessionSlot(slot) {
      let methodTrim = method.trimmingCharacters(in: .whitespacesAndNewlines)
      if methodTrim == "listSpaces" {
        return [
          "ok": false,
          "status": 403,
          "body": ["error": "不允许的操作", "code": "verb_rejected"],
        ]
      }
      // Bind identity/space from consented session — ignore caller spoof.
      if let session {
        var merged = body
        if let spaceId = session.spaceId { merged["spaceId"] = spaceId }
        if let callerId = session.callerId { merged["callerId"] = callerId }
        if let callerName = session.callerName { merged["callerName"] = callerName }
        merged["allowWrite"] = session.allowWrite
        guard let onHostRpc else {
          return [
            "ok": false,
            "status": 501,
            "body": ["error": "host_rpc_unwired"],
          ]
        }
        return onHostRpc(slot, method, merged)
      }
    }
    guard let onHostRpc else {
      return [
        "ok": false,
        "status": 501,
        "body": ["error": "host_rpc_unwired"],
      ]
    }
    return onHostRpc(slot, method, body)
  }

  fileprivate func dispatchHostSession(
    op: String,
    peerOrigin: String,
    body: [String: Any]
  ) -> [String: Any] {
    switch op {
    case "open":
      let slot = (body["slot"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      let share = MineHostCapabilityMesh.loadShare()
      let code = MineHostCapabilityMesh.slotVerdict(
        slot: slot,
        method: "open",
        share: share,
        session: nil,
        callerPeerOrigin: peerOrigin
      )
      if code != "allow" {
        return [
          "ok": false,
          "status": code == "unknown_slot" ? 404 : 403,
          "body": ["error": code, "code": code],
        ]
      }
      let session = MineHostCapabilityMesh.openSession(slot: slot, peerOrigin: peerOrigin)
      if slot == "session.data" {
        return openSessionDataHostSession(session: session, body: body)
      }
      let requester =
        ((body["requesterName"] as? String) ?? (body["callerName"] as? String) ?? "")
      MineHostCapabilityMesh.noteCallerName(session.id, name: requester)
      let allowed = onHostSessionConsent?(slot, session.id) ?? false
      if !allowed {
        MineHostCapabilityMesh.closeSession(session.id)
        return [
          "ok": false,
          "status": 403,
          "body": ["error": "permission_denied", "code": "sensor_denied"],
        ]
      }
      MineHostCapabilityMesh.markConsented(session.id)
      return [
        "ok": true,
        "status": 200,
        "body": [
          "sessionId": session.id,
          "slot": slot,
          "maxShortSide": MineHostCapabilityMesh.cameraMaxShortSide,
          "maxSampleRate": MineHostCapabilityMesh.micMaxSampleRate,
          "ttlMs": MineHostCapabilityMesh.sessionTtlMs,
        ],
      ]
    case "close":
      let id = (body["sessionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      if !id.isEmpty { MineHostCapabilityMesh.closeSession(id) }
      return ["ok": true, "status": 200, "body": [:] as [String: Any]]
    case "status":
      let id = (body["sessionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard let s = MineHostCapabilityMesh.getSession(id), !s.closed else {
        return [
          "ok": false,
          "status": 404,
          "body": ["error": "session_gone"],
        ]
      }
      return [
        "ok": true,
        "status": 200,
        "body": [
          "sessionId": s.id,
          "slot": s.slot,
          "consented": s.consented,
        ],
      ]
    default:
      return [
        "ok": false,
        "status": 400,
        "body": ["error": "unknown_op"],
      ]
    }
  }

  /// Owner-side session.data open: pick space here, consent, ensure — peer gets only chosen id/name.
  private func openSessionDataHostSession(
    session: MineHostCapabilityMesh.Session,
    body: [String: Any]
  ) -> [String: Any] {
    let callerId = String(body["callerId"] as? String ?? "")
      .trimmingCharacters(in: .whitespacesAndNewlines)
    var callerName = String(body["callerName"] as? String ?? callerId)
      .trimmingCharacters(in: .whitespacesAndNewlines)
    if callerName.isEmpty { callerName = callerId }
    let allowWrite = body["allowWrite"] as? Bool == true
    if callerId.isEmpty || callerId == "admin" {
      MineHostCapabilityMesh.closeSession(session.id)
      return [
        "ok": false,
        "status": 403,
        "body": ["error": "调用方身份无效", "code": "bad_caller"],
      ]
    }
    let spaces = SessionDataHttp.listSpaceRows()
    if spaces.isEmpty {
      MineHostCapabilityMesh.closeSession(session.id)
      return [
        "ok": false,
        "status": 404,
        "body": ["error": "还没有空间", "code": "no_spaces"],
      ]
    }
    let chosen: SessionDataHttp.SpaceRow?
    if spaces.count == 1 {
      chosen = spaces[0]
    } else {
      let pairs = spaces.map { ($0.id, $0.name) }
      let pick = onSessionDataSpacePick?(pairs)
      chosen = spaces.first { $0.id == pick }
    }
    guard let chosen else {
      MineHostCapabilityMesh.closeSession(session.id)
      return [
        "ok": false,
        "status": 403,
        "body": ["error": "还没有选空间", "code": "space_pick_required"],
      ]
    }
    MineHostCapabilityMesh.bindSessionData(
      id: session.id,
      spaceId: chosen.id,
      spaceName: chosen.name,
      allowWrite: allowWrite,
      callerId: callerId,
      callerName: callerName
    )
    let allowed = onHostSessionConsent?("session.data", session.id) ?? false
    if !allowed {
      MineHostCapabilityMesh.closeSession(session.id)
      return [
        "ok": false,
        "status": 403,
        "body": ["error": "permission_denied", "code": "consent_denied"],
      ]
    }
    MineHostCapabilityMesh.markConsented(session.id)
    let ensure = SessionDataHttp.dispatch(
      method: "ensureIdentity",
      body: [
        "callerId": callerId,
        "callerName": callerName,
        "spaceId": chosen.id,
        "allowWrite": allowWrite,
      ]
    )
    if ensure["ok"] as? Bool != true {
      MineHostCapabilityMesh.closeSession(session.id)
      let errBody = ensure["body"] as? [String: Any] ?? [:]
      return [
        "ok": false,
        "status": ensure["status"] as? Int ?? 500,
        "body": [
          "error": errBody["error"] as? String ?? "身份写入失败",
          "code": errBody["code"] as? String ?? "ensure_failed",
        ],
      ]
    }
    return [
      "ok": true,
      "status": 200,
      "body": [
        "sessionId": session.id,
        "slot": "session.data",
        "spaceId": chosen.id,
        "spaceName": chosen.name,
        "recordContractVersion": SessionDataHttp.probeHealth(requireRecordV1: true) ? 1 : 0,
        "ttlMs": MineHostCapabilityMesh.sessionTtlMs,
      ] as [String: Any],
    ]
  }

}
