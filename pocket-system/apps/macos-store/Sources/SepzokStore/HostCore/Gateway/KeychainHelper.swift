import Foundation

/// Host secret bag for Mac. File-backed only — never calls SecItem, so unsigned
/// `swift run` builds never show a Keychain authorization sheet or hang the UI.
public enum KeychainHelper {
  private static let rootName = "sepzok-keyvault"

  private static var rootDir: URL {
    let base =
      FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    let dir = base.appendingPathComponent(rootName, isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  private static func fileURL(service: String, account: String) -> URL? {
    let svc = sanitize(service)
    let acct = sanitize(account)
    guard !svc.isEmpty, !acct.isEmpty else { return nil }
    let dir = rootDir.appendingPathComponent(svc, isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir.appendingPathComponent(acct, isDirectory: false)
  }

  private static func sanitize(_ raw: String) -> String {
    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty || trimmed.contains("..") || trimmed.contains("/") || trimmed.contains("\\") {
      return ""
    }
    // Keep a stable, filesystem-safe token (keys may contain dots / colons).
    return trimmed
      .replacingOccurrences(of: ":", with: "_")
      .replacingOccurrences(of: "/", with: "_")
  }

  static func read(service: String, account: String = "default") -> Data? {
    guard let url = fileURL(service: service, account: account),
          FileManager.default.fileExists(atPath: url.path)
    else { return nil }
    return try? Data(contentsOf: url)
  }

  static func readString(service: String, account: String = "default") -> String? {
    guard let data = read(service: service, account: account) else { return nil }
    return String(data: data, encoding: .utf8)
  }

  @discardableResult
  public static func write(service: String, account: String = "default", data: Data) -> Bool {
    guard let url = fileURL(service: service, account: account) else { return false }
    do {
      try data.write(to: url, options: .atomic)
      return true
    } catch {
      return false
    }
  }

  @discardableResult
  static func writeString(service: String, account: String = "default", value: String) -> Bool {
    write(service: service, account: account, data: Data(value.utf8))
  }

  @discardableResult
  static func delete(service: String, account: String = "default") -> Bool {
    guard let url = fileURL(service: service, account: account) else { return true }
    if !FileManager.default.fileExists(atPath: url.path) { return true }
    do {
      try FileManager.default.removeItem(at: url)
      return true
    } catch {
      return false
    }
  }
}
