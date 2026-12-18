import Foundation

/// Caller-side file handles. The peer still returns base64; this cache is what the page fetches.
public enum DeliveryCache {
  public static let inlineMax = 48 * 1024
  public static let maxFiles = 32
  public static let maxBytes = 64 * 1024 * 1024
  public static let handlePrefix = "sepzok://appassets.sepzok.runtime/delivery/"
  public static var rootOverride: URL?

  public static func root() -> URL {
    if let rootOverride { return rootOverride }
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    return base.appendingPathComponent("sepzok-delivery", isDirectory: true)
  }

  public static func clear() {
    try? FileManager.default.removeItem(at: root())
  }

  public static func write(base64: String, contentType: String) -> String? {
    guard let data = Data(base64Encoded: base64) else { return nil }
    let id = UUID().uuidString.replacingOccurrences(of: "-", with: "")
    let dir = root()
    do {
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      try data.write(to: dir.appendingPathComponent(id))
      try contentType.write(to: dir.appendingPathComponent(id + ".type"), atomically: true, encoding: .utf8)
    } catch {
      return nil
    }
    evict(dir)
    return id
  }

  public static func resolve(id: String) -> URL? {
    guard id.range(of: "^[A-Za-z0-9]+$", options: .regularExpression) != nil else { return nil }
    let dir = root().standardizedFileURL
    let target = dir.appendingPathComponent(id).standardizedFileURL
    guard target.path.hasPrefix(dir.path + "/") else { return nil }
    guard FileManager.default.fileExists(atPath: target.path) else { return nil }
    return target
  }

  public static func contentType(id: String) -> String {
    let meta = root().appendingPathComponent(id + ".type")
    let text = (try? String(contentsOf: meta, encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines)
    return (text?.isEmpty == false) ? text! : "application/octet-stream"
  }

  public static func spill(slot: String, res: [String: Any]) -> [String: Any] {
    guard let row = CapabilityRegistry.rows.first(where: { $0.id == slot }) else { return res }
    var out = res
    guard var body = out["body"] as? [String: Any] else { return res }
    for field in row.blobFields {
      guard let raw = body[field.field] as? String, raw.count > inlineMax else { continue }
      guard let id = write(base64: raw, contentType: field.contentType) else { continue }
      body.removeValue(forKey: field.field)
      body["deliveryHandle"] = handlePrefix + id
      body["deliveryContentType"] = field.contentType
    }
    out["body"] = body
    return out
  }

  private static func evict(_ dir: URL) {
    let fm = FileManager.default
    guard let names = try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey])
    else { return }
    var files = names.filter { !$0.lastPathComponent.hasSuffix(".type") }
    files.sort { a, b in
      let da = (try? a.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
      let db = (try? b.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
      return da < db
    }
    var total = files.reduce(0) { sum, url in
      sum + ((try? fm.attributesOfItem(atPath: url.path)[.size] as? NSNumber)?.intValue ?? 0)
    }
    while files.count > maxFiles || total > maxBytes {
      if files.isEmpty { break }
      let oldest = files.removeFirst()
      let size = (try? fm.attributesOfItem(atPath: oldest.path)[.size] as? NSNumber)?.intValue ?? 0
      total -= size
      try? fm.removeItem(at: oldest)
      try? fm.removeItem(at: dir.appendingPathComponent(oldest.lastPathComponent + ".type"))
    }
  }
}
