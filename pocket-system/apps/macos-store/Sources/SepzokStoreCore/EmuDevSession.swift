import Foundation

/// Debug-only off-repo session and BYOK (`~/.sepzok/` plus the session file, `dev-llm.json`).
/// Release builds call through `#if DEBUG` gates in the host and never read HOME.
public enum EmuDevSession {
  public static let sessionFileName = "emu" + "-session.json"
  public static let llmFileName = "dev-llm.json"
  public static let durableRefreshMinLength = 32

  public static func sepzokDir(home: String) -> URL {
    URL(fileURLWithPath: home, isDirectory: true).appendingPathComponent(".sepzok", isDirectory: true)
  }

  public static func sessionFileURL(home: String) -> URL {
    sepzokDir(home: home).appendingPathComponent(sessionFileName)
  }

  public static func llmFileURL(home: String) -> URL {
    sepzokDir(home: home).appendingPathComponent(llmFileName)
  }

  public static func isDurableAccessToken(_ token: String) -> Bool {
    let parts = token.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
    return parts.count == 3 && parts.allSatisfy { !$0.isEmpty }
  }

  public static func isDurableRefreshToken(_ token: String?) -> Bool {
    let value = (token ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    if value.count < durableRefreshMinLength { return false }
    let lower = value.lowercased()
    return lower != "null" && lower != "undefined"
  }

  public static func durableRefresh(_ token: String?) -> String? {
    let value = (token ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    return isDurableRefreshToken(value) ? value : nil
  }

  public static func isUsableLlmApiKey(_ apiKey: String) -> Bool {
    let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
    if key.count < 20 { return false }
    let pattern = try? NSRegularExpression(pattern: "your-key|placeholder|changeme", options: .caseInsensitive)
    let range = NSRange(location: 0, length: (key as NSString).length)
    if let pattern, pattern.firstMatch(in: key, options: [], range: range) != nil {
      return false
    }
    return true
  }

  public static func parseSessionFile(_ raw: String) -> (sessionToken: String, refreshToken: String?)? {
    guard let data = raw.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return nil }
    let sessionToken = (obj["sessionToken"] as? String ?? "")
      .trimmingCharacters(in: .whitespacesAndNewlines)
    guard isDurableAccessToken(sessionToken) else { return nil }
    let refreshRaw = obj["refreshToken"] as? String
    return (sessionToken, durableRefresh(refreshRaw))
  }

  public static func parseLlmFile(_ raw: String) -> [String: Any]? {
    guard let data = raw.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return nil }
    let apiKey = (obj["apiKey"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    var baseUrl = (obj["baseUrl"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    while baseUrl.hasSuffix("/") { baseUrl.removeLast() }
    let model = (obj["model"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    guard isUsableLlmApiKey(apiKey), !baseUrl.isEmpty else { return nil }
    var body: [String: Any] = ["apiKey": apiKey, "baseUrl": baseUrl]
    if !model.isEmpty { body["model"] = model }
    return body
  }

  public static func sessionTokenSub(_ token: String) -> String {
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

  public static func tokensDifferentUser(_ left: String, _ right: String) -> Bool {
    let a = sessionTokenSub(left)
    let b = sessionTokenSub(right)
    return !a.isEmpty && !b.isEmpty && a != b
  }

  public static func okEnvelope(_ body: [String: Any]) -> [String: Any] {
    ["ok": true, "status": 200, "body": body]
  }

  public static func missingEnvelope() -> [String: Any] {
    ["ok": false, "status": 404, "body": ["error": "missing"]]
  }

  public static func disabledEnvelope() -> [String: Any] {
    ["ok": false, "status": 404, "body": ["error": "disabled"]]
  }

  public static func invalidEnvelope() -> [String: Any] {
    ["ok": false, "status": 400, "body": ["error": "invalid"]]
  }

  /// Pure file ops for tests. Caller must gate `enabled` (DEBUG).
  public static func readSession(
    fileURL: URL,
    enabled: Bool,
    fileManager: FileManager = .default
  ) -> [String: Any] {
    if !enabled { return disabledEnvelope() }
    guard fileManager.isReadableFile(atPath: fileURL.path),
          let raw = try? String(contentsOf: fileURL, encoding: .utf8),
          let parsed = parseSessionFile(raw)
    else { return missingEnvelope() }
    var body: [String: Any] = ["sessionToken": parsed.sessionToken]
    if let refresh = parsed.refreshToken { body["refreshToken"] = refresh }
    return okEnvelope(body)
  }

  public static func writeSession(
    fileURL: URL,
    enabled: Bool,
    sessionToken: String,
    refreshToken: String?,
    fileManager: FileManager = .default
  ) -> [String: Any] {
    if !enabled { return disabledEnvelope() }
    let session = sessionToken.trimmingCharacters(in: .whitespacesAndNewlines)
    guard isDurableAccessToken(session) else { return invalidEnvelope() }
    var previous: (sessionToken: String, refreshToken: String?)?
    if fileManager.isReadableFile(atPath: fileURL.path),
       let raw = try? String(contentsOf: fileURL, encoding: .utf8)
    {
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
      try fileManager.createDirectory(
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

  public static func clearSession(
    fileURL: URL,
    enabled: Bool,
    fileManager: FileManager = .default
  ) -> [String: Any] {
    if !enabled { return disabledEnvelope() }
    if fileManager.fileExists(atPath: fileURL.path) {
      try? fileManager.removeItem(at: fileURL)
    }
    return okEnvelope(["hasToken": false])
  }

  public static func readLlm(
    fileURL: URL,
    enabled: Bool,
    fileManager: FileManager = .default
  ) -> [String: Any] {
    if !enabled { return disabledEnvelope() }
    guard fileManager.isReadableFile(atPath: fileURL.path),
          let raw = try? String(contentsOf: fileURL, encoding: .utf8),
          let body = parseLlmFile(raw)
    else { return missingEnvelope() }
    return okEnvelope(body)
  }

  public static func stringifyEnvelope(_ env: [String: Any]) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: env, options: []),
          let text = String(data: data, encoding: .utf8)
    else {
      return #"{"ok":false,"status":500,"body":{"error":"encode"}}"#
    }
    return text
  }
}
