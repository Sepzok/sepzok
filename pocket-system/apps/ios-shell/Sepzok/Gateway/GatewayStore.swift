import Foundation

final class GatewayStore {
    static let credentialsService = "com.sepzok.app.credentials"
    static let sessionService = "com.sepzok.app.session"

    private let dir: URL
    private let configFile: URL
    private let auditFile: URL

    private(set) var configCorrupt = false
    private(set) var credentialsCorrupt = false
    private(set) var config: GatewayConfig
    private(set) var credentials: [String: Credential]
    private(set) var hostSessionSecret: String

    func mutateConfig(_ block: (inout GatewayConfig) throws -> Void) throws {
        try block(&config)
        try saveConfig()
    }

    init() {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let fm = FileManager.default
        let newDir = appSupport.appendingPathComponent("sepzok-gateway", isDirectory: true)
        let oldDir = appSupport.appendingPathComponent("pocket-gateway", isDirectory: true)
        if fm.fileExists(atPath: newDir.path) {
            dir = newDir
        } else if fm.fileExists(atPath: oldDir.path) {
            dir = oldDir
        } else {
            dir = newDir
            try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        }
        configFile = dir.appendingPathComponent("config.json")
        auditFile = dir.appendingPathComponent("audit.jsonl")
        config = GatewayJson.defaultConfig()
        credentials = [:]
        hostSessionSecret = ""
        config = loadConfig()
        credentials = loadCredentials()
        hostSessionSecret = loadOrCreateSessionSecret()
    }

    func reload() {
        config = loadConfig()
        credentials = loadCredentials()
        hostSessionSecret = loadOrCreateSessionSecret()
    }

    func saveConfig() throws {
        if configCorrupt {
            throw NSError(domain: "GatewayStore", code: 1, userInfo: [NSLocalizedDescriptionKey: "网关配置损坏，请先重置配置"])
        }
        try GatewayJson.configToStorage(config).write(to: configFile, atomically: true, encoding: .utf8)
    }

    func saveCredentials() throws {
        if credentialsCorrupt {
            throw NSError(domain: "GatewayStore", code: 2, userInfo: [NSLocalizedDescriptionKey: "网关凭证损坏，请先重置凭证"])
        }
        let text = GatewayJson.credentialsToStorage(credentials)
        guard KeychainHelper.writeString(service: Self.credentialsService, value: text) else {
            throw NSError(domain: "GatewayStore", code: 3, userInfo: [NSLocalizedDescriptionKey: "Keychain 写入失败"])
        }
    }

    func upsertCredential(_ ref: String, credential: Credential) throws {
        credentials[ref] = credential
        try saveCredentials()
    }

    func resetCorruptConfig() throws {
        let cfg = GatewayJson.defaultConfig()
        config = cfg
        configCorrupt = false
        try GatewayJson.configToStorage(cfg).write(to: configFile, atomically: true, encoding: .utf8)
    }

    func resetCorruptCredentials() throws {
        credentials = [:]
        credentialsCorrupt = false
        guard KeychainHelper.writeString(service: Self.credentialsService, value: "{}\n") else {
            throw NSError(domain: "GatewayStore", code: 3, userInfo: [NSLocalizedDescriptionKey: "Keychain 写入失败"])
        }
    }

    func appendAuditLine(_ line: String) {
        guard let handle = try? FileHandle(forWritingTo: auditFile) else {
            try? (line + "\n").write(to: auditFile, atomically: true, encoding: .utf8)
            return
        }
        handle.seekToEndOfFile()
        if let data = (line + "\n").data(using: .utf8) {
            handle.write(data)
        }
        try? handle.close()
    }

    func readAuditRaw() -> String {
        (try? String(contentsOf: auditFile, encoding: .utf8)) ?? ""
    }

    static func randomHex(_ bytes: Int) -> String {
        var buf = [UInt8](repeating: 0, count: bytes)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes, &buf)
        return buf.map { String(format: "%02x", $0) }.joined()
    }

    private func loadConfig() -> GatewayConfig {
        guard FileManager.default.fileExists(atPath: configFile.path) else {
            let cfg = GatewayJson.defaultConfig()
            try? GatewayJson.configToStorage(cfg).write(to: configFile, atomically: true, encoding: .utf8)
            configCorrupt = false
            return cfg
        }
        do {
            let text = try String(contentsOf: configFile, encoding: .utf8)
            var cfg = GatewayJson.parseConfig(text)
            GatewayJson.ensureBuiltins(&cfg)
            configCorrupt = false
            return cfg
        } catch {
            configCorrupt = true
            return GatewayJson.defaultConfig()
        }
    }

    private func readKeychainString(service: String, legacy: String) -> String? {
        if let text = KeychainHelper.readString(service: service) {
            return text
        }
        if legacy.isEmpty { return nil }
        if let text = KeychainHelper.readString(service: legacy) {
            _ = KeychainHelper.writeString(service: service, value: text)
            return text
        }
        return nil
    }

    private func loadCredentials() -> [String: Credential] {
        guard let text = readKeychainString(
            service: Self.credentialsService,
            legacy: ChannelBoot.keychainCredentialsLegacy
        ) else {
            _ = KeychainHelper.writeString(service: Self.credentialsService, value: "{}\n")
            credentialsCorrupt = false
            return [:]
        }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty || trimmed == "{}" {
            credentialsCorrupt = false
            return [:]
        }
        // parseCredentials itself does not throw; detect corrupt JSON here (fail-closed).
        guard let data = trimmed.data(using: .utf8),
              (try? JSONSerialization.jsonObject(with: data)) is [String: Any] else {
            credentialsCorrupt = true
            return [:]
        }
        credentialsCorrupt = false
        return GatewayJson.parseCredentials(text)
    }

    private func loadOrCreateSessionSecret() -> String {
        if let text = readKeychainString(
            service: Self.sessionService,
            legacy: ChannelBoot.keychainSessionLegacy
        ),
           let obj = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
           let secret = obj["hostSessionSecret"] as? String, !secret.isEmpty {
            return secret
        }
        let secret = Self.randomHex(32)
        let payload: [String: Any] = [
            "hostSessionSecret": secret,
            "createdAt": Int(Date().timeIntervalSince1970 * 1000),
        ]
        let text = PocketJSON.stringify(payload, pretty: true) + "\n"
        _ = KeychainHelper.writeString(service: Self.sessionService, value: text)
        return secret
    }
}
