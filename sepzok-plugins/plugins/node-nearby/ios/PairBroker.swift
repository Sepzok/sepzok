import Foundation

/// Bluetooth-style LAN bonds: first connect shows a pair code; later reconnect uses stored token.
public final class PairBroker: @unchecked Sendable {
  public static let affinityNone = "none"
  public static let affinityFrequent = "frequent"

  public static func normalizeAffinity(_ raw: String?) -> String {
    let v = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    return v == affinityFrequent ? affinityFrequent : affinityNone
  }

  public struct Bond: Equatable, Sendable {
    public var token: String
    public var autoConnect: Bool
    /// none | frequent — frequent is a UX privilege on an existing bond.
    public var affinity: String
    /// Peer wire identity — survives replica listen-port churn when relocating bonds.
    public var anonymousId: String

    public init(
      token: String,
      autoConnect: Bool,
      affinity: String = PairBroker.affinityNone,
      anonymousId: String = ""
    ) {
      self.token = token
      self.affinity = PairBroker.normalizeAffinity(affinity)
      // Raw flag; setAffinity / setBond may force true when marking frequent.
      self.autoConnect = autoConnect
      self.anonymousId = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    }
  }

  public struct Offer: Equatable, Sendable, Identifiable {
    public var id: String
    public var fromOrigin: String
    public var displayName: String
    public var pairCode: String
    public var createdAt: TimeInterval
    /// Initiator wire identity — required for short code when beacon was never heard.
    public var anonymousId: String
    public var shortCode: String

    public init(
      id: String,
      fromOrigin: String,
      displayName: String,
      pairCode: String,
      createdAt: TimeInterval,
      anonymousId: String = "",
      shortCode: String = ""
    ) {
      self.id = id
      self.fromOrigin = fromOrigin
      self.displayName = displayName
      self.pairCode = pairCode
      self.createdAt = createdAt
      self.anonymousId = anonymousId
      self.shortCode = shortCode
    }
  }

  public struct OutgoingSession: Equatable, Sendable {
    public var offerId: String
    public var peerOrigin: String
    public var pairCode: String
  }

  public static let offerTtlSeconds: TimeInterval = 120

  private let lock = NSLock()
  private var outgoing: [String: (peerOrigin: String, pairCode: String, createdAt: TimeInterval)] = [:]
  private var incoming: [String: Offer] = [:]
  private var bonds: [String: Bond] = [:]

  public var onIncomingChanged: (() -> Void)?
  /// Fired when a bond is saved; `autoConnect` says whether silent reconnect is allowed.
  public var onBonded: ((String, Bool) -> Void)?

  public init() {}

  public static func makePairCode() -> String {
    String(format: "%06d", Int.random(in: 0...999_999))
  }

  public func beginOutgoing(peerOrigin: String) -> OutgoingSession {
    let offerId = "po_" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16)
    let code = Self.makePairCode()
    let now = Date().timeIntervalSince1970
    let peer = trimSlash(peerOrigin)
    lock.lock()
    pruneLocked(now: now)
    outgoing[String(offerId)] = (peer, code, now)
    lock.unlock()
    return OutgoingSession(offerId: String(offerId), peerOrigin: peer, pairCode: code)
  }

  public func listIncoming() -> [Offer] {
    let now = Date().timeIntervalSince1970
    lock.lock()
    defer { lock.unlock() }
    pruneLocked(now: now)
    return Array(incoming.values).sorted { $0.createdAt > $1.createdAt }
  }

  public func ingestIncoming(
    offerId: String,
    fromOrigin: String,
    displayName: String,
    pairCode: String,
    anonymousId: String = "",
    shortCode: String = ""
  ) -> Bool {
    let now = Date().timeIntervalSince1970
    let from = trimSlash(fromOrigin)
    let name = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
    let code = pairCode.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !offerId.isEmpty, !from.isEmpty, code.count == 6 else { return false }
    let anon = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    let wire = shortCode.trimmingCharacters(in: .whitespacesAndNewlines)
    let keptWire = OapBeacon.isWireShortCode(wire) ? wire : ""
    lock.lock()
    pruneLocked(now: now)
    incoming[offerId] = Offer(
      id: offerId,
      fromOrigin: from,
      displayName: name.isEmpty ? PairBroker.shortLabel(from) : name,
      pairCode: code,
      createdAt: now,
      anonymousId: anon,
      shortCode: keptWire
    )
    lock.unlock()
    onIncomingChanged?()
    return true
  }

  public func takeIncoming(_ offerId: String) -> Offer? {
    lock.lock()
    defer { lock.unlock() }
    return incoming.removeValue(forKey: offerId)
  }

  public func rejectIncoming(_ offerId: String) {
    lock.lock()
    incoming.removeValue(forKey: offerId)
    lock.unlock()
    onIncomingChanged?()
  }

  /// Initiator: peer accepted. Stores bond (initiator defaults autoConnect=true).
  public func finishOutgoingAccept(
    offerId: String,
    fromOrigin: String,
    peerToken: String,
    autoConnect: Bool = true,
    affinity: String = PairBroker.affinityNone,
    anonymousId: String = ""
  ) -> Bool {
    let from = trimSlash(fromOrigin)
    let token = peerToken.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !token.isEmpty else { return false }
    let now = Date().timeIntervalSince1970
    let anon = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    lock.lock()
    pruneLocked(now: now)
    guard let out = outgoing.removeValue(forKey: offerId) else {
      lock.unlock()
      return false
    }
    let aff = Self.normalizeAffinity(affinity)
    let auto = autoConnect || aff == Self.affinityFrequent
    let bond = Bond(token: token, autoConnect: auto, affinity: aff, anonymousId: anon)
    bonds[from] = bond
    if out.peerOrigin != from {
      bonds[out.peerOrigin] = bond
    }
    lock.unlock()
    onBonded?(from, bond.autoConnect)
    if out.peerOrigin != from { onBonded?(out.peerOrigin, bond.autoConnect) }
    return true
  }

  public func token(for peerOrigin: String) -> String? {
    bond(for: peerOrigin)?.token
  }

  public func bond(for peerOrigin: String) -> Bond? {
    let key = trimSlash(peerOrigin)
    lock.lock()
    defer { lock.unlock() }
    guard let b = bonds[key], !b.token.isEmpty else { return nil }
    return b
  }

  /** Silent align flag only — does not clear or imply affinity. */
  public func autoConnect(for peerOrigin: String) -> Bool {
    bond(for: peerOrigin)?.autoConnect == true
  }

  public func affinity(for peerOrigin: String) -> String {
    Self.normalizeAffinity(bond(for: peerOrigin)?.affinity)
  }

  public func setBond(
    for peerOrigin: String,
    token: String,
    autoConnect: Bool,
    affinity: String = PairBroker.affinityNone,
    anonymousId: String = ""
  ) {
    let key = trimSlash(peerOrigin)
    let t = token.trimmingCharacters(in: .whitespacesAndNewlines)
    lock.lock()
    var firedAuto = autoConnect
    if t.isEmpty {
      bonds.removeValue(forKey: key)
    } else {
      let aff = Self.normalizeAffinity(affinity)
      let auto = autoConnect || aff == Self.affinityFrequent
      let prevAnon = bonds[key]?.anonymousId ?? ""
      let anon = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
      let keptAnon = anon.isEmpty ? prevAnon : anon
      let bond = Bond(token: t, autoConnect: auto, affinity: aff, anonymousId: keptAnon)
      bonds[key] = bond
      firedAuto = bond.autoConnect
    }
    lock.unlock()
    if !t.isEmpty {
      onBonded?(key, firedAuto)
    }
  }

  /// Move or drop a bond without firing [onBonded] (peer-list prune / port churn).
  @discardableResult
  public func moveBond(from: String, to: String?) -> Bool {
    let src = trimSlash(from)
    lock.lock()
    defer { lock.unlock() }
    guard let b = bonds.removeValue(forKey: src) else { return false }
    if let dest = to.map(trimSlash), !dest.isEmpty {
      if bonds[dest] == nil {
        bonds[dest] = b
      }
    }
    return true
  }

  @discardableResult
  public func setBondAnonymousId(for peerOrigin: String, _ anonymousId: String) -> Bool {
    let key = trimSlash(peerOrigin)
    let anon = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    lock.lock()
    defer { lock.unlock() }
    guard let prev = bonds[key], !anon.isEmpty, prev.anonymousId != anon else { return false }
    bonds[key] = Bond(
      token: prev.token,
      autoConnect: prev.autoConnect,
      affinity: prev.affinity,
      anonymousId: anon
    )
    return true
  }

  public func setAutoConnect(for peerOrigin: String, _ enabled: Bool) {
    let key = trimSlash(peerOrigin)
    lock.lock()
    guard let prev = bonds[key] else {
      lock.unlock()
      return
    }
    // Keep affinity so 「常用设备」returns when auto-connect is turned back on.
    bonds[key] = Bond(
      token: prev.token,
      autoConnect: enabled,
      affinity: prev.affinity,
      anonymousId: prev.anonymousId
    )
    lock.unlock()
  }

  public func setAffinity(for peerOrigin: String, _ affinity: String) {
    let key = trimSlash(peerOrigin)
    lock.lock()
    guard let prev = bonds[key] else {
      lock.unlock()
      return
    }
    let aff = Self.normalizeAffinity(affinity)
    let auto = aff == Self.affinityFrequent ? true : prev.autoConnect
    bonds[key] = Bond(
      token: prev.token,
      autoConnect: auto,
      affinity: aff,
      anonymousId: prev.anonymousId
    )
    lock.unlock()
  }

  public func forget(_ peerOrigin: String) {
    let key = trimSlash(peerOrigin)
    lock.lock()
    bonds.removeValue(forKey: key)
    lock.unlock()
  }

  public func allBonds() -> [String: Bond] {
    lock.lock()
    defer { lock.unlock() }
    return bonds
  }

  public func loadBonds(_ map: [String: Bond]) {
    lock.lock()
    bonds = map.reduce(into: [:]) { acc, kv in
      let k = trimSlash(kv.key)
      let t = kv.value.token.trimmingCharacters(in: .whitespacesAndNewlines)
      if !k.isEmpty, !t.isEmpty {
        acc[k] = Bond(
          token: t,
          autoConnect: kv.value.autoConnect,
          affinity: kv.value.affinity,
          anonymousId: kv.value.anonymousId
        )
      }
    }
    lock.unlock()
  }

  /// Migrate legacy token-only map (autoConnect defaults true).
  public func loadPeerTokens(_ map: [String: String]) {
    loadBonds(map.mapValues { Bond(token: $0, autoConnect: true) })
  }

  public func isPaired(_ peerOrigin: String) -> Bool {
    token(for: peerOrigin) != nil
  }

  public static func shortLabel(_ origin: String) -> String {
    guard let u = URL(string: origin), let host = u.host else { return origin }
    if let port = u.port { return "\(host):\(port)" }
    return host
  }

  private func pruneLocked(now: TimeInterval) {
    outgoing = outgoing.filter { now - $0.value.createdAt <= Self.offerTtlSeconds }
    incoming = incoming.filter { now - $0.value.createdAt <= Self.offerTtlSeconds }
  }

  private func trimSlash(_ s: String) -> String {
    var o = s.trimmingCharacters(in: .whitespacesAndNewlines)
    while o.hasSuffix("/") { o.removeLast() }
    return o
  }
}
