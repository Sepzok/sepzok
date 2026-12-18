import Foundation

/// Simulator Debug only. Reads the off-repo session file copied into
/// Application Support by the device console.
/// Device and Release builds return `disabled` and do not touch the file.
enum EmuDevSession {
    static let sessionFileName = "dev-session.json"
    static let llmFileName = "dev-llm.json"
    static let durableRefreshMinLength = 32

    static var enabled: Bool {
        #if DEBUG && targetEnvironment(simulator)
        return true
        #else
        return false
        #endif
    }

    static func supportDirectory() -> URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    }

    static func sessionFileURL() -> URL {
        supportDirectory().appendingPathComponent(sessionFileName)
    }

    static func llmFileURL() -> URL {
        supportDirectory().appendingPathComponent(llmFileName)
    }

    static func isDurableAccessToken(_ token: String) -> Bool {
        let parts = token.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        return parts.count == 3 && parts.allSatisfy { !$0.isEmpty }
    }

    static func isDurableRefreshToken(_ token: String?) -> Bool {
        let value = (token ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if value.count < durableRefreshMinLength { return false }
        let lower = value.lowercased()
        return lower != "null" && lower != "undefined"
    }

    static func durableRefresh(_ token: String?) -> String? {
        let value = (token ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return isDurableRefreshToken(value) ? value : nil
    }

    static func parseSessionFile(_ raw: String) -> (sessionToken: String, refreshToken: String?)? {
        guard let data = raw.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return nil }
        let sessionToken = (obj["sessionToken"] as? String ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard isDurableAccessToken(sessionToken) else { return nil }
        return (sessionToken, durableRefresh(obj["refreshToken"] as? String))
    }

    static func sessionTokenSub(_ token: String) -> String {
        let parts = token.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        guard parts.count >= 2 else { return "" }
        var raw = parts[1]
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        let pad = (4 - raw.count % 4) % 4
        if pad > 0 { raw += String(repeating: "=", count: pad) }
        guard let data = Data(base64Encoded: raw),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return "" }
        if let sub = json["sub"] as? String, !sub.isEmpty { return sub }
        if let uid = json["uid"] as? String { return uid }
        return ""
    }

    static func tokensDifferentUser(_ left: String, _ right: String) -> Bool {
        let a = sessionTokenSub(left)
        let b = sessionTokenSub(right)
        return !a.isEmpty && !b.isEmpty && a != b
    }

    static func okEnvelope(_ body: [String: Any]) -> [String: Any] {
        ["ok": true, "status": 200, "body": body]
    }

    static func missingEnvelope() -> [String: Any] {
        ["ok": false, "status": 404, "body": ["error": "missing"]]
    }

    static func disabledEnvelope() -> [String: Any] {
        ["ok": false, "status": 404, "body": ["error": "disabled"]]
    }

    static func invalidEnvelope() -> [String: Any] {
        ["ok": false, "status": 400, "body": ["error": "invalid"]]
    }

    static func readSession(fileURL: URL, enabled: Bool) -> [String: Any] {
        if !enabled { return disabledEnvelope() }
        guard FileManager.default.isReadableFile(atPath: fileURL.path),
              let raw = try? String(contentsOf: fileURL, encoding: .utf8),
              let parsed = parseSessionFile(raw)
        else { return missingEnvelope() }
        var body: [String: Any] = ["sessionToken": parsed.sessionToken]
        if let refresh = parsed.refreshToken { body["refreshToken"] = refresh }
        return okEnvelope(body)
    }

    static func writeSession(
        fileURL: URL,
        enabled: Bool,
        sessionToken: String,
        refreshToken: String?
    ) -> [String: Any] {
        if !enabled { return disabledEnvelope() }
        let session = sessionToken.trimmingCharacters(in: .whitespacesAndNewlines)
        guard isDurableAccessToken(session) else { return invalidEnvelope() }
        var previous: (sessionToken: String, refreshToken: String?)?
        if FileManager.default.isReadableFile(atPath: fileURL.path),
           let raw = try? String(contentsOf: fileURL, encoding: .utf8) {
            previous = parseSessionFile(raw)
        }
        if let previous, tokensDifferentUser(previous.sessionToken, session) {
            return okEnvelope(["hasToken": true, "skipped": "different_user"])
        }
        var obj: [String: Any] = ["sessionToken": session]
        if let refresh = durableRefresh(refreshToken) ?? previous?.refreshToken {
            obj["refreshToken"] = refresh
        }
        do {
            try FileManager.default.createDirectory(
                at: fileURL.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            let data = try JSONSerialization.data(withJSONObject: obj, options: [])
            var text = String(data: data, encoding: .utf8) ?? "{}"
            text += "\n"
            try text.write(to: fileURL, atomically: true, encoding: .utf8)
            return okEnvelope(["hasToken": true])
        } catch {
            return missingEnvelope()
        }
    }

    static func clearSession(fileURL: URL, enabled: Bool) -> [String: Any] {
        if !enabled { return disabledEnvelope() }
        if FileManager.default.fileExists(atPath: fileURL.path) {
            try? FileManager.default.removeItem(at: fileURL)
        }
        return okEnvelope(["hasToken": false])
    }

    static func readLlm(fileURL: URL, enabled: Bool) -> [String: Any] {
        if !enabled { return disabledEnvelope() }
        guard FileManager.default.isReadableFile(atPath: fileURL.path),
              let raw = try? String(contentsOf: fileURL, encoding: .utf8),
              let data = raw.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return missingEnvelope() }
        let apiKey = (obj["apiKey"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        var baseUrl = (obj["baseUrl"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        while baseUrl.hasSuffix("/") { baseUrl.removeLast() }
        let model = (obj["model"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if apiKey.count < 20 || baseUrl.isEmpty { return missingEnvelope() }
        var body: [String: Any] = ["apiKey": apiKey, "baseUrl": baseUrl]
        if !model.isEmpty { body["model"] = model }
        return okEnvelope(body)
    }

    static func stringify(_ env: [String: Any]) -> String {
        PocketJSON.stringify(env)
    }

    static func rpc(method: String, bodyJson: String?) -> String {
        let on = enabled
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "get":
            return stringify(readSession(fileURL: sessionFileURL(), enabled: on))
        case "set":
            return stringify(
                writeSession(
                    fileURL: sessionFileURL(),
                    enabled: on,
                    sessionToken: (body["sessionToken"] as? String) ?? "",
                    refreshToken: body["refreshToken"] as? String
                )
            )
        case "clear":
            return stringify(clearSession(fileURL: sessionFileURL(), enabled: on))
        case "llm":
            return stringify(readLlm(fileURL: llmFileURL(), enabled: on))
        default:
            return ShellRpc.err(400, "缺少 method")
        }
    }
}
