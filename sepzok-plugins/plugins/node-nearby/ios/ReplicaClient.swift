import Foundation

public struct AlignResult: Equatable, Sendable {
  public var applied: Int
  public var exported: Int
  public init(applied: Int, exported: Int) {
    self.applied = applied
    self.exported = exported
  }
}

public enum ReplicaClient {
  /// TCP identity announce (no Bearer). Same fields as a UDP beacon.
  public static func postAnnounce(
    peerOrigin: String,
    origin: String,
    anonymousId: String,
    shortCode: String
  ) throws {
    let base = trimSlash(peerOrigin)
    _ = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/announce",
      bearer: nil,
      body: try jsonData([
        "origin": trimSlash(origin),
        "anonymous_id": anonymousId.trimmingCharacters(in: .whitespacesAndNewlines),
        "short_code": shortCode.trimmingCharacters(in: .whitespacesAndNewlines),
      ])
    )
  }

  /// Deliver a pair offer to the peer (no Bearer). Peer shows confirm UI.
  public static func postPairOffer(
    peerOrigin: String,
    offerId: String,
    fromOrigin: String,
    displayName: String,
    pairCode: String,
    anonymousId: String,
    shortCode: String
  ) throws {
    let base = trimSlash(peerOrigin)
    _ = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/pair-offers",
      bearer: nil,
      body: try jsonData([
        "offer_id": offerId,
        "from_origin": trimSlash(fromOrigin),
        "display_name": displayName,
        "pair_code": pairCode,
        "anonymous_id": anonymousId.trimmingCharacters(in: .whitespacesAndNewlines),
        "short_code": shortCode.trimmingCharacters(in: .whitespacesAndNewlines),
      ])
    )
  }

  public static func postMineClaim(
    peerOrigin: String,
    claimId: String,
    fromOrigin: String,
    fromDisplayName: String,
    fromDeviceId: String,
    fromAnonymousId: String,
    nameForTarget: String
  ) throws {
    let base = trimSlash(peerOrigin)
    _ = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/mine-claims",
      bearer: nil,
      body: try jsonData([
        "claim_id": claimId,
        "from_origin": trimSlash(fromOrigin),
        "from_display_name": fromDisplayName,
        "from_device_id": fromDeviceId,
        "from_anonymous_id": fromAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines),
        "name_for_target": nameForTarget,
      ])
    )
  }

  public static func postMineClaimAccept(
    initiatorOrigin: String,
    claimId: String,
    fromOrigin: String,
    fromDeviceId: String,
    fromDisplayName: String,
    fromAnonymousId: String
  ) throws {
    let base = trimSlash(initiatorOrigin)
    _ = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/mine-claims/\(claimId)/accept",
      bearer: nil,
      body: try jsonData([
        "from_origin": trimSlash(fromOrigin),
        "from_device_id": fromDeviceId,
        "from_display_name": fromDisplayName,
        "from_anonymous_id": fromAnonymousId.trimmingCharacters(in: .whitespacesAndNewlines),
      ])
    )
  }

  public static func postMineClaimReject(
    initiatorOrigin: String,
    claimId: String
  ) throws {
    let base = trimSlash(initiatorOrigin)
    _ = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/mine-claims/\(claimId)/reject",
      bearer: nil,
      body: try jsonData(["ok": true])
    )
  }

  /// Accepter calls initiator: send local owner token; receive peer owner token.
  public static func postPairAccept(
    initiatorOrigin: String,
    offerId: String,
    fromOrigin: String,
    ownerToken: String,
    anonymousId: String,
    shortCode: String
  ) throws -> (ownerToken: String, origin: String) {
    let base = trimSlash(initiatorOrigin)
    let res = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/pair-offers/\(offerId)/accept",
      bearer: nil,
      body: try jsonData([
        "from_origin": trimSlash(fromOrigin),
        "owner_token": ownerToken,
        "anonymous_id": anonymousId.trimmingCharacters(in: .whitespacesAndNewlines),
        "short_code": shortCode.trimmingCharacters(in: .whitespacesAndNewlines),
      ])
    )
    guard let tok = res["owner_token"] as? String, !tok.isEmpty else {
      throw ReplicaError.message("accept missing owner_token")
    }
    let origin = (res["origin"] as? String).map(trimSlash) ?? base
    return (tok, origin)
  }

  public static func fetchDisplayName(peerOrigin: String) throws -> String {
    let base = trimSlash(peerOrigin)
    let res = try httpJSON(method: "GET", url: "\(base)/v1", bearer: nil, body: nil)
    if let host = res["host"] as? [String: Any],
       let name = host["display_name"] as? String
    {
      return name.trimmingCharacters(in: .whitespacesAndNewlines)
    }
    return ""
  }

  public struct CatalogApp: Equatable, Sendable, Identifiable {
    public var packageKey: String
    public var name: String
    public var icon: [String: String]?
    public var id: String { packageKey }
    public init(
      packageKey: String,
      name: String,
      icon: [String: String]? = nil
    ) {
      self.packageKey = packageKey
      self.name = name
      self.icon = icon
    }
  }

  /// Paired peer catalog (Bearer = peer owner / bond token).
  public static func fetchCatalog(
    peerOrigin: String,
    peerOwnerToken: String
  ) throws -> [CatalogApp] {
    let base = trimSlash(peerOrigin)
    let res = try httpJSON(
      method: "GET",
      url: "\(base)/v1/replica/catalog",
      bearer: peerOwnerToken,
      body: nil
    )
    let data = res["data"] as? [[String: Any]] ?? []
    var out: [CatalogApp] = []
    for row in data {
      let pk = string(row["package_key"]).trimmingCharacters(in: .whitespacesAndNewlines)
      guard !pk.isEmpty else { continue }
      let name = string(row["name"]).trimmingCharacters(in: .whitespacesAndNewlines)
      var icon: [String: String]? = nil
      if let raw = row["icon"] as? [String: Any] {
        let id = string(raw["id"]).trimmingCharacters(in: .whitespacesAndNewlines)
        if !id.isEmpty {
          var map = ["kind": "catalog", "id": id]
          let color = string(raw["color"]).trimmingCharacters(in: .whitespacesAndNewlines)
          let background = string(raw["background"]).trimmingCharacters(in: .whitespacesAndNewlines)
          if !color.isEmpty { map["color"] = color }
          if !background.isEmpty { map["background"] = background }
          icon = map
        }
      }
      out.append(
        CatalogApp(packageKey: pk, name: name.isEmpty ? pk : name, icon: icon)
      )
    }
    return out
  }

  public static func fetchPackageJson(
    peerOrigin: String,
    peerOwnerToken: String,
    packageKey: String,
    includeLinkedStorage: Bool
  ) throws -> String {
    let base = trimSlash(peerOrigin)
    let enc =
      packageKey.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? packageKey
    var url = "\(base)/v1/replica/packages/\(enc)/export"
    if includeLinkedStorage { url += "?include_storage=1" }
    return try httpRaw(method: "GET", url: url, bearer: peerOwnerToken)
  }

  public static func pushPackageJson(
    peerOrigin: String,
    peerOwnerToken: String,
    packJson: String
  ) throws {
    let base = trimSlash(peerOrigin)
    guard let data = packJson.data(using: .utf8),
          let pack = try JSONSerialization.jsonObject(with: data) as? [String: Any]
    else {
      throw ReplicaError.message("invalid pack_json")
    }
    _ = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/import",
      bearer: peerOwnerToken,
      body: try jsonData(["packages": [pack]])
    )
  }

  /// Strip or keep only linked storage rows after a pull (local RPC + control adopt).
  public static func cleanPulledPackageJson(_ pack: String, includeStorage: Bool) -> String {
    guard
      let data = pack.data(using: .utf8),
      var obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return pack }
    if !includeStorage {
      obj.removeValue(forKey: "storage")
    } else if let arr = obj["storage"] as? [[String: Any]] {
      obj["storage"] = arr.filter { StorageSync.parse($0["sync"] as? String) == .linked }
    }
    guard
      let out = try? JSONSerialization.data(withJSONObject: obj),
      let text = String(data: out, encoding: .utf8)
    else { return pack }
    return text
  }

  public static func invokeAction(
    peerOrigin: String,
    peerOwnerToken: String,
    localOrigin: String,
    packageKey: String,
    action: String,
    payload: Any?
  ) throws {
    let base = trimSlash(peerOrigin)
    let pairToken = try mintPairToken(
      peerOrigin: peerOrigin,
      peerOwnerToken: peerOwnerToken,
      localOrigin: localOrigin
    )
    var body: [String: Any] = [
      "package_key": packageKey,
      "action": action,
    ]
    if let payload { body["payload"] = payload }
    _ = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/action",
      bearer: pairToken,
      body: try jsonData(body)
    )
  }

  /// Owner Bearer is not enough for mine mesh: peer HTTP treats owner as no peerOrigin.
  /// Mint an `rp_*` pair slot whose peer_origin is this device, then call host-*.
  public static func mintPairToken(
    peerOrigin: String,
    peerOwnerToken: String,
    localOrigin: String
  ) throws -> String {
    let base = trimSlash(peerOrigin)
    let pair = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/pairs",
      bearer: peerOwnerToken,
      body: try jsonData(["peer_origin": trimSlash(localOrigin)])
    )
    guard let pairToken = pair["token"] as? String, pairToken.hasPrefix("rp_") else {
      throw ReplicaError.message("pair token missing")
    }
    return pairToken
  }

  public static func fetchHostCapabilities(
    peerOrigin: String,
    peerOwnerToken: String,
    localOrigin: String
  ) throws -> [[String: Any]] {
    let base = trimSlash(peerOrigin)
    let pairToken = try mintPairToken(
      peerOrigin: peerOrigin,
      peerOwnerToken: peerOwnerToken,
      localOrigin: localOrigin
    )
    let page = try httpJSON(
      method: "GET",
      url: "\(base)/v1/replica/host-capabilities",
      bearer: pairToken,
      body: nil
    )
    return page["slots"] as? [[String: Any]] ?? []
  }

  public static func hostRpc(
    peerOrigin: String,
    peerOwnerToken: String,
    localOrigin: String,
    slot: String,
    method: String,
    body: [String: Any]
  ) throws -> [String: Any] {
    let base = trimSlash(peerOrigin)
    let pairToken = try mintPairToken(
      peerOrigin: peerOrigin,
      peerOwnerToken: peerOwnerToken,
      localOrigin: localOrigin
    )
    let req: [String: Any] = [
      "slot": slot,
      "method": method,
      "body": body,
    ]
    return try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/host-rpc",
      bearer: pairToken,
      body: try jsonData(req)
    )
  }

  public static func hostSession(
    peerOrigin: String,
    peerOwnerToken: String,
    localOrigin: String,
    body: [String: Any]
  ) throws -> [String: Any] {
    let base = trimSlash(peerOrigin)
    let pairToken = try mintPairToken(
      peerOrigin: peerOrigin,
      peerOwnerToken: peerOwnerToken,
      localOrigin: localOrigin
    )
    return try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/host-session",
      bearer: pairToken,
      body: try jsonData(body)
    )
  }

  public static func alignWithPeer(
    peerOrigin: String,
    peerOwnerToken: String,
    localOrigin: String,
    localRecords: [StorageRecord],
    applyRemote: ([StorageRecord]) -> Void
  ) throws -> AlignResult {
    let base = trimSlash(peerOrigin)
    let pairToken = try mintPairToken(
      peerOrigin: peerOrigin,
      peerOwnerToken: peerOwnerToken,
      localOrigin: localOrigin
    )
    var remote: [StorageRecord] = []
    var cursor: String?
    while true {
      var url = "\(base)/v1/replica/changes?limit=100"
      if let cursor { url += "&cursor=\(cursor)" }
      let page = try httpJSON(method: "GET", url: url, bearer: pairToken, body: nil)
      let data = page["data"] as? [[String: Any]] ?? []
      for item in data {
        guard item["collection"] as? String == "storage",
              let r = item["resource"] as? [String: Any]
        else { continue }
        remote.append(
          StorageRecord(
            packageKey: string(r["package_key"]),
            key: string(r["key"]),
            value: string(r["value"]),
            updatedAt: string(r["updated_at"]),
            deletedAt: r["deleted_at"] is NSNull ? nil : string(r["deleted_at"]).nilIfEmpty,
            sync: StorageSync.parse(string(r["sync"]))
          )
        )
      }
      if page["next_cursor"] is NSNull || page["next_cursor"] == nil { break }
      cursor = page["next_cursor"] as? String
      if cursor?.isEmpty != false { break }
    }
    var byId: [String: StorageRecord] = [:]
    for r in localRecords { byId[r.id] = r }
    var applied = 0
    for rem in remote where rem.sync == .linked {
      let (merged, _) = StorageRecords.merge(local: byId[rem.id], remote: rem)
      if byId[rem.id] != merged { applied += 1 }
      byId[rem.id] = merged
    }
    let merged = Array(byId.values)
    applyRemote(merged)
    let linked = StorageRecords.filterLinked(merged)
    let pushArr: [[String: Any]] = linked.map { r in
      [
        "package_key": r.packageKey,
        "key": r.key,
        "value": r.value,
        "updated_at": r.updatedAt,
        "deleted_at": r.deletedAt as Any? ?? NSNull(),
        "sync": r.sync.rawValue,
      ]
    }
    _ = try httpJSON(
      method: "POST",
      url: "\(base)/v1/replica/import",
      bearer: pairToken,
      body: try jsonData(["storage": pushArr])
    )
    return AlignResult(applied: applied, exported: linked.count)
  }

  private static func httpRaw(
    method: String,
    url: String,
    bearer: String?
  ) throws -> String {
    guard let u = URL(string: url) else { throw ReplicaError.message("bad url") }
    var req = URLRequest(url: u)
    req.httpMethod = method
    req.timeoutInterval = 30
    if let bearer, !bearer.isEmpty {
      req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
    }
    req.setValue(
      "application/vnd.open-app.package+json, application/vnd.open-app+json",
      forHTTPHeaderField: "Accept"
    )
    let sem = DispatchSemaphore(value: 0)
    var resultData: Data?
    var resultError: Error?
    var status = 0
    URLSession.shared.dataTask(with: req) { data, resp, err in
      resultData = data
      resultError = err
      status = (resp as? HTTPURLResponse)?.statusCode ?? 0
      sem.signal()
    }.resume()
    _ = sem.wait(timeout: .now() + 35)
    if let resultError { throw resultError }
    let text = String(data: resultData ?? Data(), encoding: .utf8) ?? ""
    guard (200...299).contains(status) else {
      throw ReplicaError.message("\(method) \(url) → \(status) \(text)")
    }
    return text
  }

  private static func httpJSON(
    method: String,
    url: String,
    bearer: String?,
    body: Data?
  ) throws -> [String: Any] {
    guard let u = URL(string: url) else { throw ReplicaError.message("bad url") }
    var req = URLRequest(url: u)
    req.httpMethod = method
    req.timeoutInterval = 15
    if let bearer, !bearer.isEmpty {
      req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
    }
    req.setValue("application/vnd.open-app+json", forHTTPHeaderField: "Accept")
    if let body {
      req.httpBody = body
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    }
    let sem = DispatchSemaphore(value: 0)
    var resultData: Data?
    var resultError: Error?
    var status = 0
    URLSession.shared.dataTask(with: req) { data, resp, err in
      resultData = data
      resultError = err
      status = (resp as? HTTPURLResponse)?.statusCode ?? 0
      sem.signal()
    }.resume()
    _ = sem.wait(timeout: .now() + 20)
    if let resultError { throw resultError }
    let text = String(data: resultData ?? Data(), encoding: .utf8) ?? ""
    guard (200...299).contains(status) else {
      throw ReplicaError.message("\(method) \(url) → \(status) \(text)")
    }
    if text.isEmpty { return [:] }
    guard let obj = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
    else { throw ReplicaError.message("invalid json") }
    return obj
  }

  private static func jsonData(_ obj: [String: Any]) throws -> Data {
    try JSONSerialization.data(withJSONObject: obj)
  }

  private static func trimSlash(_ s: String) -> String {
    var o = s.trimmingCharacters(in: .whitespacesAndNewlines)
    while o.hasSuffix("/") { o.removeLast() }
    return o
  }

  private static func string(_ any: Any?) -> String {
    if let s = any as? String { return s }
    return ""
  }
}

public enum ReplicaError: Error, LocalizedError {
  case message(String)
  public var errorDescription: String? {
    switch self {
    case .message(let m): return m
    }
  }
}

private extension String {
  var nilIfEmpty: String? {
    let t = trimmingCharacters(in: .whitespacesAndNewlines)
    return t.isEmpty ? nil : t
  }
}
