import Foundation

/// Mine-circle claim: initiator asks peer to allow marking them as「我的」.
public final class MineClaimBroker: @unchecked Sendable {
  public struct Claim: Equatable, Sendable {
    public var id: String
    public var fromOrigin: String
    public var fromDisplayName: String
    public var fromDeviceId: String
    public var fromAnonymousId: String
    public var nameForTarget: String
    public var createdAt: TimeInterval
  }

  public struct OutgoingSession: Equatable, Sendable {
    public var claimId: String
    public var peerOrigin: String
    public var targetDeviceId: String
    public var targetName: String
  }

  public struct ResolvedOutgoing: Equatable, Sendable {
    public var claimId: String
    public var accepted: Bool
    public var peerOrigin: String
    public var targetDeviceId: String
    public var targetName: String
    public var peerDeviceId: String
    public var peerName: String
    public var peerAnonymousId: String
  }

  public var onIncomingChanged: (() -> Void)?

  private let lock = NSLock()
  private var outgoing: [String: OutgoingSession] = [:]
  private var incoming: [String: Claim] = [:]
  private var resolved: [String: ResolvedOutgoing] = [:]
  private let ttl: TimeInterval = 15 * 60

  public init() {}

  public func beginOutgoing(
    peerOrigin: String,
    targetDeviceId: String,
    targetName: String
  ) -> OutgoingSession {
    lock.lock()
    defer { lock.unlock() }
    pruneLocked()
    let id = "mc_" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16)
    let session = OutgoingSession(
      claimId: String(id),
      peerOrigin: trimSlash(peerOrigin),
      targetDeviceId: targetDeviceId.trimmingCharacters(in: .whitespacesAndNewlines),
      targetName: targetName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        ? "设备" : targetName.trimmingCharacters(in: .whitespacesAndNewlines)
    )
    outgoing[session.claimId] = session
    return session
  }

  public func listIncoming() -> [Claim] {
    lock.lock()
    defer { lock.unlock() }
    pruneLocked()
    return incoming.values.sorted { $0.createdAt > $1.createdAt }
  }

  public func listResolvedOutgoing() -> [ResolvedOutgoing] {
    lock.lock()
    defer { lock.unlock() }
    return Array(resolved.values)
  }

  @discardableResult
  public func takeResolvedOutgoing(_ claimId: String) -> ResolvedOutgoing? {
    lock.lock()
    defer { lock.unlock() }
    return resolved.removeValue(forKey: claimId.trimmingCharacters(in: .whitespacesAndNewlines))
  }

  @discardableResult
  public func ingestIncoming(
    claimId: String,
    fromOrigin: String,
    fromDisplayName: String,
    fromDeviceId: String,
    fromAnonymousId: String,
    nameForTarget: String
  ) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    pruneLocked()
    let id = claimId.trimmingCharacters(in: .whitespacesAndNewlines)
    let from = trimSlash(fromOrigin)
    let deviceId = fromDeviceId.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !id.isEmpty, !from.isEmpty, !deviceId.isEmpty else { return false }
    let name = fromDisplayName.trimmingCharacters(in: .whitespacesAndNewlines)
    incoming[id] = Claim(
      id: id,
      fromOrigin: from,
      fromDisplayName: name.isEmpty ? shortLabel(from) : name,
      fromDeviceId: deviceId,
      fromAnonymousId: fromAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines),
      nameForTarget: nameForTarget.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        ? "设备" : nameForTarget.trimmingCharacters(in: .whitespacesAndNewlines),
      createdAt: Date().timeIntervalSince1970
    )
    DispatchQueue.main.async { [weak self] in self?.onIncomingChanged?() }
    return true
  }

  public func takeIncoming(_ claimId: String) -> Claim? {
    lock.lock()
    defer { lock.unlock() }
    return incoming.removeValue(forKey: claimId.trimmingCharacters(in: .whitespacesAndNewlines))
  }

  public func rejectIncoming(_ claimId: String) {
    lock.lock()
    defer { lock.unlock() }
    incoming.removeValue(forKey: claimId.trimmingCharacters(in: .whitespacesAndNewlines))
    DispatchQueue.main.async { [weak self] in self?.onIncomingChanged?() }
  }

  @discardableResult
  public func finishOutgoingAccept(
    claimId: String,
    fromOrigin: String,
    peerDeviceId: String,
    peerName: String,
    peerAnonymousId: String
  ) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    pruneLocked()
    let id = claimId.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let out = outgoing.removeValue(forKey: id) else { return false }
    let from = trimSlash(fromOrigin)
    resolved[id] = ResolvedOutgoing(
      claimId: out.claimId,
      accepted: true,
      peerOrigin: from.isEmpty ? out.peerOrigin : from,
      targetDeviceId: out.targetDeviceId,
      targetName: out.targetName,
      peerDeviceId: peerDeviceId.trimmingCharacters(in: .whitespacesAndNewlines),
      peerName: peerName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        ? "设备" : peerName.trimmingCharacters(in: .whitespacesAndNewlines),
      peerAnonymousId: peerAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    )
    DispatchQueue.main.async { [weak self] in self?.onIncomingChanged?() }
    return true
  }

  @discardableResult
  public func finishOutgoingReject(claimId: String) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    pruneLocked()
    let id = claimId.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let out = outgoing.removeValue(forKey: id) else { return false }
    resolved[id] = ResolvedOutgoing(
      claimId: out.claimId,
      accepted: false,
      peerOrigin: out.peerOrigin,
      targetDeviceId: out.targetDeviceId,
      targetName: out.targetName,
      peerDeviceId: "",
      peerName: "",
      peerAnonymousId: ""
    )
    DispatchQueue.main.async { [weak self] in self?.onIncomingChanged?() }
    return true
  }

  private func pruneLocked() {
    let cutoff = Date().timeIntervalSince1970 - ttl
    incoming = incoming.filter { $0.value.createdAt >= cutoff }
  }

  private func trimSlash(_ raw: String) -> String {
    var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    while s.hasSuffix("/") { s.removeLast() }
    return s
  }

  private func shortLabel(_ origin: String) -> String {
    let host = origin
      .replacingOccurrences(of: "http://", with: "")
      .replacingOccurrences(of: "https://", with: "")
    return String(host.prefix(24)).isEmpty ? "设备" : String(host.prefix(24))
  }
}
