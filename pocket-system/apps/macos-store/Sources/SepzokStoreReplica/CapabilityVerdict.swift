import Foundation

/// Callee gate. The row comes from the generated registry (or is nil).
/// This file must not name a product slot.
public enum CapabilityVerdict {
  /// Whitespace, then a trailing slash only. A leading slash stays, so it does not alias another origin.
  public static func normalizeOrigin(_ origin: String) -> String {
    var s = origin.trimmingCharacters(in: .whitespacesAndNewlines)
    while s.hasSuffix("/") { s.removeLast() }
    return s
  }

  public static func verdict(
    row: CapabilityRegistryRow?,
    role: String,
    inMineCircle: Bool,
    method: String,
    allowCompute: Bool,
    allowSensors: Bool,
    allowSession: Bool,
    hasSession: Bool,
    sessionSlot: String,
    sessionConsented: Bool,
    sessionClosed: Bool,
    sessionPeerOrigin: String,
    callerPeerOrigin: String,
    moduleInstalled: Bool,
    appDeclared: Bool
  ) -> String {
    if role == "none" { return "unauthorized" }
    if role != "peer" || !inMineCircle { return "forbidden" }
    guard let row else { return "unknown_slot" }
    let shareOk: Bool
    switch row.shareClass {
    case "compute": shareOk = allowCompute
    case "sensor": shareOk = allowSensors
    case "session": shareOk = allowSession
    case "module": shareOk = moduleInstalled
    case "app": shareOk = appDeclared
    default: shareOk = false
    }
    if !shareOk { return "share_disabled" }
    if method == "open" {
      return row.transport == "session" ? "allow" : "bad_session"
    }
    if row.consent == "none" || row.sessionFreeMethods.contains(method) { return "allow" }
    if !hasSession || sessionClosed || sessionSlot != row.id { return "bad_session" }
    if normalizeOrigin(sessionPeerOrigin) != normalizeOrigin(callerPeerOrigin) {
      return "peer_mismatch"
    }
    if !sessionConsented { return "consent_required" }
    return "allow"
  }
}
