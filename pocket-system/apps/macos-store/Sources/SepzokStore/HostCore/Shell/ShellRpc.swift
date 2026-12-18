import Foundation

/// Shared RPC envelope helpers matching Android `{ ok, status, body }`.
public enum ShellRpc {
    static func ok(_ body: [String: Any] = [:]) -> String {
        PocketJSON.stringify(["ok": true, "status": 200, "body": body])
    }

    static func err(_ status: Int, _ message: String, code: String? = nil) -> String {
        var body: [String: Any] = ["error": message]
        if let code, !code.isEmpty {
            body["code"] = code
        }
        return PocketJSON.stringify([
            "ok": false,
            "status": status,
            "body": body,
        ])
    }

    static func parseBody(_ bodyJson: String?) -> [String: Any] {
        guard let bodyJson, !bodyJson.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            return [:]
        }
        return PocketJSON.parseObject(bodyJson)
    }
}
