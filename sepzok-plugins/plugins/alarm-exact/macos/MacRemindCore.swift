import Foundation
import UserNotifications

/// Tray reminders for macOS. Compiled only when the shipping channel lists alarm-exact.
public final class RemindCore {
  public var onPermissionResult: (([String: Any]) -> Void)?

  public func requestPermissionAsync() {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) {
      [weak self] granted, _ in
      DispatchQueue.main.async {
        self?.onPermissionResult?([
          "granted": granted,
          "state": granted ? "granted" : "denied",
        ])
      }
    }
  }

  public func rpc(method: String, bodyJson: String?) -> String {
    let body = ShellRpc.parseBody(bodyJson)
    switch method {
    case "requestPermission":
      requestPermissionAsync()
      return ShellRpc.ok(["pending": true])
    case "present":
      return present(body, schedule: false)
    case "schedule":
      return present(body, schedule: true)
    case "cancel":
      let id = body["id"] as? String ?? ""
      if !id.isEmpty {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [id])
      }
      return ShellRpc.ok(["ok": true])
    case "cancelAll":
      UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
      UNUserNotificationCenter.current().removeAllDeliveredNotifications()
      return ShellRpc.ok(["ok": true])
    case "available":
      return ShellRpc.ok(["available": true])
    default:
      return ShellRpc.err(400, "未知提醒方法：\(method)")
    }
  }

  private func present(_ body: [String: Any], schedule: Bool) -> String {
    let id = (body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    let title = body["title"] as? String ?? "随造"
    let bodyText = body["body"] as? String ?? body["text"] as? String ?? ""
    let nid = id.isEmpty ? UUID().uuidString : id
    let content = UNMutableNotificationContent()
    content.title = title
    content.body = bodyText
    content.sound = .default
    let trigger: UNNotificationTrigger?
    if schedule {
      let atMs = (body["at"] as? NSNumber)?.doubleValue
        ?? (body["when"] as? NSNumber)?.doubleValue
        ?? 0
      let fire = Date(timeIntervalSince1970: atMs / 1000.0)
      let delay = max(1, fire.timeIntervalSinceNow)
      trigger = UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
    } else {
      trigger = nil
    }
    let req = UNNotificationRequest(identifier: nid, content: content, trigger: trigger)
    UNUserNotificationCenter.current().add(req, withCompletionHandler: nil)
    return ShellRpc.ok(["ok": true, "id": nid])
  }
}

enum MacRemindCore {
  static func install() {
    let core = RemindCore()
    MacHostPeerSlots.remindRpc = { method, body in
      core.rpc(method: method, bodyJson: body)
    }
  }
}
