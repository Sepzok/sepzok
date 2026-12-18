import Foundation

/// Host secrets via KeychainHelper (Mac: file vault under Application Support).
public enum SecureStoreCore {
    static let allowed: Set<String> = [
        "sepzok.settings.v1",
        "sepzok.connections.v1",
        "sepzok.cloud.sessionToken",
        "sepzok.cloud.refreshToken",
        "sepzok.cloud.account.v1",
        "sepzod.settings.v1",
        "sepzod.connections.v1",
        "sepzod.cloud.sessionToken",
        "sepzod.cloud.refreshToken",
        "sepzod.cloud.account.v1",
        "sepzap.settings.v1",
        "sepzap.connections.v1",
        "sepzap.cloud.sessionToken",
        "sepzap.cloud.refreshToken",
        "sepzap.cloud.account.v1",
    ]
    private static let parkedBases: Set<String> = [
        "sepzok.settings.v1",
        "sepzok.connections.v1",
        "sepzod.settings.v1",
        "sepzod.connections.v1",
        "sepzap.settings.v1",
        "sepzap.connections.v1",
    ]

    static func isAllowedKey(_ key: String) -> Bool {
        if allowed.contains(key) { return true }
        guard let range = key.range(of: "::") else { return false }
        let base = String(key[..<range.lowerBound])
        let id = String(key[range.upperBound...])
        if id.isEmpty || id.contains("/") || id.contains("..") { return false }
        return parkedBases.contains(base)
    }

    private static let service = "app.sepzok.runtime.mac.secure"

    public static func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        let key = (body["key"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        switch method {
        case "get":
            guard isAllowedKey(key) else {
                return ShellRpc.err(400, "secure kv key not allowed")
            }
            if let value = KeychainHelper.readString(service: service, account: key) {
                return ShellRpc.ok(["value": value, "missing": false])
            }
            return ShellRpc.ok(["missing": true])
        case "set":
            guard isAllowedKey(key) else {
                return ShellRpc.err(400, "secure kv key not allowed")
            }
            let value = body["value"] as? String ?? ""
            if KeychainHelper.writeString(service: service, account: key, value: value) {
                return ShellRpc.ok()
            }
            return ShellRpc.err(500, "secure store write failed")
        case "remove":
            guard isAllowedKey(key) else {
                return ShellRpc.err(400, "secure kv key not allowed")
            }
            _ = KeychainHelper.delete(service: service, account: key)
            return ShellRpc.ok()
        default:
            return ShellRpc.err(400, "未知安全存储方法：\(method)")
        }
    }
}
