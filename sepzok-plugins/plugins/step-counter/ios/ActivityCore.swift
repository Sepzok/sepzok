import Foundation
#if canImport(CoreMotion)
import CoreMotion
#endif

/// Pedometer. Compiled only when the shipping channel lists activity-steps.
final class ActivityCore {
    #if canImport(CoreMotion)
    private let pedometer = CMPedometer()
    #endif

    static func install() {
        let core = ActivityCore()
        #if os(iOS)
        ShellPeerSlots.bind.append { _, _ in
            ShellPeerSlots.activityRpc = { method, body in
                core.rpc(method: method, bodyJson: body)
            }
        }
        #elseif os(macOS)
        MacHostPeerSlots.activityRpc = { method, body in
            core.rpc(method: method, bodyJson: body)
        }
        #endif
    }

    func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "available":
            return ShellRpc.ok(buildCapabilities())
        case "getSteps":
            return ShellRpc.ok(getSteps(body))
        default:
            return ShellRpc.err(400, "未知运动方法：\(method)")
        }
    }

    private func buildCapabilities() -> [String: Any] {
        #if canImport(CoreMotion)
        let ok = CMPedometer.isStepCountingAvailable()
        return ["steps": ok, "source": ok ? "pedometer" : NSNull()]
        #else
        return ["steps": false, "source": NSNull()]
        #endif
    }

    private func getSteps(_ body: [String: Any]) -> [String: Any] {
        #if canImport(CoreMotion)
        if !CMPedometer.isStepCountingAvailable() {
            return ["ok": false, "reason": "unsupported"]
        }
        if CMPedometer.authorizationStatus() == .denied || CMPedometer.authorizationStatus() == .restricted {
            return ["ok": false, "reason": "permission"]
        }
        let range = (body["range"] as? String ?? "today").trimmingCharacters(in: .whitespacesAndNewlines)
        let cal = Calendar.current
        let now = Date()
        let from: Date
        switch range {
        case "session":
            from = now.addingTimeInterval(-4 * 60 * 60)
        case "boot":
            from = now.addingTimeInterval(-24 * 60 * 60)
        default:
            from = cal.startOfDay(for: now)
        }
        let sem = DispatchSemaphore(value: 0)
        var steps: Int?
        var failed = false
        pedometer.queryPedometerData(from: from, to: now) { data, error in
            if error != nil {
                failed = true
            } else {
                steps = data?.numberOfSteps.intValue
            }
            sem.signal()
        }
        _ = sem.wait(timeout: .now() + 4)
        if failed { return ["ok": false, "reason": "permission"] }
        guard let steps else { return ["ok": false, "reason": "warming"] }
        return [
            "ok": true,
            "steps": steps,
            "range": range,
            "source": "pedometer",
            "completeDay": range != "session" && range != "boot",
        ]
        #else
        return ["ok": false, "reason": "unsupported"]
        #endif
    }
}
