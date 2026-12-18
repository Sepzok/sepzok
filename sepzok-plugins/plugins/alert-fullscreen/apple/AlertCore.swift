import Foundation
import UserNotifications
import UIKit

/// Full-screen alerts. Compiled only when the shipping channel lists alert-fullscreen.
final class AlertCore: NSObject, UNUserNotificationCenterDelegate {
    var onForegroundDeliver: (([String: Any]) -> Void)?
    var onPermissionResult: (([String: Any]) -> Void)?
    weak var remind: RemindCore?

    static func install() {
        ShellPeerSlots.bind.append { _, root in
            let core = AlertCore()
            core.remind = IosRemindCore.core
            core.onForegroundDeliver = { [weak root] record in
                root?.pushAlertEvent(record)
            }
            core.onPermissionResult = { [weak root] result in
                root?.pushAlertPermission(result)
            }
            ShellPeerSlots.alertRpc = { method, body in
                core.rpc(method: method, bodyJson: body)
            }
        }
    }

    private let lock = NSLock()
    private let storeURL: URL
    private var records: [String: [String: Any]] = [:]

    override init() {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = support.appendingPathComponent("pocket", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        storeURL = dir.appendingPathComponent("alerts_v1.json")
        super.init()
        loadStore()
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        rescheduleAllFromStore()
    }

    func rpc(method: String, bodyJson: String?) -> String {
        do {
            let body = ShellRpc.parseBody(bodyJson)
            switch method {
            case "schedule":
                return ShellRpc.ok(try schedule(body))
            case "cancel":
                let cancelled = cancel(appId: body["appId"] as? String ?? "", id: body["id"] as? String ?? "")
                return ShellRpc.ok(["cancelled": cancelled])
            case "cancelAll":
                let n = try cancelAll(appId: body["appId"] as? String ?? "")
                return ShellRpc.ok(["count": n])
            case "clearStore":
                return ShellRpc.ok(["count": clearStore()])
            case "list":
                return ShellRpc.ok(["alerts": try list(appId: body["appId"] as? String ?? "")])
            case "available":
                return ShellRpc.ok(buildCapabilitiesSync())
            case "requestPermission":
                // Async — caller returns pending:true and event arrives later.
                requestPermissionAsync()
                return ShellRpc.ok(["pending": true])
            default:
                return ShellRpc.err(400, "未知全屏提醒方法：\(method)")
            }
        } catch let e as AlertError {
            return ShellRpc.err(e.status, e.message)
        } catch {
            return ShellRpc.err(500, error.localizedDescription)
        }
    }

    func requestPermissionAsync() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { [weak self] _, _ in
            guard let self else { return }
            let result = self.buildPermissionResultSync()
            DispatchQueue.main.async {
                self.onPermissionResult?(result)
            }
        }
    }

    func buildPermissionResultSync() -> [String: Any] {
        let sem = DispatchSemaphore(value: 0)
        var out: [String: Any] = [:]
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let notifications: String
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                notifications = "granted"
            case .denied:
                notifications = "denied"
            case .notDetermined:
                notifications = "default"
            @unknown default:
                notifications = "denied"
            }
            let cap = self.capabilities(from: settings)
            out = [
                "notifications": notifications,
                "canScheduleExact": cap["canScheduleExact"] as Any,
                "canUseFullScreenIntent": false,
            ]
            if let needs = cap["needsSettings"] as? [String], !needs.isEmpty {
                out["needsSettings"] = needs
            }
            sem.signal()
        }
        _ = sem.wait(timeout: .now() + 3)
        return out
    }

    private func buildCapabilitiesSync() -> [String: Any] {
        let sem = DispatchSemaphore(value: 0)
        var out: [String: Any] = [:]
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            out = self.capabilities(from: settings)
            sem.signal()
        }
        _ = sem.wait(timeout: .now() + 3)
        if out.isEmpty {
            out = [
                "present": true,
                "scheduleNative": true,
                "canScheduleExact": true,
                "notificationsEnabled": false,
                "canUseFullScreenIntent": false,
                "backgroundReliable": false,
                "needsSettings": ["notifications"],
            ]
        }
        return out
    }

    private func capabilities(from settings: UNNotificationSettings) -> [String: Any] {
        let notifEnabled: Bool
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            notifEnabled = true
        default:
            notifEnabled = false
        }
        var needsSettings: [String] = []
        if !notifEnabled { needsSettings.append("notifications") }
        // iOS has no full-screen intent equivalent.
        let backgroundReliable = notifEnabled
        return [
            "present": true,
            "scheduleNative": true,
            "canScheduleExact": true,
            "notificationsEnabled": notifEnabled,
            "canUseFullScreenIntent": false,
            "backgroundReliable": backgroundReliable,
            "needsSettings": needsSettings,
        ]
    }

    private func schedule(_ body: [String: Any]) throws -> [String: Any] {
        let id = (body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let title = (body["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let fireAt: Int64
        if let n = body["fireAt"] as? NSNumber {
            fireAt = n.int64Value
        } else if let i = body["fireAt"] as? Int64 {
            fireAt = i
        } else if let i = body["fireAt"] as? Int {
            fireAt = Int64(i)
        } else {
            fireAt = -1
        }
        if id.isEmpty || appId.isEmpty || title.isEmpty {
            throw AlertError(400, "schedule 需要 id / appId / title")
        }
        if fireAt <= 0 { throw AlertError(400, "schedule 需要 fireAt") }

        let cap = buildCapabilitiesSync()
        if cap["notificationsEnabled"] as? Bool != true {
            throw AlertError(403, "系统未允许通知。请在系统设置中允许随造发送通知后重试。")
        }

        let record: [String: Any] = [
            "id": id,
            "appId": appId,
            "fireAt": fireAt,
            "title": title,
            "body": body["body"] as? String ?? "",
            "tag": body["tag"] as? String ?? "pocket-alert-\(id)",
            "vibrate": body["vibrate"] as? Bool ?? true,
            "sound": body["sound"] as? Bool ?? true,
        ]

        lock.lock()
        records[id] = record
        persistLocked()
        lock.unlock()
        armNotification(record)

        return [
            "id": id,
            "fireAt": fireAt,
            "title": title,
            "body": record["body"] as Any,
            "tag": record["tag"] as Any,
            "alert": record,
        ]
    }

    private func cancel(appId: String, id: String) -> Bool {
        let trimmed = id.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return false }
        lock.lock()
        defer { lock.unlock() }
        guard let record = records[trimmed] else { return false }
        if !appId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
           (record["appId"] as? String) != appId
        {
            return false
        }
        records.removeValue(forKey: trimmed)
        persistLocked()
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [trimmed])
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [trimmed])
        return true
    }

    private func cancelAll(appId: String) throws -> Int {
        let trimmed = appId.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { throw AlertError(400, "缺少 appId") }
        lock.lock()
        defer { lock.unlock() }
        let toRemove = records.filter { ($0.value["appId"] as? String) == trimmed }.map(\.key)
        for id in toRemove {
            records.removeValue(forKey: id)
        }
        persistLocked()
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: toRemove)
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: toRemove)
        return toRemove.count
    }

    private func clearStore() -> Int {
        lock.lock()
        defer { lock.unlock() }
        let ids = Array(records.keys)
        records.removeAll()
        persistLocked()
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ids)
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ids)
        return ids.count
    }

    private func list(appId: String) throws -> [[String: Any]] {
        let trimmed = appId.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { throw AlertError(400, "缺少 appId") }
        lock.lock()
        defer { lock.unlock() }
        return records.values.compactMap { record -> [String: Any]? in
            guard (record["appId"] as? String) == trimmed else { return nil }
            return [
                "id": record["id"] as Any,
                "fireAt": record["fireAt"] as Any,
                "title": record["title"] as Any,
                "body": record["body"] as Any,
                "tag": record["tag"] as Any,
            ]
        }
    }

    private func armNotification(_ record: [String: Any]) {
        guard let id = record["id"] as? String, !id.isEmpty else { return }
        let fireAt = (record["fireAt"] as? NSNumber)?.doubleValue
            ?? Double(record["fireAt"] as? Int64 ?? 0)
        let fireDate = Date(timeIntervalSince1970: fireAt / 1000.0)
        let interval = max(1.0, fireDate.timeIntervalSinceNow)

        let content = UNMutableNotificationContent()
        content.title = record["title"] as? String ?? ""
        let body = record["body"] as? String ?? ""
        content.body = body.isEmpty ? content.title : body
        content.userInfo = [
            "id": record["id"] as Any,
            "appId": record["appId"] as Any,
            "fireAt": record["fireAt"] as Any,
            "title": record["title"] as Any,
            "body": record["body"] as Any,
            "tag": record["tag"] as Any,
            "vibrate": record["vibrate"] as Any,
            "sound": record["sound"] as Any,
        ]
        if record["sound"] as? Bool ?? true {
            content.sound = .default
        }
        content.interruptionLevel = .timeSensitive

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
        let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
    }

    private func rescheduleAllFromStore() {
        lock.lock()
        let all = Array(records.values)
        lock.unlock()
        let now = Date().timeIntervalSince1970 * 1000
        for record in all {
            let fireAt = (record["fireAt"] as? NSNumber)?.doubleValue
                ?? Double(record["fireAt"] as? Int64 ?? 0)
            if fireAt > now {
                armNotification(record)
            }
        }
    }

    private func loadStore() {
        guard let data = try? Data(contentsOf: storeURL),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return }
        var loaded: [String: [String: Any]] = [:]
        for (key, value) in obj {
            if let record = value as? [String: Any] {
                loaded[key] = record
            }
        }
        records = loaded
    }

    private func persistLocked() {
        let data = try? JSONSerialization.data(withJSONObject: records, options: [.prettyPrinted])
        if let data {
            try? data.write(to: storeURL, options: .atomic)
        }
    }

    private func consumeRecord(id: String) -> [String: Any]? {
        lock.lock()
        defer { lock.unlock() }
        let record = records.removeValue(forKey: id)
        if record != nil { persistLocked() }
        return record
    }

    // MARK: - UNUserNotificationCenterDelegate

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        if isRemind(notification) {
            _ = remind?.consumeIfRemind(identifier: notification.request.identifier)
            completionHandler([.banner, .sound, .list])
            return
        }
        let info = notification.request.content.userInfo
        let id = info["id"] as? String ?? notification.request.identifier
        let record = consumeRecord(id: id) ?? userInfoToRecord(info, id: id)
        if let deliver = onForegroundDeliver {
            deliver(record)
            completionHandler([])
        } else {
            completionHandler([.banner, .sound, .list])
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        if isRemind(response.notification) {
            _ = remind?.consumeIfRemind(identifier: response.notification.request.identifier)
            completionHandler()
            return
        }
        let info = response.notification.request.content.userInfo
        let id = info["id"] as? String ?? response.notification.request.identifier
        let record = consumeRecord(id: id) ?? userInfoToRecord(info, id: id)
        onForegroundDeliver?(record)
        completionHandler()
    }

    private func isRemind(_ notification: UNNotification) -> Bool {
        let kind = notification.request.content.userInfo["kind"] as? String
        return kind == RemindCore.kind || RemindCore.isRemindIdentifier(notification.request.identifier)
    }

    private func userInfoToRecord(_ info: [AnyHashable: Any], id: String) -> [String: Any] {
        [
            "id": info["id"] as? String ?? id,
            "appId": info["appId"] as? String ?? "",
            "fireAt": info["fireAt"] as? NSNumber ?? 0,
            "title": info["title"] as? String ?? "",
            "body": info["body"] as? String ?? "",
            "tag": info["tag"] as? String ?? "pocket-alert-\(id)",
            "vibrate": info["vibrate"] as? Bool ?? true,
            "sound": info["sound"] as? Bool ?? true,
        ]
    }

    private struct AlertError: Error {
        let status: Int
        let message: String
        init(_ status: Int, _ message: String) {
            self.status = status
            self.message = message
        }
    }
}
