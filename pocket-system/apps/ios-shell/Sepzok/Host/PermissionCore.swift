import AVFoundation
import Foundation
import Photos
import UIKit
import UserNotifications

#if canImport(CoreMotion)
import CoreMotion
#endif

/// On-demand OS permission groups for pocket.hostPermissions.
final class PermissionCore: NSObject {
    var onResult: (([String: Any]) -> Void)?

    func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "list":
            return ShellRpc.ok(["groups": Self.listGroups()])
        case "status":
            if let group = body["group"] as? String, !group.isEmpty {
                return ShellRpc.ok(status(group: group))
            }
            return ShellRpc.ok(["groups": allStatuses()])
        case "request":
            let group = (body["group"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if group.isEmpty {
                return ShellRpc.err(400, "缺少 group")
            }
            request(group: group)
            return ShellRpc.ok(["pending": true])
        case "openSettings":
            DispatchQueue.main.async {
                guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            return ShellRpc.ok(["opened": true])
        default:
            return ShellRpc.err(400, "未知权限方法：\(method)")
        }
    }

    private static let groups = [
        "notifications", "camera", "microphone",
        "nearby_wifi", "media_images", "media_video", "activity",
    ]

    private static func listGroups() -> [[String: Any]] {
        groups.map { ["id": $0, "permissions": [$0]] }
    }

    private func allStatuses() -> [String: String] {
        var out: [String: String] = [:]
        for g in Self.groups {
            out[g] = (status(group: g)["status"] as? String) ?? "prompt"
        }
        return out
    }

    private func status(group: String) -> [String: Any] {
        let s: String
        switch group {
        case "notifications":
            s = notificationStatus()
        case "camera":
            s = avStatus(.video)
        case "microphone":
            s = avStatus(.audio)
        case "nearby_wifi":
            s = "granted"
        case "media_images", "media_video":
            s = photoStatus()
        case "activity":
            s = motionStatus()
        default:
            return ["group": group, "status": "unsupported", "permissions": []]
        }
        return ["group": group, "status": s, "permissions": [["permission": group, "granted": s == "granted"]]]
    }

    private func request(group: String) {
        switch group {
        case "notifications":
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { [weak self] _, _ in
                self?.emit(group: group)
            }
        case "camera":
            guard PlistPrivacy.camera else {
                emit(group: group, status: "unsupported")
                return
            }
            AVCaptureDevice.requestAccess(for: .video) { [weak self] _ in
                self?.emit(group: group)
            }
        case "microphone":
            guard PlistPrivacy.microphone else {
                emit(group: group, status: "unsupported")
                return
            }
            AVCaptureDevice.requestAccess(for: .audio) { [weak self] _ in
                self?.emit(group: group)
            }
        case "nearby_wifi":
            emit(group: group)
        case "media_images", "media_video":
            guard PlistPrivacy.photoRead else {
                emit(group: group, status: "unsupported")
                return
            }
            PHPhotoLibrary.requestAuthorization(for: .readWrite) { [weak self] _ in
                self?.emit(group: group)
            }
        case "activity":
            guard PlistPrivacy.motion else {
                emit(group: group, status: "unsupported")
                return
            }
            #if canImport(CoreMotion)
            if #available(iOS 11.0, *) {
                let ped = CMPedometer()
                ped.queryPedometerData(from: Date(), to: Date()) { [weak self] _, _ in
                    self?.emit(group: group)
                }
                return
            }
            #endif
            emit(group: group)
        default:
            emit(group: group, status: "unsupported")
        }
    }

    private func emit(group: String, status override: String? = nil) {
        let s = override ?? ((status(group: group)["status"] as? String) ?? "prompt")
        DispatchQueue.main.async { [weak self] in
            self?.onResult?([
                "group": group,
                "status": s,
                "granted": s == "granted",
                "result": s,
            ])
        }
    }

    private func notificationStatus() -> String {
        let sem = DispatchSemaphore(value: 0)
        var out = "prompt"
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                out = "granted"
            case .denied:
                out = "denied"
            default:
                out = "prompt"
            }
            sem.signal()
        }
        _ = sem.wait(timeout: .now() + 2)
        return out
    }

    private func avStatus(_ media: AVMediaType) -> String {
        switch AVCaptureDevice.authorizationStatus(for: media) {
        case .authorized: return "granted"
        case .denied, .restricted: return "denied"
        default: return "prompt"
        }
    }

    private func photoStatus() -> String {
        switch PHPhotoLibrary.authorizationStatus(for: .readWrite) {
        case .authorized, .limited: return "granted"
        case .denied, .restricted: return "denied"
        default: return "prompt"
        }
    }

    private func motionStatus() -> String {
        #if canImport(CoreMotion)
        if CMPedometer.authorizationStatus() == .authorized { return "granted" }
        if CMPedometer.authorizationStatus() == .denied || CMPedometer.authorizationStatus() == .restricted {
            return "denied"
        }
        #endif
        return "prompt"
    }
}
