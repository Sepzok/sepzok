import Foundation
import UIKit

/// Input method bridge. Compiled only when the shipping channel lists ime.
final class ImeCore {
    static func install() {
        let core = ImeCore()
        ShellPeerSlots.bind.append { _, _ in
            ShellPeerSlots.imeRpc = { method, body in
                core.rpc(method: method, bodyJson: body)
            }
        }
    }

    func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "status":
            return ShellRpc.ok(ImeStore.snapshot())
        case "openSettings":
            DispatchQueue.main.async {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                }
            }
            return ShellRpc.ok(["opened": true])
        case "showPicker":
            DispatchQueue.main.async {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                }
            }
            return ShellRpc.ok(["opened": true])
        case "syncPrefs":
            applyPrefs(body)
            return ShellRpc.ok(ImeStore.snapshot())
        case "applyProfile":
            applyPrefs(body)
            return ShellRpc.ok(ImeStore.snapshot())
        case "clearProfile":
            ImeStore.set("title", "")
            ImeStore.set("holdLabel", "")
            ImeStore.set("readyHint", "")
            ImeStore.set("asrPackId", "")
            return ShellRpc.ok(ImeStore.snapshot())
        case "claim":
            let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let html = body["documentHtml"] as? String ?? ""
            if appId.isEmpty || html.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                return ShellRpc.err(400, "claim 需要 appId 和 documentHtml")
            }
            ImeStore.set("claimedAppId", appId)
            ImeStore.set("currentKeyboardAppId", appId)
            ImeStore.set("documentHtml", html)
            var apps = ImeStore.suite.array(forKey: "keyboardApps") as? [[String: String]] ?? []
            if !apps.contains(where: { $0["appId"] == appId }) {
                apps.append(["appId": appId, "title": (body["title"] as? String) ?? appId])
                ImeStore.set("keyboardApps", apps)
            }
            return ShellRpc.ok(ImeStore.snapshot())
        case "unclaim":
            let appId = body["appId"] as? String ?? ""
            if ImeStore.suite.string(forKey: "claimedAppId") == appId {
                ImeStore.set("claimedAppId", "")
            }
            var apps = ImeStore.suite.array(forKey: "keyboardApps") as? [[String: String]] ?? []
            apps.removeAll { $0["appId"] == appId }
            ImeStore.set("keyboardApps", apps)
            return ShellRpc.ok(ImeStore.snapshot())
        case "setCurrent":
            let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            ImeStore.set("currentKeyboardAppId", appId)
            return ShellRpc.ok(ImeStore.snapshot())
        case "field":
            return ShellRpc.ok(["secret": false, "inputType": 0, "active": false])
        case "commit", "deleteBackward", "surrounding", "setComposing", "finishComposing",
             "pinyinType", "pinyinDelete", "pinyinPick", "pinyinFinish", "pinyinClear",
             "pinyinState", "sendKey":
            return PocketJSON.stringify([
                "ok": false,
                "status": 409,
                "body": ["error": "现在没有打开的输入框", "code": "ime_not_showing"],
            ])
        case "setHeight":
            let px = (body["px"] as? NSNumber)?.intValue ?? 280
            ImeStore.set("keyboardHeightPx", px)
            return ShellRpc.ok(ImeStore.snapshot())
        default:
            return ShellRpc.err(400, "未知输入法方法：\(method)")
        }
    }

    private func applyPrefs(_ body: [String: Any]) {
        if let v = body["asrPackId"] as? String { ImeStore.set("asrPackId", v) }
        if let v = body["presenceLevel"] as? NSNumber { ImeStore.set("presenceLevel", v.intValue) }
        if let v = body["secretPad"] as? Bool { ImeStore.set("secretPad", v) }
        if let v = body["keySound"] as? Bool { ImeStore.set("keySound", v) }
        if let v = body["keyHaptics"] as? Bool { ImeStore.set("keyHaptics", v) }
        if let v = body["title"] as? String { ImeStore.set("title", v) }
        if let v = body["holdLabel"] as? String { ImeStore.set("holdLabel", v) }
        if let v = body["readyHint"] as? String { ImeStore.set("readyHint", v) }
    }
}
