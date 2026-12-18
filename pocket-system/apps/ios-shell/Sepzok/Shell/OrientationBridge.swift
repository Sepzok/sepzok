import UIKit

/// Stores preferred interface orientation for `RootViewController`.
final class OrientationBridge {
    enum Preferred {
        case any
        case portrait
        case landscape
    }

    private let lock = NSLock()
    private var preferred: Preferred = .any
    /// Called on main after preferred changes so the root VC can rotate.
    var onChanged: (() -> Void)?

    var interfaceMask: UIInterfaceOrientationMask {
        lock.lock()
        defer { lock.unlock() }
        switch preferred {
        case .any:
            return [.portrait, .landscapeLeft, .landscapeRight]
        case .portrait:
            return .portrait
        case .landscape:
            return [.landscapeLeft, .landscapeRight]
        }
    }

    func rpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "clear":
            setPreferred(.any)
            return ShellRpc.ok(["orientation": "any"])
        case "set":
            let body = ShellRpc.parseBody(bodyJson)
            let orientation = (body["orientation"] as? String ?? "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            let next: Preferred
            switch orientation {
            case "landscape":
                next = .landscape
            case "portrait":
                next = .portrait
            default:
                return ShellRpc.err(400, "orientation 须为 landscape 或 portrait")
            }
            setPreferred(next)
            return ShellRpc.ok(["orientation": orientation])
        default:
            return ShellRpc.err(404, "未知 method: \(method)")
        }
    }

    private func setPreferred(_ value: Preferred) {
        lock.lock()
        preferred = value
        lock.unlock()
        DispatchQueue.main.async { [weak self] in
            self?.onChanged?()
            UIViewController.attemptRotationToDeviceOrientation()
        }
    }
}
