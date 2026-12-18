import Foundation

/// Open App LAN discovery beacon — anonymous_id + short_code (never display_name).
public enum OapBeacon {
  public static let group = "239.255.77.77"
  public static let port: UInt16 = 48777

  public struct Beacon: Equatable, Sendable {
    public var origin: String
    public var anonymousId: String
    /// Sender-displayed code when present on the wire.
    public var shortCode: String
    public init(origin: String, anonymousId: String = "", shortCode: String = "") {
      self.origin = origin
      self.anonymousId = anonymousId
      self.shortCode = shortCode
    }
  }

  public static func isWireShortCode(_ code: String) -> Bool {
    let c = code.trimmingCharacters(in: .whitespacesAndNewlines)
    guard c.count == 4 else { return false }
    let allowed = CharacterSet(charactersIn: "23456789ABCDEFGHJKLMNPQRSTUVWXYZ")
    return c.unicodeScalars.allSatisfy { allowed.contains($0) }
  }

  public static func encode(origin: String, anonymousId: String) throws -> Data {
    var cleaned = origin.trimmingCharacters(in: .whitespacesAndNewlines)
    while cleaned.hasSuffix("/") { cleaned.removeLast() }
    let anon = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    precondition(!anon.isEmpty, "anonymous_id required")
    let code = shortCode(anonymousId: anon)
    let obj: [String: Any] = [
      "protocol": "open-app",
      "version": 1,
      "origin": cleaned,
      "anonymous_id": anon,
      "short_code": code,
    ]
    return try JSONSerialization.data(withJSONObject: obj, options: [])
  }

  public static func parse(_ data: Data) -> Beacon? {
    guard
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      obj["protocol"] as? String == "open-app",
      (obj["version"] as? Int) == 1 || (obj["version"] as? NSNumber)?.intValue == 1,
      var origin = obj["origin"] as? String
    else { return nil }
    origin = origin.trimmingCharacters(in: .whitespacesAndNewlines)
    while origin.hasSuffix("/") { origin.removeLast() }
    guard origin.hasPrefix("http://") || origin.hasPrefix("https://") else { return nil }
    var anon = (obj["anonymous_id"] as? String)?
      .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    if anon.isEmpty {
      anon = legacyAnonymousId(origin: origin)
    }
    let wire = (obj["short_code"] as? String)?
      .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    let code = isWireShortCode(wire) ? wire : shortCode(anonymousId: anon)
    return Beacon(origin: origin, anonymousId: anon, shortCode: code)
  }

  public static func parse(_ text: String) -> Beacon? {
    parse(Data(text.utf8))
  }

  /// FNV-1a 32-bit — same as TypeScript anonymousLabel / Android OpenAppOapBeacon.
  public static func fnv1a32(_ text: String) -> UInt32 {
    var h: UInt32 = 2_166_136_261
    for u in text.utf8 {
      h ^= UInt32(u)
      h &*= 16_777_619
    }
    return h
  }

  /// Missing anonymous_id seed — must match TS / Android (not Swift hashValue).
  public static func legacyAnonymousId(origin: String) -> String {
    var o = origin.trimmingCharacters(in: .whitespacesAndNewlines)
    while o.hasSuffix("/") { o.removeLast() }
    if o.isEmpty { return "legacy_0" }
    return "legacy_" + String(fnv1a32(o), radix: 16)
  }

  /// Shared 4-char code (same algorithm as Android / TypeScript).
  public static func shortCode(anonymousId: String) -> String {
    let id = anonymousId.trimmingCharacters(in: .whitespacesAndNewlines)
    if id.isEmpty { return "----" }
    let alphabet = Array("23456789ABCDEFGHJKLMNPQRSTUVWXYZ")
    var n = fnv1a32(id)
    var out = ""
    for _ in 0..<4 {
      out.append(alphabet[Int(n % UInt32(alphabet.count))])
      n /= UInt32(alphabet.count)
    }
    return out
  }
}
