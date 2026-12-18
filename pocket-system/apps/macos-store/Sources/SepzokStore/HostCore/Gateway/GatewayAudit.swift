import Foundation

public final class GatewayAudit {
    private let store: GatewayStore

    public init(_ store: GatewayStore) {
        self.store = store
    }

    func append(_ entry: [String: Any]) {
        var base: [String: Any] = ["ts": Int(Date().timeIntervalSince1970 * 1000)]
        for (k, v) in entry {
            base[k] = redactValue(k, v)
        }
        store.appendAuditLine(PocketJSON.stringify(base))
    }

    func tail(_ limit: Int) -> [[String: Any]] {
        let raw = store.readAuditRaw().trimmingCharacters(in: .whitespacesAndNewlines)
        if raw.isEmpty { return [] }
        let lines = raw.components(separatedBy: .newlines).filter { !$0.isEmpty }
        let slice = lines.suffix(max(1, limit))
        var out: [[String: Any]] = []
        for line in slice {
            if let obj = PocketJSON.parseAny(line) as? [String: Any] {
                out.append(obj)
            }
        }
        return out
    }

    func export() -> String {
        store.readAuditRaw()
    }

    private func redactValue(_ key: String, _ value: Any?) -> Any? {
        if key.range(of: "token|password|authorization|secret|api[_-]?key", options: [.regularExpression, .caseInsensitive]) != nil {
            return "[REDACTED]"
        }
        switch value {
        case let obj as [String: Any]:
            return redactObject(obj, depth: 0)
        case let arr as [Any]:
            return redactArray(arr, depth: 0)
        case let s as String:
            if s.count > 80 && s.range(of: "^[A-Za-z0-9._-]+$", options: .regularExpression) != nil {
                return "[REDACTED]"
            }
            return s
        default:
            return value ?? NSNull()
        }
    }

    private func redactObject(_ obj: [String: Any], depth: Int) -> Any {
        if depth > 6 { return "[TRUNCATED]" }
        var out: [String: Any] = [:]
        for (k, v) in obj {
            let redacted = redactValue(k, v)
            if let d = redacted as? [String: Any] {
                out[k] = redactObject(d, depth: depth + 1)
            } else if let a = redacted as? [Any] {
                out[k] = redactArray(a, depth: depth + 1)
            } else {
                out[k] = redacted ?? NSNull()
            }
        }
        return out
    }

    private func redactArray(_ arr: [Any], depth: Int) -> [Any] {
        if depth > 6 { return ["[TRUNCATED]"] }
        let max = min(arr.count, 20)
        return arr.prefix(max).map { v in
            if let o = v as? [String: Any] { return redactObject(o, depth: depth + 1) }
            if let a = v as? [Any] { return redactArray(a, depth: depth + 1) }
            return v
        }
    }
}
