import Foundation

/// Channel boot values baked by the Apple generator. The page keys stay
/// `window.__sepzokRegion` and `window.__sepzokShipping`.
enum ChannelBoot {
    static let openGatewayQueue = "app.sepzok.ios.gateway.stream"
    static let openKeychainSecure = "app.sepzok.ios.secure"

    private static func baked(_ key: String) -> String? {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: key) as? String else {
            return nil
        }
        let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if value.isEmpty || value.hasPrefix("$(") { return nil }
        return value
    }

    private static func value(envKey: String, plistKey: String) -> String {
        if let env = ProcessInfo.processInfo.environment[envKey] {
            let trimmed = env.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty { return trimmed }
        }
        return baked(plistKey) ?? ""
    }

    static var channelId: String {
        value(envKey: "SEPZOK_CHANNEL_ID", plistKey: "SepzokChannelId")
    }

    static var pageRegion: String {
        value(envKey: "SEPZOK_PAGE_REGION", plistKey: "SepzokPageRegion")
    }

    static var legalPack: String {
        value(envKey: "SEPZOK_LEGAL_PACK", plistKey: "SepzokLegalPack")
    }

    static var capabilities: Set<String> {
        let raw = value(envKey: "SEPZOK_CAPABILITIES", plistKey: "SepzokCapabilities")
        if raw.isEmpty { return [] }
        return Set(raw.split(whereSeparator: { $0.isWhitespace }).map(String.init))
    }

    static func hasCapability(_ id: String) -> Bool {
        capabilities.contains(id)
    }

    static var appGroup: String {
        value(envKey: "SEPZOK_APP_GROUP", plistKey: "SepzokAppGroup")
    }

    static var keychainSecure: String {
        let baked = value(envKey: "SEPZOK_KEYCHAIN_SECURE", plistKey: "SepzokKeychainSecure")
        return baked.isEmpty ? openKeychainSecure : baked
    }

    /// Previous-generation credential service. Empty on an open channel.
    static var keychainCredentialsLegacy: String {
        value(envKey: "SEPZOK_KEYCHAIN_CREDENTIALS_LEGACY", plistKey: "SepzokKeychainCredentialsLegacy")
    }

    /// Previous-generation session service. Empty on an open channel.
    static var keychainSessionLegacy: String {
        value(envKey: "SEPZOK_KEYCHAIN_SESSION_LEGACY", plistKey: "SepzokKeychainSessionLegacy")
    }

    static var gatewayQueue: String {
        let baked = value(envKey: "SEPZOK_GATEWAY_QUEUE", plistKey: "SepzokGatewayQueue")
        return baked.isEmpty ? openGatewayQueue : baked
    }

    static func bootInjection() -> String {
        let pid = jsSingle(channelId)
        let reg = jsSingle(pageRegion)
        let legal = jsSingle(legalPack)
        let caps = capabilities.sorted().map { "'\(jsSingle($0))'" }.joined(separator: ",")
        return """
        window.__sepzokRegion = '\(reg)';
        window.__sepzokShipping = { profileId: '\(pid)', region: '\(reg)', legalPack: '\(legal)', capabilities: [\(caps)] };
        """
    }

    private static func jsSingle(_ value: String) -> String {
        value.replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "'", with: "\\'")
    }
}

/// Presence of merged Info.plist privacy keys. Absent keys must not trigger OS prompts.
enum PlistPrivacy {
    static func has(_ key: String) -> Bool {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: key) as? String else { return false }
        return !raw.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    static var camera: Bool { has("NSCameraUsageDescription") }
    static var microphone: Bool { has("NSMicrophoneUsageDescription") }
    static var motion: Bool { has("NSMotionUsageDescription") }
    static var photoRead: Bool { has("NSPhotoLibraryUsageDescription") }
    static var photoAdd: Bool { has("NSPhotoLibraryAddUsageDescription") }
    static var localNetwork: Bool { has("NSLocalNetworkUsageDescription") }
    static var bluetooth: Bool { has("NSBluetoothAlwaysUsageDescription") }
}
