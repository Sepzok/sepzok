import AppKit
import Foundation

/// System clipboard for sepzok.clipboard (macOS).
public final class ClipboardCore {
  private let lock = NSLock()
  private var cachedText = ""

  public init() {
    DispatchQueue.main.async { [weak self] in
      self?.refreshFromBoard()
    }
  }

  public func rpc(method: String, bodyJson: String?) -> String {
    let body = ShellRpc.parseBody(bodyJson)
    switch method {
    case "write":
      return ShellRpc.ok(write(body))
    case "read":
      refreshFromBoard()
      return ShellRpc.ok(read())
    case "available":
      return ShellRpc.ok(["write": true, "read": true])
    default:
      return ShellRpc.err(400, "未知剪贴板方法：\(method)")
    }
  }

  private func refreshFromBoard() {
    let text = NSPasteboard.general.string(forType: .string) ?? ""
    lock.lock()
    cachedText = text
    lock.unlock()
  }

  private func write(_ body: [String: Any]) -> [String: Any] {
    let text = body["text"] as? String ?? ""
    lock.lock()
    cachedText = text
    lock.unlock()
    DispatchQueue.main.async {
      let pb = NSPasteboard.general
      pb.clearContents()
      pb.setString(text, forType: .string)
    }
    return ["ok": true]
  }

  private func read() -> [String: Any] {
    lock.lock()
    let text = cachedText
    lock.unlock()
    return ["text": text]
  }
}
