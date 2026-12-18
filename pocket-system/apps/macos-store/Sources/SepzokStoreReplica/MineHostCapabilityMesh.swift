import Foundation

/// Mine-circle host capability share prefs + sensor session registry (macOS).
public enum MineHostCapabilityMesh {
  public static let cameraMaxShortSide = 720
  public static let micMaxSampleRate = 16_000
  public static let sessionTtlMs: Int64 = 120_000

  private static let prefsKey = "sepzok.mineHostShare.v1"
  private static let mineOriginsKey = "sepzok.minePeerOrigins.v1"
  private static let lock = NSLock()
  private static var sessions: [String: Session] = [:]

  public struct Session: Sendable {
    public let id: String
    public let slot: String
    public let peerOrigin: String
    public let createdAt: Int64
    public var consented: Bool
    public var closed: Bool
    public var spaceId: String?
    public var spaceName: String?
    public var allowWrite: Bool
    public var callerId: String?
    public var callerName: String?
  }

  public static func bindSessionData(
    id: String,
    spaceId: String,
    spaceName: String,
    allowWrite: Bool,
    callerId: String,
    callerName: String
  ) {
    lock.lock()
    defer { lock.unlock() }
    guard var s = sessions[id] else { return }
    s.spaceId = spaceId
    s.spaceName = spaceName
    s.allowWrite = allowWrite
    s.callerId = callerId
    s.callerName = callerName
    sessions[id] = s
  }

  public static func loadShare() -> (allowCompute: Bool, allowSensors: Bool, allowSession: Bool) {
    let defaults = UserDefaults.standard
    let raw = defaults.string(forKey: prefsKey) ?? ""
    guard let data = raw.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else {
      return (true, false, false)
    }
    return (
      (obj["allowCompute"] as? Bool) ?? true,
      (obj["allowSensors"] as? Bool) ?? false,
      (obj["allowSession"] as? Bool) ?? false
    )
  }

  @discardableResult
  public static func saveShare(
    allowCompute: Bool?,
    allowSensors: Bool?,
    allowSession: Bool? = nil
  ) -> [String: Any] {
    let cur = loadShare()
    let next: [String: Any] = [
      "allowCompute": allowCompute ?? cur.allowCompute,
      "allowSensors": allowSensors ?? cur.allowSensors,
      "allowSession": allowSession ?? cur.allowSession,
    ]
    if let data = try? JSONSerialization.data(withJSONObject: next),
       let s = String(data: data, encoding: .utf8)
    {
      UserDefaults.standard.set(s, forKey: prefsKey)
    }
    return next
  }

  public static func setMinePeerOrigin(_ origin: String, mine: Bool) {
    let o = normalizeOrigin(origin)
    guard !o.isEmpty else { return }
    var set = Set(UserDefaults.standard.stringArray(forKey: mineOriginsKey) ?? [])
    if mine { set.insert(o) } else { set.remove(o) }
    UserDefaults.standard.set(Array(set), forKey: mineOriginsKey)
  }

  public static func isMinePeerOrigin(_ origin: String) -> Bool {
    let o = normalizeOrigin(origin)
    guard !o.isEmpty else { return false }
    let set = Set(UserDefaults.standard.stringArray(forKey: mineOriginsKey) ?? [])
    return set.contains(o)
  }

  /// Circle layer of the capability-kernel conformance vectors. Same codes on every runtime.
  public static func hostMeshCircleVerdict(role: String, inMineCircle: Bool) -> String {
    if role == "none" { return "unauthorized" }
    if role != "peer" || !inMineCircle { return "forbidden" }
    return "allow"
  }

  public static func listAdverts(slotReady: (String) -> Bool) -> [[String: Any]] {
    let share = loadShare()
    var out: [[String: Any]] = []
    for row in CapabilityRegistry.rows {
      let shareOn = shareOn(row.shareClass, share)
      var item: [String: Any] = [
        "slot": row.id,
        "ready": shareOn && slotReady(row.id),
        "busy": false,
      ]
      if !shareOn { item["detail"] = "share_disabled" }
      out.append(item)
    }
    return out
  }

  private static func shareOn(
    _ shareClass: String,
    _ share: (allowCompute: Bool, allowSensors: Bool, allowSession: Bool)
  ) -> Bool {
    switch shareClass {
    case "compute": return share.allowCompute
    case "sensor": return share.allowSensors
    case "session": return share.allowSession
    default: return false
    }
  }

  public static func slotVerdict(
    slot: String,
    method: String,
    share: (allowCompute: Bool, allowSensors: Bool, allowSession: Bool),
    session: Session?,
    callerPeerOrigin: String,
    role: String = "peer",
    inMineCircle: Bool = true,
    moduleInstalled: Bool = false,
    appDeclared: Bool = false
  ) -> String {
    CapabilityVerdict.verdict(
      row: CapabilityRegistry.row(id: slot),
      role: role,
      inMineCircle: inMineCircle,
      method: method,
      allowCompute: share.allowCompute,
      allowSensors: share.allowSensors,
      allowSession: share.allowSession,
      hasSession: session != nil,
      sessionSlot: session?.slot ?? "",
      sessionConsented: session?.consented == true,
      sessionClosed: session?.closed == true,
      sessionPeerOrigin: session?.peerOrigin ?? "",
      callerPeerOrigin: callerPeerOrigin,
      moduleInstalled: moduleInstalled,
      appDeclared: appDeclared
    )
  }

  public static func rewriteHostCapabilitySlot(_ slot: String) -> String {
    SlotAlias.rewriteHostCapabilitySlot(slot)
  }

  public static func isProductSensorSlot(_ slot: String) -> Bool {
    CapabilityRegistry.row(id: slot)?.shareClass == "sensor"
  }

  public static func isProductSessionSlot(_ slot: String) -> Bool {
    CapabilityRegistry.row(id: slot)?.shareClass == "session"
  }

  public static func mayOpenSessionDataSession(
    slot: String,
    allowSession: Bool,
    slotReady: Bool
  ) -> Bool {
    guard allowSession else { return false }
    guard isProductSessionSlot(slot) else { return false }
    return slotReady
  }

  public static func mayOpenSensorSession(
    slot: String,
    allowSensors: Bool,
    slotReady: Bool
  ) -> Bool {
    guard allowSensors else { return false }
    guard isProductSensorSlot(slot) else { return false }
    return slotReady
  }

  public static func normalizeOrigin(_ origin: String) -> String {
    CapabilityVerdict.normalizeOrigin(origin)
  }

  public static func openSession(
    slot: String,
    peerOrigin: String
  ) -> Session {
    prune()
    let id = "hs_" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16)
    let s = Session(
      id: String(id),
      slot: slot,
      peerOrigin: normalizeOrigin(peerOrigin),
      createdAt: Int64(Date().timeIntervalSince1970 * 1000),
      consented: false,
      closed: false,
      spaceId: nil,
      spaceName: nil,
      allowWrite: false,
      callerId: nil,
      callerName: nil
    )
    lock.lock()
    sessions[s.id] = s
    lock.unlock()
    return s
  }

  public static func getSession(_ id: String) -> Session? {
    prune()
    lock.lock()
    defer { lock.unlock() }
    return sessions[id]
  }

  public static func markConsented(_ id: String) {
    lock.lock()
    defer { lock.unlock() }
    guard var s = sessions[id] else { return }
    s.consented = true
    sessions[id] = s
  }

  public static func noteCallerName(_ id: String, name: String) {
    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty { return }
    lock.lock()
    defer { lock.unlock() }
    guard var s = sessions[id] else { return }
    s.callerName = trimmed
    sessions[id] = s
  }

  public static func closeSession(_ id: String) {
    lock.lock()
    defer { lock.unlock() }
    guard var s = sessions[id] else { return }
    s.closed = true
    sessions.removeValue(forKey: id)
  }

  private static func prune() {
    let now = Int64(Date().timeIntervalSince1970 * 1000)
    lock.lock()
    defer { lock.unlock() }
    for (id, s) in sessions {
      if s.closed || now - s.createdAt > sessionTtlMs {
        sessions.removeValue(forKey: id)
      }
    }
  }
}
