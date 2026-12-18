import Foundation
#if canImport(Darwin)
import Darwin
#endif

/// Desk product identity: shared with Vite/DSH headless (`SEPZOK_PREFS_SUITE`).
public enum ReplicaOwnerAdopt {
  public static let productPrefsSuite = "sepzok.store.headless.product"
  public static let metaFileName = "replica-owner.json"
  public static let lockFileName = "replica-owner.lock"

  public static func metaURL(dataRoot: URL) -> URL {
    dataRoot.appendingPathComponent(metaFileName)
  }

  public static func lockURL(dataRoot: URL) -> URL {
    dataRoot.appendingPathComponent(lockFileName)
  }

  public static func readMeta(dataRoot: URL) -> [String: Any]? {
    let url = metaURL(dataRoot: dataRoot)
    guard let data = try? Data(contentsOf: url),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return nil }
    return obj
  }

  /// Snapshot of fields that must not change when native adopts a live control port.
  public static func identitySnapshot(_ meta: [String: Any]) -> [String: String] {
    [
      "control": string(meta["control"]),
      "owner_token": string(meta["owner_token"]),
      "origin": string(meta["origin"]),
      "anonymous_id": string(meta["anonymous_id"]),
    ]
  }

  public static func controlBase(from meta: [String: Any]?) -> String? {
    let raw = string(meta?["control"]).trimmingCharacters(in: .whitespacesAndNewlines)
    return raw.isEmpty ? nil : raw
  }

  /// GET /control/status on loopback — true when another owner is live.
  public static func controlAlive(_ controlBase: String) -> Bool {
    let base = controlBase.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    guard let url = URL(string: base + "/control/status") else { return false }
    var req = URLRequest(url: url)
    req.httpMethod = "GET"
    req.timeoutInterval = 2
    let sem = DispatchSemaphore(value: 0)
    var ok = false
    URLSession.shared.dataTask(with: req) { data, resp, _ in
      defer { sem.signal() }
      let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
      guard (200...299).contains(status),
            let data,
            let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      else { return }
      if let flag = obj["ok"] as? Bool, flag == false { return }
      ok = true
    }.resume()
    _ = sem.wait(timeout: .now() + 3)
    return ok
  }

  /// If lock file exists and its pid is gone, delete the file only (never signal).
  @discardableResult
  public static func reclaimDeadLock(_ url: URL) -> Bool {
    guard FileManager.default.fileExists(atPath: url.path) else { return false }
    guard let text = try? String(contentsOf: url, encoding: .utf8) else { return false }
    let pidStr = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let pid = Int32(pidStr), pid > 1 else { return false }
    #if canImport(Darwin)
    if kill(pid, 0) == 0 { return false }
    #endif
    try? FileManager.default.removeItem(at: url)
    return true
  }

  /// O_CREAT|O_EXCL claim. Dead pid → delete lock once and retry.
  public static func tryClaimOwnerLock(_ url: URL) -> Bool {
    if claimOnce(url) { return true }
    if reclaimDeadLock(url) {
      return claimOnce(url)
    }
    return false
  }

  private static func claimOnce(_ url: URL) -> Bool {
    #if canImport(Darwin)
    let path = url.path
    let fd = open(path, O_WRONLY | O_CREAT | O_EXCL, 0o644)
    if fd >= 0 {
      let pid = "\(ProcessInfo.processInfo.processIdentifier)\n"
      _ = pid.withCString { ptr in write(fd, ptr, strlen(ptr)) }
      close(fd)
      return true
    }
    return false
    #else
    return false
    #endif
  }

  private static func string(_ any: Any?) -> String {
    (any as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
  }
}
