import Foundation

/// Desktop keep-alive: token bookkeeping only (no iOS background task).
public final class TaskKeepAliveCore {
  private let lock = NSLock()
  private var tokens: Set<String> = []

  public func rpc(method: String, bodyJson: String?) -> String {
    let body = ShellRpc.parseBody(bodyJson)
    switch method {
    case "start":
      let token = UUID().uuidString
      lock.lock()
      tokens.insert(token)
      lock.unlock()
      _ = body
      return ShellRpc.ok(["token": token, "ok": true])
    case "update":
      return ShellRpc.ok(["ok": true])
    case "stop":
      let token = body["token"] as? String ?? ""
      lock.lock()
      tokens.remove(token)
      lock.unlock()
      return ShellRpc.ok(["ok": true])
    case "stopAll":
      lock.lock()
      let count = tokens.count
      tokens.removeAll()
      lock.unlock()
      return ShellRpc.ok(["ok": true, "count": count])
    case "available":
      lock.lock()
      let count = tokens.count
      lock.unlock()
      return ShellRpc.ok([
        "available": true,
        "count": count,
        "shortLived": false,
        "persistent": true,
      ])
    default:
      return ShellRpc.err(400, "未知任务保活方法：\(method)")
    }
  }
}
