import AppKit
import AVFoundation
import Foundation
import UserNotifications

/// Permission bridge for macOS (mic / camera / notification).
public final class PermissionCore {
  public var onResult: (([String: Any]) -> Void)?

  public func rpc(method: String, bodyJson: String?) -> String {
    let body = ShellRpc.parseBody(bodyJson)
    switch method {
    case "query":
      return ShellRpc.ok(query(body))
    case "request":
      return request(body)
    case "openSettings":
      DispatchQueue.main.async {
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy") {
          NSWorkspace.shared.open(url)
        }
      }
      return ShellRpc.ok(["opened": true])
    case "available":
      return ShellRpc.ok(["available": true])
    default:
      return ShellRpc.err(400, "未知权限方法：\(method)")
    }
  }

  private func query(_ body: [String: Any]) -> [String: Any] {
    let name = (body["name"] as? String ?? "").lowercased()
    switch name {
    case "microphone", "mic":
      return ["state": micState()]
    case "camera":
      return ["state": cameraState()]
    case "notification", "notifications":
      return ["state": "unknown"]
    default:
      return ["state": "unsupported"]
    }
  }

  private func request(_ body: [String: Any]) -> String {
    let name = (body["name"] as? String ?? "").lowercased()
    switch name {
    case "microphone", "mic":
      AVCaptureDevice.requestAccess(for: .audio) { [weak self] granted in
        self?.emit(name: "microphone", granted: granted)
      }
      return ShellRpc.ok(["pending": true])
    case "camera":
      AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
        self?.emit(name: "camera", granted: granted)
      }
      return ShellRpc.ok(["pending": true])
    case "notification", "notifications":
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) {
        [weak self] granted, _ in
        self?.emit(name: "notification", granted: granted)
      }
      return ShellRpc.ok(["pending": true])
    default:
      return ShellRpc.err(400, "不支持的权限：\(name)")
    }
  }

  private func emit(name: String, granted: Bool) {
    DispatchQueue.main.async { [weak self] in
      self?.onResult?([
        "name": name,
        "state": granted ? "granted" : "denied",
        "granted": granted,
      ])
    }
  }

  private func micState() -> String {
    switch AVCaptureDevice.authorizationStatus(for: .audio) {
    case .authorized: return "granted"
    case .denied, .restricted: return "denied"
    case .notDetermined: return "prompt"
    @unknown default: return "unknown"
    }
  }

  private func cameraState() -> String {
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized: return "granted"
    case .denied, .restricted: return "denied"
    case .notDetermined: return "prompt"
    @unknown default: return "unknown"
    }
  }
}
