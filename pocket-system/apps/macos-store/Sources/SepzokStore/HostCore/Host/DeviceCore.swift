import AppKit
import Foundation

/// Screen-on + haptics for sepzok.device (macOS: wake no-op, vibrate no-op).
public final class DeviceCore {
  private let lock = NSLock()
  private var keepAwakeCount = 0
  private var activity: NSObjectProtocol?

  public func rpc(method: String, bodyJson: String?) -> String {
    let body = ShellRpc.parseBody(bodyJson)
    switch method {
    case "keepAwake":
      return ShellRpc.ok(keepAwake())
    case "releaseAwake":
      return ShellRpc.ok(releaseAwake())
    case "releaseAll":
      releaseAll()
      return ShellRpc.ok(["ok": true])
    case "vibrate":
      _ = body
      return ShellRpc.ok(["ok": true])
    case "available":
      return ShellRpc.ok(["vibrate": false, "wakeLock": true])
    default:
      return ShellRpc.err(400, "未知设备方法：\(method)")
    }
  }

  private func keepAwake() -> [String: Any] {
    lock.lock()
    keepAwakeCount += 1
    applyKeepAwake()
    lock.unlock()
    return ["ok": true]
  }

  private func releaseAwake() -> [String: Any] {
    lock.lock()
    if keepAwakeCount > 0 { keepAwakeCount -= 1 }
    applyKeepAwake()
    let idle = keepAwakeCount == 0
    lock.unlock()
    return ["ok": true, "idle": idle]
  }

  func releaseAll() {
    lock.lock()
    keepAwakeCount = 0
    applyKeepAwake()
    lock.unlock()
  }

  private func applyKeepAwake() {
    let hold = keepAwakeCount > 0
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      if hold {
        if self.activity == nil {
          self.activity = ProcessInfo.processInfo.beginActivity(
            options: [.userInitiatedAllowingIdleSystemSleep],
            reason: "Sepzok keep awake"
          )
        }
      } else if let activity = self.activity {
        ProcessInfo.processInfo.endActivity(activity)
        self.activity = nil
      }
    }
  }
}
