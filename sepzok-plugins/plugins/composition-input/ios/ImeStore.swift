import AVFoundation
import Foundation

/// Shared App Group store for the keyboard extension and imeRpc.
enum ImeStore {
    static let openAppGroup = "group.com.sepzok.app"

    /// The build injects SepzokAppGroup. An open channel uses the current group.
    /// A missing or unexpanded value does not open any other group.
    static let suite: UserDefaults = {
        let baked = Bundle.main.object(forInfoDictionaryKey: "SepzokAppGroup") as? String ?? ""
        let trimmed = baked.trimmingCharacters(in: .whitespacesAndNewlines)
        let name = trimmed.isEmpty || trimmed.hasPrefix("$(") ? openAppGroup : trimmed
        return UserDefaults(suiteName: name) ?? .standard
    }()

    static func snapshot(inputViewActive: Bool = false, secret: Bool = false) -> [String: Any] {
        let enabled = suite.bool(forKey: "enabled")
        let current = suite.bool(forKey: "current")
        let claimed = suite.string(forKey: "claimedAppId") ?? ""
        let currentApp = suite.string(forKey: "currentKeyboardAppId") ?? claimed
        let apps = suite.array(forKey: "keyboardApps") as? [[String: String]] ?? []
        let hasKeyboard = !claimed.isEmpty || !apps.isEmpty
        return [
            "available": true,
            "enabled": enabled,
            "current": current,
            "engineInstalled": false,
            "asrPackId": suite.string(forKey: "asrPackId") ?? "",
            "asrReady": false,
            "micGranted": AVCaptureDevice.authorizationStatus(for: .audio) == .authorized,
            "presenceLevel": suite.object(forKey: "presenceLevel") as? Int ?? 50,
            "title": suite.string(forKey: "title") ?? "",
            "holdLabel": suite.string(forKey: "holdLabel") ?? "",
            "readyHint": suite.string(forKey: "readyHint") ?? "",
            "claimedAppId": claimed,
            "currentKeyboardAppId": currentApp,
            "keyboardApps": apps,
            "hasKeyboard": hasKeyboard,
            "inputViewActive": inputViewActive,
            "secret": secret,
            "inputType": 0,
            "keyboardHeightPx": suite.object(forKey: "keyboardHeightPx") as? Int ?? 280,
            "secretPad": suite.object(forKey: "secretPad") as? Bool ?? true,
            "keySound": suite.object(forKey: "keySound") as? Bool ?? true,
            "keyHaptics": suite.object(forKey: "keyHaptics") as? Bool ?? true,
        ]
    }

    static func set(_ key: String, _ value: Any?) {
        suite.set(value, forKey: key)
        suite.synchronize()
    }
}
