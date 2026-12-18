import Foundation
import SepzokStoreReplica
#if canImport(Darwin)
import Darwin
#endif

/// Headless native OAP replica host for emulator↔Mac e2e (no AppKit UI).
/// Env:
/// - SEPZOK_DATA_DIR (required for isolation)
/// - SEPZOK_OWNER_TOKEN / SEPZOK_PEER_OWNER_TOKEN
/// - SEPZOK_CONTROL_PORT (loopback control HTTP; default 0 = ephemeral)
/// - SEPZOK_PREFER_LAN=0 to bind 127.0.0.1 only

@main
enum SepzokStoreHeadlessMain {
  static func main() throws {
    let env = ProcessInfo.processInfo.environment
    // Product (Vite / DSH): set SEPZOK_DATA_DIR to the shared Application Support
    // root and SEPZOK_PREFS_SUITE to a stable name so identity survives restart.
    // e2e without env still uses a temp dir + fresh suite (isolated from product).
    let dataDir =
      env["SEPZOK_DATA_DIR"].flatMap { $0.isEmpty ? nil : $0 }
      ?? FileManager.default.temporaryDirectory
      .appendingPathComponent("SepzokStoreHeadless-\(UUID().uuidString)").path
    let root = URL(fileURLWithPath: dataDir, isDirectory: true)
    try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)

    let suiteName =
      env["SEPZOK_PREFS_SUITE"].flatMap { $0.isEmpty ? nil : $0 }
      ?? "sepzok.store.headless.\(UUID().uuidString)"
    guard let prefs = UserDefaults(suiteName: suiteName) else {
      fputs("sepzok-store-headless: UserDefaults suite failed\n", stderr)
      exit(1)
    }
    if let owner = env["SEPZOK_OWNER_TOKEN"], !owner.isEmpty {
      prefs.set(owner, forKey: ReplicaHost.preferenceOwnerToken)
    }
    if let peer = env["SEPZOK_PEER_OWNER_TOKEN"], !peer.isEmpty {
      prefs.set(peer, forKey: ReplicaHost.preferencePeerToken)
    }

    let store = PackageStore(root: root)
    // Isolate Linked catalog from the developer's Application Support/sepzok-data.
    let workspaceRoot = root.appendingPathComponent("sepzok-data", isDirectory: true)
    try FileManager.default.createDirectory(at: workspaceRoot, withIntermediateDirectories: true)
    let host = ReplicaHost(store: store, workspaceRoot: workspaceRoot, preferences: prefs)
    host.hostSlotReady = { slot in
      if slot == "session.data" {
        return SessionDataHttp.probeHealth()
      }
      return false
    }
    host.onHostRpc = { slot, method, body in
      if slot == "session.data" {
        return SessionDataHttp.dispatch(method: method, body: body)
      }
      return [
        "ok": false,
        "status": 501,
        "body": ["error": "slot_unavailable", "slot": slot] as [String: Any],
      ]
    }
    // Headless has no AppKit dialog: share toggle already granted standing access.
    // Multi-space pick needs a UI — fail visible if more than one space.
    host.onSessionDataSpacePick = { spaces in
      if spaces.count == 1 { return spaces[0].0 }
      return nil
    }
    host.onHostSessionConsent = { slot, _sessionId in
      if slot == "session.data" {
        return MineHostCapabilityMesh.loadShare().allowSession
      }
      return false
    }
    let preferLan = env["SEPZOK_PREFER_LAN"] != "0"
    try host.start(preferLan: preferLan)

    let controlPortEnv = Int(env["SEPZOK_CONTROL_PORT"] ?? "0") ?? 0
    let control = try ReplicaControlServer(host: host, store: store, preferPort: controlPortEnv)

    let ready: [String: Any] = [
      "ok": true,
      "origin": host.origin,
      "owner_token": host.ownerToken,
      "anonymous_id": host.anonymousId,
      "short_code": OapBeacon.shortCode(anonymousId: host.anonymousId),
      "control": "http://127.0.0.1:\(control.port)",
      "data_dir": dataDir,
    ]
    let readyData = try JSONSerialization.data(withJSONObject: ready, options: [.sortedKeys])
    if let line = String(data: readyData, encoding: .utf8) {
      print("READY \(line)")
      fflush(stdout)
    }
    // Product web/Vite adopt this file when replica-owner.lock is already held.
    let metaURL = root.appendingPathComponent("replica-owner.json")
    try readyData.write(to: metaURL)

    let sigTerm = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
    sigTerm.setEventHandler {
      host.stop()
      exit(0)
    }
    signal(SIGTERM, SIG_IGN)
    sigTerm.resume()
    let sigInt = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
    sigInt.setEventHandler {
      host.stop()
      exit(0)
    }
    signal(SIGINT, SIG_IGN)
    sigInt.resume()
    RunLoop.main.run()
  }
}
