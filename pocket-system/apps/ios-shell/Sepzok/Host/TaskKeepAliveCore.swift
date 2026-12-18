import Foundation
import UIKit

/// Short background task leases. iOS cannot hold a long Android-style foreground service.
final class TaskKeepAliveCore {
    private let lock = NSLock()
    private var tokens: [String: UIBackgroundTaskIdentifier] = [:]

    func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "start":
            return ShellRpc.ok(start(body))
        case "update":
            return ShellRpc.ok(["ok": true])
        case "stop":
            return ShellRpc.ok(stop(body))
        case "stopAll":
            return ShellRpc.ok(stopAll())
        case "available":
            lock.lock()
            let count = tokens.count
            lock.unlock()
            return ShellRpc.ok([
                "available": true,
                "count": count,
                "shortLived": true,
                "persistent": false,
            ])
        default:
            return ShellRpc.err(400, "未知任务保活方法：\(method)")
        }
    }

    private func start(_ body: [String: Any]) -> [String: Any] {
        let token = UUID().uuidString
        let expire: () -> Void = { [weak self] in
            self?.end(token)
        }
        lock.lock()
        tokens[token] = .invalid
        lock.unlock()
        let begin: () -> Void = { [weak self] in
            let id = UIApplication.shared.beginBackgroundTask(
                withName: "pocket-keep-alive",
                expirationHandler: expire
            )
            guard let self else {
                if id != .invalid { UIApplication.shared.endBackgroundTask(id) }
                return
            }
            self.lock.lock()
            if self.tokens[token] != nil {
                self.tokens[token] = id
                self.lock.unlock()
            } else {
                self.lock.unlock()
                if id != .invalid { UIApplication.shared.endBackgroundTask(id) }
            }
        }
        if Thread.isMainThread {
            begin()
        } else {
            DispatchQueue.main.async(execute: begin)
        }
        _ = body
        return ["token": token, "ok": true]
    }

    private func stop(_ body: [String: Any]) -> [String: Any] {
        let token = body["token"] as? String ?? ""
        end(token)
        return ["ok": true]
    }

    private func stopAll() -> [String: Any] {
        lock.lock()
        let ids = tokens
        tokens.removeAll()
        lock.unlock()
        DispatchQueue.main.async {
            for (_, bg) in ids where bg != .invalid {
                UIApplication.shared.endBackgroundTask(bg)
            }
        }
        return ["ok": true, "count": ids.count]
    }

    private func end(_ token: String) {
        lock.lock()
        let bg = tokens.removeValue(forKey: token)
        lock.unlock()
        guard let bg, bg != .invalid else { return }
        DispatchQueue.main.async {
            UIApplication.shared.endBackgroundTask(bg)
        }
    }
}
