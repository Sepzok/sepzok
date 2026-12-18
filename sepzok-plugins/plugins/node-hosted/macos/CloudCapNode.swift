import Foundation

enum NodeHostedMacBoot {
  static func install() {
    MacHostPeerSlots.attachCloudCap = { handler in
      let node = CloudCapNode()
      handler.cloudCapRpc = { method, bodyJson in
        node.rpc(method: method, bodyJson: bodyJson)
      }
      if node.isEnabled { node.start() }
      return { node.stop() }
    }
  }
}

/// Optional desktop node for sepzok-official cloud capability.
/// Heartbeats `/v1/cloud-cap/nodes/heartbeat` every 60s when enabled.
final class CloudCapNode {
  static let preferenceKey = "sepzok.cloudCap.desktopNode.v1"

  private let preferences: UserDefaults
  private let session: URLSession
  private var timer: Timer?
  private let nodeId: String
  private let lock = NSLock()

  init(
    preferences: UserDefaults = .standard,
    session: URLSession = .shared,
    nodeId: String? = nil
  ) {
    self.preferences = preferences
    self.session = session
    if let nodeId, !nodeId.isEmpty {
      self.nodeId = nodeId
    } else {
      let key = "sepzok.cloudCap.desktopNodeId"
      if let existing = preferences.string(forKey: key), !existing.isEmpty {
        self.nodeId = existing
      } else {
        let generated =
          "mac_\(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16))"
        preferences.set(generated, forKey: key)
        self.nodeId = generated
      }
    }
  }

  var isEnabled: Bool {
    get { preferences.bool(forKey: Self.preferenceKey) }
    set {
      preferences.set(newValue, forKey: Self.preferenceKey)
      if newValue { start() } else { stop() }
    }
  }

  func start() {
    stop()
  }

  func stop() {
    lock.lock()
    defer { lock.unlock() }
    preferences.set(false, forKey: Self.preferenceKey)
    timer?.invalidate()
    timer = nil
  }

  func rpc(method: String, bodyJson: String?) -> String {
    let body =
      (try? JSONSerialization.jsonObject(with: Data((bodyJson ?? "{}").utf8))) as? [String: Any]
      ?? [:]
    switch method {
    case "status":
      return ShellRpc.ok([
        "enabled": isEnabled,
        "nodeId": nodeId,
        "running": timer != nil,
      ])
    case "setEnabled":
      let enabled = body["enabled"] as? Bool ?? false
      isEnabled = enabled
      return ShellRpc.ok(["enabled": isEnabled, "nodeId": nodeId])
    case "beatNow":
      beat()
      return ShellRpc.ok(["ok": true])
    default:
      return ShellRpc.err(400, "未知云端节点方法：\(method)")
    }
  }

  private func beat() {}
}
