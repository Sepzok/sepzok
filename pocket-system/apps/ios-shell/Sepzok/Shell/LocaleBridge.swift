import Foundation

/// Syncs SPA language with iOS `AppleLanguages` (zh-CN | en).
final class LocaleBridge {
    func rpc(method: String, bodyJson: String?) -> String {
        guard method == "set" else {
            return ShellRpc.err(404, "未知 method: \(method)")
        }
        let body = ShellRpc.parseBody(bodyJson)
        let locale = (body["locale"] as? String ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let tag: String
        switch locale {
        case "zh-CN":
            tag = "zh-CN"
        case "en":
            tag = "en"
        default:
            return ShellRpc.err(400, "locale 须为 zh-CN 或 en")
        }
        UserDefaults.standard.set([tag], forKey: "AppleLanguages")
        UserDefaults.standard.synchronize()
        return ShellRpc.ok(["locale": tag])
    }
}
