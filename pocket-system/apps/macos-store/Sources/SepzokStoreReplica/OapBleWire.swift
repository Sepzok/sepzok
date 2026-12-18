import Foundation

/// BLE rendezvous wire for OAP linked discovery / pair (no display_name, no package body).
public enum OapBleWire {
  public static let serviceUUID = "A8F0C2B1-5E4D-4A3B-9C8D-7E6F5A4B3C2D"
  public static let identityCharUUID = "A8F0C2B1-5E4D-4A3B-9C8D-7E6F5A4B3C2E"
  public static let pairCharUUID = "A8F0C2B1-5E4D-4A3B-9C8D-7E6F5A4B3C2F"

  public struct Identity: Equatable, Sendable {
    public var anonymousId: String
    public var shortCode: String
    public var lanOrigins: [String]

    public init(anonymousId: String, shortCode: String, lanOrigins: [String]) {
      self.anonymousId = anonymousId
      self.shortCode = shortCode
      self.lanOrigins = lanOrigins
    }
  }

  public struct PairOffer: Equatable, Sendable {
    public var offerId: String
    public var pairCode: String
    public var fromOrigin: String
    public var anonymousId: String
    public var shortCode: String

    public init(
      offerId: String,
      pairCode: String,
      fromOrigin: String,
      anonymousId: String,
      shortCode: String
    ) {
      self.offerId = offerId
      self.pairCode = pairCode
      self.fromOrigin = fromOrigin
      self.anonymousId = anonymousId
      self.shortCode = shortCode
    }
  }

  public struct PairAccept: Equatable, Sendable {
    public var offerId: String
    public var peerToken: String
    public var fromOrigin: String
    public var anonymousId: String
    public var shortCode: String
    public var autoConnect: Bool

    public init(
      offerId: String,
      peerToken: String,
      fromOrigin: String,
      anonymousId: String,
      shortCode: String,
      autoConnect: Bool
    ) {
      self.offerId = offerId
      self.peerToken = peerToken
      self.fromOrigin = fromOrigin
      self.anonymousId = anonymousId
      self.shortCode = shortCode
      self.autoConnect = autoConnect
    }
  }

  public static func encodeIdentity(_ id: Identity) throws -> Data {
    try encode([
      "v": 1,
      "kind": "identity",
      "anonymous_id": id.anonymousId,
      "short_code": id.shortCode,
      "lan_origins": id.lanOrigins,
    ])
  }

  public static func decodeIdentity(_ data: Data) throws -> Identity {
    let obj = try decodeObject(data)
    try assertNoForbiddenKeys(obj)
    guard (obj["kind"] as? String) == "identity" else {
      throw ReplicaError.message("ble identity kind")
    }
    let anon = string(obj["anonymous_id"])
    let code = string(obj["short_code"])
    let origins = stringList(obj["lan_origins"])
    guard !anon.isEmpty, OapBeacon.isWireShortCode(code) else {
      throw ReplicaError.message("ble identity fields")
    }
    return Identity(anonymousId: anon, shortCode: code, lanOrigins: origins)
  }

  public static func encodePairOffer(_ o: PairOffer) throws -> Data {
    try encode([
      "v": 1,
      "kind": "pair_offer",
      "offer_id": o.offerId,
      "pair_code": o.pairCode,
      "from_origin": o.fromOrigin,
      "anonymous_id": o.anonymousId,
      "short_code": o.shortCode,
    ])
  }

  public static func decodePairOffer(_ data: Data) throws -> PairOffer {
    let obj = try decodeObject(data)
    try assertNoForbiddenKeys(obj)
    guard (obj["kind"] as? String) == "pair_offer" else {
      throw ReplicaError.message("ble pair_offer kind")
    }
    let offerId = string(obj["offer_id"])
    let pairCode = string(obj["pair_code"])
    let fromOrigin = trimOrigin(string(obj["from_origin"]))
    let anon = string(obj["anonymous_id"])
    let code = string(obj["short_code"])
    guard !offerId.isEmpty, !pairCode.isEmpty, !fromOrigin.isEmpty, !anon.isEmpty else {
      throw ReplicaError.message("ble pair_offer fields")
    }
    return PairOffer(
      offerId: offerId,
      pairCode: pairCode,
      fromOrigin: fromOrigin,
      anonymousId: anon,
      shortCode: code
    )
  }

  public static func encodePairAccept(_ a: PairAccept) throws -> Data {
    try encode([
      "v": 1,
      "kind": "pair_accept",
      "offer_id": a.offerId,
      "peer_token": a.peerToken,
      "from_origin": a.fromOrigin,
      "anonymous_id": a.anonymousId,
      "short_code": a.shortCode,
      "auto_connect": a.autoConnect,
    ])
  }

  public static func decodePairAccept(_ data: Data) throws -> PairAccept {
    let obj = try decodeObject(data)
    try assertNoForbiddenKeys(obj)
    guard (obj["kind"] as? String) == "pair_accept" else {
      throw ReplicaError.message("ble pair_accept kind")
    }
    let offerId = string(obj["offer_id"])
    let token = string(obj["peer_token"])
    let fromOrigin = trimOrigin(string(obj["from_origin"]))
    let anon = string(obj["anonymous_id"])
    let code = string(obj["short_code"])
    let auto = obj["auto_connect"] as? Bool ?? true
    guard !offerId.isEmpty, !token.isEmpty, !fromOrigin.isEmpty, !anon.isEmpty else {
      throw ReplicaError.message("ble pair_accept fields")
    }
    return PairAccept(
      offerId: offerId,
      peerToken: token,
      fromOrigin: fromOrigin,
      anonymousId: anon,
      shortCode: code,
      autoConnect: auto
    )
  }

  public static func encodeOriginPush(anonymousId: String, shortCode: String, lanOrigins: [String])
    throws -> Data
  {
    try encode([
      "v": 1,
      "kind": "origin_push",
      "anonymous_id": anonymousId,
      "short_code": shortCode,
      "lan_origins": lanOrigins,
    ])
  }

  public static func decodeOriginPush(_ data: Data) throws -> Identity {
    let obj = try decodeObject(data)
    try assertNoForbiddenKeys(obj)
    guard (obj["kind"] as? String) == "origin_push" else {
      throw ReplicaError.message("ble origin_push kind")
    }
    let anon = string(obj["anonymous_id"])
    let code = string(obj["short_code"])
    let origins = stringList(obj["lan_origins"])
    guard !anon.isEmpty else { throw ReplicaError.message("ble origin_push fields") }
    return Identity(anonymousId: anon, shortCode: code, lanOrigins: origins)
  }

  public struct ShareLan: Equatable, Sendable {
    public var ssid: String
    public var password: String
    public var active: Bool

    public init(ssid: String, password: String, active: Bool) {
      self.ssid = ssid
      self.password = password
      self.active = active
    }
  }

  public static func encodeShareLan(_ s: ShareLan) throws -> Data {
    try encode([
      "v": 1,
      "kind": "share_lan",
      "ssid": s.ssid,
      "password": s.password,
      "active": s.active,
    ])
  }

  public static func decodeShareLan(_ data: Data) throws -> ShareLan {
    let obj = try decodeObject(data)
    try assertNoForbiddenKeys(obj)
    guard (obj["kind"] as? String) == "share_lan" else {
      throw ReplicaError.message("ble share_lan kind")
    }
    let ssid = string(obj["ssid"])
    let password = string(obj["password"])
    let active = obj["active"] as? Bool ?? true
    guard !ssid.isEmpty else { throw ReplicaError.message("ble share_lan fields") }
    return ShareLan(ssid: ssid, password: password, active: active)
  }

  public static func encodeAdvertShortCode(_ code: String) -> Data {
    Data(code.utf8.prefix(4))
  }

  public static func decodeAdvertShortCode(_ data: Data) -> String? {
    let s = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    return OapBeacon.isWireShortCode(s) ? s : nil
  }

  public static func assertNoForbiddenKeys(_ obj: [String: Any]) throws {
    let banned = ["display_name", "files", "package", "package_key", "annex", "storage"]
    for k in banned where obj[k] != nil {
      throw ReplicaError.message("ble forbids key \(k)")
    }
  }

  private static func encode(_ obj: [String: Any]) throws -> Data {
    try assertNoForbiddenKeys(obj)
    return try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
  }

  private static func decodeObject(_ data: Data) throws -> [String: Any] {
    let raw = try JSONSerialization.jsonObject(with: data)
    guard let obj = raw as? [String: Any] else {
      throw ReplicaError.message("ble json object")
    }
    return obj
  }

  private static func string(_ v: Any?) -> String {
    (v as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
  }

  private static func stringList(_ v: Any?) -> [String] {
    (v as? [Any] ?? []).compactMap {
      trimOrigin(($0 as? String) ?? "")
    }.filter { !$0.isEmpty }
  }

  private static func trimOrigin(_ s: String) -> String {
    s.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
  }
}
