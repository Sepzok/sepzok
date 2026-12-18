import Foundation

/// Allowlisted HTTPS for host SPA features (Weixin ilink).
public final class HostHttpCore {
    public var onResult: (([String: Any]) -> Void)?

    private let lock = NSLock()
    private var tasks: [String: URLSessionDataTask] = [:]
    private static let allowedHost = "ilinkai.weixin.qq.com"

    public func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "request":
            return request(body)
        case "cancel":
            let id = body["requestId"] as? String ?? ""
            lock.lock()
            tasks[id]?.cancel()
            tasks.removeValue(forKey: id)
            lock.unlock()
            return ShellRpc.ok(["cancelled": true])
        default:
            return ShellRpc.err(400, "未知宿主 HTTP 方法：\(method)")
        }
    }

    private func request(_ body: [String: Any]) -> String {
        let requestId = (body["requestId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let urlText = (body["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if requestId.isEmpty || urlText.isEmpty {
            return PocketJSON.stringify(["ok": false, "status": 400, "body": ["ok": false, "error": "缺少 requestId 或 url"]])
        }
        guard let url = URL(string: urlText), isAllowed(url) else {
            return PocketJSON.stringify(["ok": false, "status": 403, "body": ["ok": false, "error": "拒绝访问未允许的地址"]])
        }
        let method = (body["method"] as? String ?? "GET").uppercased()
        if NetworkAuditCore.shared.isBlocked() {
            NetworkAuditCore.shared.record(method: method, url: urlText, outcome: "blocked")
            AppLogCore.shared.append("hostHttp \(method) \(NetworkAuditCore.sanitizeUrl(urlText)) blocked")
            return PocketJSON.stringify([
                "ok": false,
                "status": 403,
                "body": ["ok": false, "error": "已禁止网络连接"],
            ])
        }
        let timeoutMs = min(60_000, max(1_000, (body["timeoutMs"] as? NSNumber)?.doubleValue ?? 35_000))
        var req = URLRequest(url: url, timeoutInterval: timeoutMs / 1000.0)
        req.httpMethod = method
        if let headers = body["headers"] as? [String: Any] {
            for (k, v) in headers {
                req.setValue("\(v)", forHTTPHeaderField: k)
            }
        }
        if method == "POST" {
            req.httpBody = (body["body"] as? String ?? "").data(using: .utf8)
            if req.value(forHTTPHeaderField: "Content-Type") == nil {
                req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            }
        }
        let task = URLSession.shared.dataTask(with: req) { [weak self] data, response, error in
            self?.lock.lock()
            self?.tasks.removeValue(forKey: requestId)
            self?.lock.unlock()
            var detail: [String: Any] = ["requestId": requestId]
            let safeUrl = NetworkAuditCore.sanitizeUrl(urlText)
            if let error {
                detail["ok"] = false
                detail["error"] = error.localizedDescription
                NetworkAuditCore.shared.record(method: method, url: urlText, outcome: "error")
                AppLogCore.shared.append("hostHttp \(method) \(safeUrl) error")
            } else {
                let http = response as? HTTPURLResponse
                detail["ok"] = true
                detail["status"] = http?.statusCode ?? 0
                detail["text"] = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
                NetworkAuditCore.shared.record(method: method, url: urlText, outcome: "ok")
                AppLogCore.shared.append("hostHttp \(method) \(safeUrl) \(http?.statusCode ?? 0)")
            }
            DispatchQueue.main.async {
                self?.onResult?(detail)
            }
        }
        lock.lock()
        tasks[requestId] = task
        lock.unlock()
        task.resume()
        return ShellRpc.ok(["started": true, "requestId": requestId])
    }

    private func isAllowed(_ url: URL) -> Bool {
        guard let host = url.host?.lowercased() else { return false }
        return url.scheme?.lowercased() == "https" && host == Self.allowedHost
    }
}
