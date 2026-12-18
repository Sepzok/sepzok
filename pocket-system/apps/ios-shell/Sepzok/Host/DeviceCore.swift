import Foundation
import UIKit

/// Screen-on + haptics for pocket.device.
final class DeviceCore {
    private let lock = NSLock()
    private var keepAwakeCount = 0

    func rpc(method: String, bodyJson: String?) -> String {
        do {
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
                return ShellRpc.ok(vibrate(body))
            case "available":
                return ShellRpc.ok(["vibrate": true, "wakeLock": true])
            default:
                return ShellRpc.err(400, "未知设备方法：\(method)")
            }
        } catch {
            return ShellRpc.err(500, "设备能力异常，请稍后再试")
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
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = hold
        }
    }

    private func vibrate(_ body: [String: Any]) -> [String: Any] {
        var pattern: [Int] = []
        if let arr = body["pattern"] as? [Any] {
            for item in arr {
                if let n = item as? NSNumber {
                    pattern.append(min(5000, max(0, n.intValue)))
                }
            }
        }
        if pattern.isEmpty { pattern = [16] }

        DispatchQueue.main.async {
            if pattern.count == 1 {
                let gen = UIImpactFeedbackGenerator(style: .medium)
                gen.prepare()
                gen.impactOccurred()
            } else {
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.success)
            }
        }
        return ["ok": true]
    }
}
