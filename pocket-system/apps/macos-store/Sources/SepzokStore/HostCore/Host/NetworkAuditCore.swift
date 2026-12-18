import Foundation

/// Native network audit tail for Settings → Developer.
public final class NetworkAuditCore {
    public static let shared = NetworkAuditCore()
    private let lock = NSLock()
    private var blocked = false
    private var entries: [[String: Any]] = []
    private let maxEntries = 200
    private let fileURL: URL
    private static let sensitiveQuery = try! NSRegularExpression(
        pattern: "^(?:.*(?:token|secret|password|passwd|authorization)|api[_-]?key|access[_-]?key|refresh)$",
        options: .caseInsensitive
    )

    private init() {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = support.appendingPathComponent("pocket", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        fileURL = dir.appendingPathComponent("network_audit.json")
        if let data = try? Data(contentsOf: fileURL),
           let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]]
        {
            entries = arr
        }
    }

    func isBlocked() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return blocked
    }

    public func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "setBlocked":
            lock.lock()
            blocked = body["blocked"] as? Bool ?? false
            lock.unlock()
            return ShellRpc.ok(["blocked": blocked])
        case "tail":
            lock.lock()
            let rows = entries
            let flag = blocked
            lock.unlock()
            return ShellRpc.ok(["entries": rows, "blocked": flag])
        case "clear":
            lock.lock()
            entries.removeAll()
            persistLocked()
            lock.unlock()
            return ShellRpc.ok(["cleared": true])
        default:
            return ShellRpc.err(400, "未知网络审计方法：\(method)")
        }
    }

    func record(method: String, url: String, outcome: String) {
        lock.lock()
        entries.append([
            "id": UUID().uuidString,
            "ts": Int(Date().timeIntervalSince1970 * 1000),
            "method": method.uppercased(),
            "url": Self.sanitizeUrl(url),
            "source": "native",
            "outcome": outcome,
        ])
        if entries.count > maxEntries {
            entries.removeFirst(entries.count - maxEntries)
        }
        persistLocked()
        lock.unlock()
    }

    static func sanitizeUrl(_ url: String) -> String {
        guard var comps = URLComponents(string: url) else {
            return String(url.prefix(2000))
        }
        comps.fragment = nil
        if let items = comps.queryItems, !items.isEmpty {
            comps.queryItems = items.map { item in
                let range = NSRange(item.name.startIndex..<item.name.endIndex, in: item.name)
                if sensitiveQuery.firstMatch(in: item.name, options: [], range: range) != nil {
                    return URLQueryItem(name: item.name, value: "*")
                }
                return item
            }
        }
        return String((comps.string ?? url).prefix(2000))
    }

    private func persistLocked() {
        if let data = try? JSONSerialization.data(withJSONObject: entries) {
            try? data.write(to: fileURL, options: .atomic)
        }
    }
}
