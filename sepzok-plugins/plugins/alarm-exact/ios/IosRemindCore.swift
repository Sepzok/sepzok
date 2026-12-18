import Foundation
import UserNotifications
import UIKit

enum IosRemindCore {
    static var core: RemindCore?

    static func install() {
        let core = RemindCore()
        Self.core = core
        ShellPeerSlots.bind.append { _, root in
            core.onPermissionResult = { [weak root] result in
                root?.pushRemindPermission(result)
            }
            ShellPeerSlots.remindRpc = { method, body in
                core.rpc(method: method, bodyJson: body)
            }
        }
    }
}

/// Tray reminders. Compiled only when the shipping channel lists alarm-exact.
/// Shares UNUserNotificationCenter with AlertCore; identifiers are prefixed so alerts do not consume them.
final class RemindCore {
    var onPermissionResult: (([String: Any]) -> Void)?

    private let lock = NSLock()
    private let storeURL: URL
    private var records: [String: [String: Any]] = [:]

    static let idPrefix = "pocket-remind:"
    static let kind = "remind"

    init() {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = support.appendingPathComponent("pocket", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        storeURL = dir.appendingPathComponent("reminds_v1.json")
        loadStore()
        rescheduleAllFromStore()
    }

    func rpc(method: String, bodyJson: String?) -> String {
        do {
            let body = ShellRpc.parseBody(bodyJson)
            switch method {
            case "present":
                return ShellRpc.ok(try present(body))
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
                return ShellRpc.ok(["reminders": try list(appId: body["appId"] as? String ?? "")])
            case "available":
                return ShellRpc.ok(buildCapabilitiesSync())
            case "requestPermission":
                requestPermissionAsync()
                return ShellRpc.ok(["pending": true])
            default:
                return ShellRpc.err(400, "未知系统提醒方法：\(method)")
            }
        } catch let e as RemindError {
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
        let cap = buildCapabilitiesSync()
        let notifications = (cap["notificationsEnabled"] as? Bool == true) ? "granted" : "denied"
        var out: [String: Any] = [
            "notifications": notifications,
            "canScheduleExact": cap["canScheduleExact"] as Any,
        ]
        if let needs = cap["needsSettings"] as? [String], !needs.isEmpty {
            out["needsSettings"] = needs
        }
        return out
    }

    func consumeIfRemind(identifier: String) -> [String: Any]? {
        let id = Self.stripPrefix(identifier)
        lock.lock()
        defer { lock.unlock() }
        let record = records.removeValue(forKey: id)
        if record != nil { persistLocked() }
        return record
    }

    static func isRemindIdentifier(_ identifier: String) -> Bool {
        identifier.hasPrefix(idPrefix)
    }

    static func stripPrefix(_ identifier: String) -> String {
        if identifier.hasPrefix(idPrefix) {
            return String(identifier.dropFirst(idPrefix.count))
        }
        return identifier
    }

    private func notificationId(_ id: String) -> String {
        Self.idPrefix + id
    }

    private func buildCapabilitiesSync() -> [String: Any] {
        let sem = DispatchSemaphore(value: 0)
        var out: [String: Any] = [:]
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let notifEnabled: Bool
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                notifEnabled = true
            default:
                notifEnabled = false
            }
            var needs: [String] = []
            if !notifEnabled { needs.append("notifications") }
            out = [
                "present": true,
                "scheduleNative": true,
                "canScheduleExact": true,
                "notificationsEnabled": notifEnabled,
                "needsSettings": needs,
            ]
            sem.signal()
        }
        _ = sem.wait(timeout: .now() + 3)
        if out.isEmpty {
            out = [
                "present": true,
                "scheduleNative": true,
                "canScheduleExact": true,
                "notificationsEnabled": false,
                "needsSettings": ["notifications"],
            ]
        }
        return out
    }

    private func requireNotifications() throws {
        let cap = buildCapabilitiesSync()
        if cap["notificationsEnabled"] as? Bool != true {
            throw RemindError(403, "系统未允许通知。请在系统设置中允许随造发送通知后重试。")
        }
    }

    private func present(_ body: [String: Any]) throws -> [String: Any] {
        let title = (body["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if title.isEmpty { throw RemindError(400, "present 需要 title") }
        try requireNotifications()

        let id = (body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            .ifEmpty("remind-\(Int(Date().timeIntervalSince1970 * 1000))")
        let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let text = (body["body"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let tag = (body["tag"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            .ifEmpty("pocket-remind-\(id)")
        let mode = (body["mode"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            .ifEmpty("brief")
        if mode != "brief" && mode != "persist" {
            throw RemindError(400, "mode 只能是 brief 或 persist")
        }
        let persist = mode == "persist"
        let autoCloseMs: Int64
        if persist {
            autoCloseMs = 0
        } else {
            let raw = int64(body["autoCloseMs"], fallback: 6000)
            autoCloseMs = min(30_000, max(1_000, raw))
        }

        let content = UNMutableNotificationContent()
        content.title = title
        content.body = text.isEmpty ? title : text
        content.sound = (body["vibrate"] as? Bool ?? true) ? .default : nil
        content.interruptionLevel = .timeSensitive
        content.userInfo = [
            "kind": Self.kind,
            "id": id,
            "appId": appId,
            "title": title,
            "body": text,
            "tag": tag,
            "mode": mode,
        ]

        let trigger: UNNotificationTrigger?
        if persist {
            trigger = nil
        } else {
            trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.2, repeats: false)
        }
        let request = UNNotificationRequest(identifier: notificationId(id), content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)

        if !persist {
            let nid = notificationId(id)
            DispatchQueue.main.asyncAfter(deadline: .now() + Double(autoCloseMs) / 1000.0) {
                UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [nid])
            }
        }

        return [
            "id": id,
            "tag": tag,
            "presented": true,
            "mode": mode,
        ]
    }

    private func schedule(_ body: [String: Any]) throws -> [String: Any] {
        let id = (body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let title = (body["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let fireAt = int64(body["fireAt"], fallback: -1)
        if id.isEmpty || appId.isEmpty || title.isEmpty {
            throw RemindError(400, "schedule 需要 id / appId / title")
        }
        if fireAt <= 0 { throw RemindError(400, "schedule 需要 fireAt") }
        try requireNotifications()

        let mode = (body["mode"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            .ifEmpty("brief")
        if mode != "brief" && mode != "persist" {
            throw RemindError(400, "mode 只能是 brief 或 persist")
        }

        let record: [String: Any] = [
            "id": id,
            "appId": appId,
            "fireAt": fireAt,
            "title": title,
            "body": body["body"] as? String ?? "",
            "tag": body["tag"] as? String ?? "pocket-remind-\(id)",
            "vibrate": body["vibrate"] as? Bool ?? true,
            "mode": mode,
            "autoCloseMs": int64(body["autoCloseMs"], fallback: 6000),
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
            "mode": mode,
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
        let nid = notificationId(trimmed)
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [nid])
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [nid])
        return true
    }

    private func cancelAll(appId: String) throws -> Int {
        let trimmed = appId.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { throw RemindError(400, "缺少 appId") }
        lock.lock()
        defer { lock.unlock() }
        let toRemove = records.filter { ($0.value["appId"] as? String) == trimmed }.map(\.key)
        for id in toRemove {
            records.removeValue(forKey: id)
        }
        persistLocked()
        let nids = toRemove.map(notificationId)
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: nids)
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: nids)
        return toRemove.count
    }

    private func clearStore() -> Int {
        lock.lock()
        defer { lock.unlock() }
        let ids = Array(records.keys)
        let nids = ids.map(notificationId)
        records.removeAll()
        persistLocked()
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: nids)
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: nids)
        return ids.count
    }

    private func list(appId: String) throws -> [[String: Any]] {
        let trimmed = appId.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { throw RemindError(400, "缺少 appId") }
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
                "mode": record["mode"] as? String ?? "brief",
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
            "kind": Self.kind,
            "id": record["id"] as Any,
            "appId": record["appId"] as Any,
            "fireAt": record["fireAt"] as Any,
            "title": record["title"] as Any,
            "body": record["body"] as Any,
            "tag": record["tag"] as Any,
            "mode": record["mode"] as Any,
        ]
        if record["vibrate"] as? Bool ?? true {
            content.sound = .default
        }
        content.interruptionLevel = .timeSensitive

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
        let request = UNNotificationRequest(identifier: notificationId(id), content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
    }

    private func rescheduleAllFromStore() {
        lock.lock()
        let now = Date().timeIntervalSince1970 * 1000
        let expired = records.filter { _, record in
            let fireAt = (record["fireAt"] as? NSNumber)?.doubleValue
                ?? Double(record["fireAt"] as? Int64 ?? 0)
            return fireAt <= now
        }.map(\.key)
        for id in expired {
            records.removeValue(forKey: id)
        }
        if !expired.isEmpty { persistLocked() }
        let remaining = Array(records.values)
        lock.unlock()
        for record in remaining {
            armNotification(record)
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

    private func int64(_ value: Any?, fallback: Int64) -> Int64 {
        if let n = value as? NSNumber { return n.int64Value }
        if let i = value as? Int64 { return i }
        if let i = value as? Int { return Int64(i) }
        return fallback
    }

    private struct RemindError: Error {
        let status: Int
        let message: String
        init(_ status: Int, _ message: String) {
            self.status = status
            self.message = message
        }
    }
}

private extension String {
    func ifEmpty(_ fallback: String) -> String {
        isEmpty ? fallback : self
    }
}
