import Foundation
import UIKit
#if canImport(CoreMotion)
import CoreMotion
#endif

/// IMU for sepzok.motion. Same Android device-natural frame.
/// Face-up iOS gravity (0,0,-1) → az ≈ +g.
final class MotionCore {
    private static let standardG = 9.80665
    private let lock = NSLock()
    #if canImport(CoreMotion)
    private let manager = CMMotionManager()
    #endif
    private var listening = false
    private var t: Double = 0
    private var ax: Double?
    private var ay: Double?
    private var az: Double?
    private var gx: Double?
    private var gy: Double?
    private var gz: Double?
    private var alpha: Double?
    private var beta: Double?
    private var gamma: Double?

    init() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(onBackground),
            name: UIApplication.didEnterBackgroundNotification,
            object: nil
        )
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        release()
    }

    @objc private func onBackground() {
        release()
    }

    func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "available":
            return ShellRpc.ok(buildCapabilities())
        case "requestPermission":
            return ShellRpc.ok(requestPermission())
        case "start":
            return ShellRpc.ok(start(body))
        case "stop":
            return ShellRpc.ok(stop())
        case "reading":
            return ShellRpc.ok(reading())
        case "releaseAll":
            release()
            return ShellRpc.ok(["ok": true])
        default:
            return ShellRpc.err(400, "未知体感方法：\(method)")
        }
    }

    func release() {
        lock.lock()
        stopLocked()
        lock.unlock()
    }

    private func buildCapabilities() -> [String: Any] {
        #if canImport(CoreMotion)
        let accel = manager.isAccelerometerAvailable || manager.isDeviceMotionAvailable
        let gyro = manager.isGyroAvailable || manager.isDeviceMotionAvailable
        let rotation = manager.isDeviceMotionAvailable
        return [
            "accelerometer": accel,
            "gyroscope": gyro,
            "rotation": rotation,
            "permission": accel ? permissionStatus() : "unsupported",
        ]
        #else
        return [
            "accelerometer": false,
            "gyroscope": false,
            "rotation": false,
            "permission": "unsupported",
        ]
        #endif
    }

    private func permissionStatus() -> String {
        #if canImport(CoreMotion)
        let accel = manager.isAccelerometerAvailable || manager.isDeviceMotionAvailable
        if !accel { return "unsupported" }
        return "granted"
        #else
        return "unsupported"
        #endif
    }

    private func requestPermission() -> [String: Any] {
        guard PlistPrivacy.motion else {
            return ["permission": "unsupported", "status": "unsupported"]
        }
        #if canImport(CoreMotion)
        if !manager.isDeviceMotionAvailable && !manager.isAccelerometerAvailable {
            return ["permission": "unsupported", "status": "unsupported"]
        }
        let wasListening = listening
        let status = probeMotionAuthorization()
        if !wasListening {
            release()
        }
        return ["permission": status, "status": status]
        #else
        return ["permission": "unsupported", "status": "unsupported"]
        #endif
    }

    private func start(_ body: [String: Any]) -> [String: Any] {
        guard PlistPrivacy.motion else {
            return ["ok": false, "reason": "unsupported"]
        }
        #if canImport(CoreMotion)
        if !manager.isDeviceMotionAvailable && !manager.isAccelerometerAvailable {
            return ["ok": false, "reason": "unsupported"]
        }
        let hz = Self.clampHz(body["hz"])
        lock.lock()
        stopLocked()
        let interval = 1.0 / Double(hz)
        if manager.isDeviceMotionAvailable {
            manager.deviceMotionUpdateInterval = interval
            manager.startDeviceMotionUpdates(
                using: .xArbitraryZVertical,
                to: .main
            ) { [weak self] motion, error in
                guard let self else { return }
                if error != nil { return }
                self.applyDeviceMotion(motion)
            }
            listening = true
        } else {
            manager.accelerometerUpdateInterval = interval
            manager.startAccelerometerUpdates(to: .main) { [weak self] data, error in
                guard let self else { return }
                if error != nil { return }
                self.applyAccelerometer(data)
            }
            listening = true
        }
        lock.unlock()
        return ["ok": true, "hz": hz, "permission": permissionStatus()]
        #else
        return ["ok": false, "reason": "unsupported"]
        #endif
    }

    private func stop() -> [String: Any] {
        release()
        return ["ok": true]
    }

    private func reading() -> [String: Any] {
        lock.lock()
        let active = listening
        let sample = snapshotLocked()
        lock.unlock()
        if !active {
            return ["ok": false, "reason": "idle"]
        }
        return sample
    }

    private func snapshotLocked() -> [String: Any] {
        var out: [String: Any] = ["ok": true, "t": t]
        out["ax"] = ax ?? NSNull()
        out["ay"] = ay ?? NSNull()
        out["az"] = az ?? NSNull()
        out["gx"] = gx ?? NSNull()
        out["gy"] = gy ?? NSNull()
        out["gz"] = gz ?? NSNull()
        out["alpha"] = alpha ?? NSNull()
        out["beta"] = beta ?? NSNull()
        out["gamma"] = gamma ?? NSNull()
        return out
    }

    #if canImport(CoreMotion)
    private func applyDeviceMotion(_ motion: CMDeviceMotion?) {
        guard let motion else { return }
        lock.lock()
        t = Date().timeIntervalSince1970 * 1000
        let g = motion.gravity
        let u = motion.userAcceleration
        let converted = Self.iosGravityToAndroidAccel(
            gx: g.x + u.x,
            gy: g.y + u.y,
            gz: g.z + u.z
        )
        ax = converted.0
        ay = converted.1
        az = converted.2
        if manager.isGyroAvailable {
            let r = motion.rotationRate
            gx = r.x
            gy = r.y
            gz = r.z
        }
        let att = motion.attitude
        alpha = Self.wrapDeg(att.yaw * 180 / Double.pi)
        beta = att.pitch * 180 / Double.pi
        gamma = att.roll * 180 / Double.pi
        lock.unlock()
    }

    private func applyAccelerometer(_ data: CMAccelerometerData?) {
        guard let data else { return }
        lock.lock()
        t = Date().timeIntervalSince1970 * 1000
        let converted = Self.iosGravityToAndroidAccel(
            gx: data.acceleration.x,
            gy: data.acceleration.y,
            gz: data.acceleration.z
        )
        ax = converted.0
        ay = converted.1
        az = converted.2
        lock.unlock()
    }

    private func probeMotionAuthorization() -> String {
        let sem = DispatchSemaphore(value: 0)
        var status = permissionStatus()
        let interval = 1.0 / 30.0
        if manager.isDeviceMotionAvailable {
            manager.deviceMotionUpdateInterval = interval
            manager.startDeviceMotionUpdates(to: .main) { [weak self] motion, error in
                if error != nil {
                    status = "denied"
                } else if motion != nil {
                    status = "granted"
                    self?.applyDeviceMotion(motion)
                }
                sem.signal()
            }
        } else {
            manager.accelerometerUpdateInterval = interval
            manager.startAccelerometerUpdates(to: .main) { [weak self] data, error in
                if error != nil {
                    status = "denied"
                } else if data != nil {
                    status = "granted"
                    self?.applyAccelerometer(data)
                }
                sem.signal()
            }
        }
        _ = sem.wait(timeout: .now() + 3)
        if status == "prompt" {
            status = permissionStatus()
            if status == "prompt" { status = "denied" }
        }
        return status
    }

    private func stopLocked() {
        if manager.isDeviceMotionActive {
            manager.stopDeviceMotionUpdates()
        }
        if manager.isAccelerometerActive {
            manager.stopAccelerometerUpdates()
        }
        if manager.isGyroActive {
            manager.stopGyroUpdates()
        }
        listening = false
        ax = nil
        ay = nil
        az = nil
        gx = nil
        gy = nil
        gz = nil
        alpha = nil
        beta = nil
        gamma = nil
        t = 0
    }
    #else
    private func stopLocked() {
        listening = false
    }
    #endif

    static func clampHz(_ raw: Any?) -> Int {
        let n: Int
        if let i = raw as? Int {
            n = i
        } else if let d = raw as? Double {
            n = Int(d)
        } else if let num = raw as? NSNumber {
            n = num.intValue
        } else {
            n = 60
        }
        if n <= 15 { return 15 }
        if n <= 30 { return 30 }
        return 60
    }

    /// Face-up iOS gravity (0,0,-1) → Android az ≈ +g.
    static func iosGravityToAndroidAccel(
        gx: Double,
        gy: Double,
        gz: Double
    ) -> (Double, Double, Double) {
        (-gx * standardG, -gy * standardG, -gz * standardG)
    }

    static func wrapDeg(_ deg: Double) -> Double {
        var d = deg.truncatingRemainder(dividingBy: 360)
        if d < 0 { d += 360 }
        return d
    }
}
