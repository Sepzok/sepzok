import Foundation

public struct ReplicaHttpResponse: Equatable, Sendable {
  public var status: Int
  public var body: String
  public var contentType: String

  public init(status: Int, body: String, contentType: String = "application/vnd.open-app+json") {
    self.status = status
    self.body = body
    self.contentType = contentType
  }
}

/// Minimal OAP replica HTTP surface (pair-offers / pairs / changes / import).
public final class ReplicaHttp: @unchecked Sendable {
  private let ownerToken: String
  private let localOrigin: () -> String
  private let displayName: String
  private let pairsBroker: PairBroker
  private let mineClaimBroker: MineClaimBroker
  private let listRecords: () -> [StorageRecord]
  private let importRecords: ([StorageRecord]) -> Void
  private let localAnonymousId: () -> String
  private let localShortCode: () -> String
  private let onAcceptPeerIdentity: ((String, String, String) -> Void)?
  /// TCP reverse-discover when UDP multicast/unicast is one-way.
  private let onAnnouncePeer: ((String, String, String) -> Void)?
  private let isMinePeerOrigin: (String) -> Bool
  private let lock = NSLock()
  private var pairs: [String: (token: String, peerOrigin: String)] = [:]

  public init(
    ownerToken: String,
    localOrigin: @escaping () -> String,
    displayName: String = "运行存储",
    pairsBroker: PairBroker,
    mineClaimBroker: MineClaimBroker = MineClaimBroker(),
    listRecords: @escaping () -> [StorageRecord],
    importRecords: @escaping ([StorageRecord]) -> Void,
    localAnonymousId: @escaping () -> String = { "" },
    localShortCode: @escaping () -> String = { "" },
    onAcceptPeerIdentity: ((String, String, String) -> Void)? = nil,
    onAnnouncePeer: ((String, String, String) -> Void)? = nil,
    isMinePeerOrigin: @escaping (String) -> Bool = { _ in false }
  ) {
    self.ownerToken = ownerToken
    self.localOrigin = localOrigin
    self.displayName = displayName
    self.pairsBroker = pairsBroker
    self.mineClaimBroker = mineClaimBroker
    self.listRecords = listRecords
    self.importRecords = importRecords
    self.localAnonymousId = localAnonymousId
    self.localShortCode = localShortCode
    self.onAcceptPeerIdentity = onAcceptPeerIdentity
    self.onAnnouncePeer = onAnnouncePeer
    self.isMinePeerOrigin = isMinePeerOrigin
  }

  public func handle(
    method: String,
    pathRaw: String,
    authorization: String?,
    bodyText: String?
  ) -> ReplicaHttpResponse {
    let path = pathRaw.split(separator: "?").first.map(String.init) ?? pathRaw
    let m = method.uppercased()
    if m == "OPTIONS" {
      return ReplicaHttpResponse(status: 204, body: "", contentType: "text/plain")
    }
    if m == "GET" && path == "/v1" {
      return json(
        200,
        [
          "protocol": "open-app",
          "version": 1,
          "host": [
            "id": "macos_store",
            "display_name": displayName,
            "anonymous_id": localAnonymousId(),
            "short_code": localShortCode(),
          ],
          "capabilities": [
            "open": true, "install": true, "handoff": false, "invoke": false,
          ],
          "bridges": ["storage.get", "storage.set", "storage.remove", "storage.clear"],
        ]
      )
    }

    // Identity announce: no Bearer — same payload as a beacon, over TCP.
    if path == "/v1/replica/announce" && m == "POST" {
      let body = parseObject(bodyText) ?? [:]
      let from = string(body["origin"]).trimmingCharacters(in: .whitespacesAndNewlines)
      var cleaned = from
      while cleaned.hasSuffix("/") { cleaned.removeLast() }
      let anon = string(body["anonymous_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let shortCode = string(body["short_code"]).trimmingCharacters(in: .whitespacesAndNewlines)
      guard !cleaned.isEmpty, !anon.isEmpty else {
        return problem(400, "validation_error", "origin and anonymous_id required")
      }
      onAnnouncePeer?(cleaned, anon, shortCode)
      return json(200, ["ok": true, "origin": cleaned])
    }

    // Pair offers: no Bearer — tokens exchanged only after user confirm on this device.
    if path == "/v1/replica/pair-offers" && m == "POST" {
      let body = parseObject(bodyText) ?? [:]
      let offerId = string(body["offer_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let from = string(body["from_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let name = string(body["display_name"])
      let code = string(body["pair_code"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let anon = string(body["anonymous_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let shortCode = string(body["short_code"]).trimmingCharacters(in: .whitespacesAndNewlines)
      guard !offerId.isEmpty, !from.isEmpty, code.count == 6 else {
        return problem(400, "validation_error", "offer_id, from_origin and pair_code required")
      }
      _ = pairsBroker.ingestIncoming(
        offerId: offerId,
        fromOrigin: from,
        displayName: name,
        pairCode: code,
        anonymousId: anon,
        shortCode: shortCode
      )
      return json(201, ["ok": true, "offer_id": offerId])
    }

    if path == "/v1/replica/mine-claims" && m == "POST" {
      let body = parseObject(bodyText) ?? [:]
      let claimId = string(body["claim_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let from = string(body["from_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let fromName = string(body["from_display_name"])
      let fromDeviceId = string(body["from_device_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let fromAnon = string(body["from_anonymous_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let nameForTarget = string(body["name_for_target"])
      guard !claimId.isEmpty, !from.isEmpty, !fromDeviceId.isEmpty else {
        return problem(
          400,
          "validation_error",
          "claim_id, from_origin and from_device_id required"
        )
      }
      guard mineClaimBroker.ingestIncoming(
        claimId: claimId,
        fromOrigin: from,
        fromDisplayName: fromName,
        fromDeviceId: fromDeviceId,
        fromAnonymousId: fromAnon,
        nameForTarget: nameForTarget
      ) else {
        return problem(400, "validation_error", "invalid mine claim")
      }
      return json(201, ["ok": true, "claim_id": claimId])
    }
    if m == "POST", let claimId = mineClaimAcceptId(path) {
      let body = parseObject(bodyText) ?? [:]
      let from = string(body["from_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let peerDeviceId = string(body["from_device_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let peerName = string(body["from_display_name"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let peerAnon = string(body["from_anonymous_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      guard !from.isEmpty, !peerDeviceId.isEmpty else {
        return problem(400, "validation_error", "from_origin and from_device_id required")
      }
      guard mineClaimBroker.finishOutgoingAccept(
        claimId: claimId,
        fromOrigin: from,
        peerDeviceId: peerDeviceId,
        peerName: peerName,
        peerAnonymousId: peerAnon
      ) else {
        return problem(404, "not_found", "mine claim expired or unknown")
      }
      return json(200, ["ok": true, "claim_id": claimId])
    }
    if m == "POST", let claimId = mineClaimRejectId(path) {
      guard mineClaimBroker.finishOutgoingReject(claimId: claimId) else {
        return problem(404, "not_found", "mine claim expired or unknown")
      }
      return json(200, ["ok": true, "claim_id": claimId])
    }

    if m == "POST", let offerId = acceptOfferId(path) {
      let body = parseObject(bodyText) ?? [:]
      let from = string(body["from_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let peerTok = string(body["owner_token"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let anon = string(body["anonymous_id"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let shortCode = string(body["short_code"]).trimmingCharacters(in: .whitespacesAndNewlines)
      guard !from.isEmpty, !peerTok.isEmpty else {
        return problem(400, "validation_error", "from_origin and owner_token required")
      }
      guard pairsBroker.finishOutgoingAccept(
        offerId: offerId,
        fromOrigin: from,
        peerToken: peerTok,
        anonymousId: anon
      )
      else {
        return problem(404, "not_found", "offer expired or unknown")
      }
      onAcceptPeerIdentity?(from, anon, shortCode)
      return json(
        200,
        [
          "ok": true,
          "owner_token": ownerToken,
          "origin": localOrigin(),
          "display_name": displayName,
          "anonymous_id": localAnonymousId(),
          "short_code": localShortCode(),
        ]
      )
    }

    if !path.hasPrefix("/v1/replica") {
      return problem(404, "not_found", "not found")
    }
    guard let auth = authorize(authorization) else {
      return problem(401, "unauthorized", "unauthorized")
    }
    if path == "/v1/replica/pairs" && m == "POST" {
      guard auth.role == .owner else { return problem(401, "unauthorized", "owner required") }
      let body = parseObject(bodyText) ?? [:]
      let peer = string(body["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let token = "rp_" + UUID().uuidString.replacingOccurrences(of: "-", with: "")
      let id = "rp_" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(12)
      lock.lock()
      pairs[String(id)] = (token: token, peerOrigin: peer)
      lock.unlock()
      let iso = ISO8601DateFormatter().string(from: Date())
      return json(
        201,
        [
          "id": String(id),
          "peer_origin": peer,
          "token": token,
          "created_at": iso,
          "revoked_at": NSNull(),
        ]
      )
    }
    if path == "/v1/replica/changes" && m == "GET" {
      let data: [[String: Any]] = StorageRecords.filterLinked(listRecords()).map { rec in
        [
          "collection": "storage",
          "resource": [
            "package_key": rec.packageKey,
            "key": rec.key,
            "value": rec.value,
            "updated_at": rec.updatedAt,
            "deleted_at": rec.deletedAt as Any? ?? NSNull(),
            "sync": rec.sync.rawValue,
          ] as [String: Any],
        ]
      }
      return json(200, ["data": data, "next_cursor": NSNull()])
    }
    if path == "/v1/replica/import" && m == "POST" {
      let body = parseObject(bodyText) ?? [:]
      if let packs = body["packages"] as? [[String: Any]], !packs.isEmpty {
        for pack in packs {
          _ = importPackage?(pack)
        }
      }
      let arr = body["storage"] as? [[String: Any]] ?? []
      var rows: [StorageRecord] = []
      for o in arr {
        let sync = StorageSync.parse(string(o["sync"]))
        guard sync == .linked else { continue }
        rows.append(
          StorageRecord(
            packageKey: string(o["package_key"]),
            key: string(o["key"]),
            value: string(o["value"]),
            updatedAt: string(o["updated_at"]),
            deletedAt: o["deleted_at"] is NSNull ? nil : string(o["deleted_at"]).nilIfEmpty,
            sync: .linked
          )
        )
      }
      if !rows.isEmpty { importRecords(rows) }
      return json(200, ["ok": true])
    }
    if path == "/v1/replica/catalog" && m == "GET" {
      let apps = listCatalog()
      let data: [[String: Any]] = apps.map { app in
        var row: [String: Any] = [
          "package_key": app.packageKey,
          "name": app.name,
          "exportable": true,
        ]
        if let icon = app.icon { row["icon"] = icon }
        if !app.actions.isEmpty { row["actions"] = app.actions }
        if !app.ports.isEmpty { row["ports"] = app.ports }
        return row
      }
      return json(200, ["data": data])
    }
    if path == "/v1/replica/action" && m == "POST" {
      let body = parseObject(bodyText) ?? [:]
      let pk = string(body["package_key"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let action = string(body["action"]).trimmingCharacters(in: .whitespacesAndNewlines)
      if pk.isEmpty || action.isEmpty {
        return problem(400, "validation_error", "package_key and action required")
      }
      let declared = catalogDeclares(packageKey: pk, action: action)
      let code = appActionVerdict(auth: auth, action: action, declared: declared)
      if code != "allow" {
        let status = code == "unauthorized" ? 401 : (code == "unknown_slot" ? 404 : 403)
        return problem(status, code, code)
      }
      let ok = handleAction?(pk, action, body["payload"]) ?? false
      if !ok { return problem(404, "not_found", "action not declared") }
      return json(200, ["ok": true])
    }
    if path == "/v1/replica/host-capabilities" && m == "GET" {
      guard mineCircleAllows(auth) else {
        return problem(403, "forbidden", "mine peer required")
      }
      let slots = listHostCapabilities?() ?? []
      return json(200, ["ok": true, "slots": slots])
    }
    if path == "/v1/replica/host-rpc" && m == "POST" {
      guard let peer = auth.peerOrigin, mineCircleAllows(auth) else {
        return problem(403, "forbidden", "mine peer required")
      }
      let body = parseObject(bodyText) ?? [:]
      let slot = MineHostCapabilityMesh.rewriteHostCapabilitySlot(
        string(body["slot"]).trimmingCharacters(in: .whitespacesAndNewlines)
      )
      let method = string(body["method"]).trimmingCharacters(in: .whitespacesAndNewlines)
      if slot.isEmpty || method.isEmpty {
        return problem(400, "validation_error", "slot and method required")
      }
      let rpcBody = body["body"] as? [String: Any] ?? [:]
      guard let handler = handleHostRpc else {
        return problem(501, "not_implemented", "host-rpc unavailable")
      }
      let result = handler(slot, method, rpcBody, peer)
      let status = (result["status"] as? Int) ?? ((result["ok"] as? Bool) == true ? 200 : 502)
      let outBody = result["body"] as? [String: Any] ?? [:]
      return json(
        status,
        [
          "ok": (result["ok"] as? Bool) ?? false,
          "status": status,
          "body": outBody,
        ]
      )
    }
    if path == "/v1/replica/host-session" && m == "POST" {
      guard let peer = auth.peerOrigin,
            mineCircleAllows(auth)
      else {
        return problem(403, "forbidden", "mine peer required")
      }
      let body = parseObject(bodyText) ?? [:]
      let op = string(body["op"]).trimmingCharacters(in: .whitespacesAndNewlines)
      let useOp = op.isEmpty ? "open" : op
      guard let handler = handleHostSession else {
        return problem(501, "not_implemented", "host-session unavailable")
      }
      let result = handler(useOp, peer, body)
      let status = (result["status"] as? Int) ?? ((result["ok"] as? Bool) == true ? 200 : 400)
      return json(status, result)
    }
    if let exportPk = exportPackageKey(path), m == "GET" {
      let q = pathRaw.split(separator: "?", maxSplits: 1).dropFirst().first.map(String.init) ?? ""
      let includeStorage = q.contains("include_storage=1") || q.contains("include_storage=true")
      guard let pack = exportPackage(exportPk, includeStorage) else {
        return problem(404, "not_found", "package not found")
      }
      return ReplicaHttpResponse(
        status: 200,
        body: pack,
        contentType: "application/vnd.open-app.package+json"
      )
    }
    return problem(404, "not_found", "not found")
  }

  public struct CatalogApp: Sendable {
    public var packageKey: String
    public var name: String
    public var icon: [String: Any]?
    public var actions: [String]
    public var ports: [String]
    public init(
      packageKey: String,
      name: String,
      icon: [String: Any]? = nil,
      actions: [String] = [],
      ports: [String] = []
    ) {
      self.packageKey = packageKey
      self.name = name
      self.icon = icon
      self.actions = actions
      self.ports = ports
    }
  }

  private var listCatalog: () -> [CatalogApp] = { [] }
  private var exportPackage: (String, Bool) -> String? = { _, _ in nil }
  private var importPackage: (([String: Any]) -> Bool)?
  private var handleAction: ((String, String, Any?) -> Bool)?
  private var listHostCapabilities: (() -> [[String: Any]])?
  private var handleHostRpc: ((String, String, [String: Any], String) -> [String: Any])?
  private var handleHostSession: ((String, String, [String: Any]) -> [String: Any])?

  @discardableResult
  public func withCatalog(
    list: @escaping () -> [CatalogApp],
    export: @escaping (String, Bool) -> String?
  ) -> ReplicaHttp {
    listCatalog = list
    exportPackage = export
    return self
  }

  @discardableResult
  public func withImportPackage(_ import: @escaping ([String: Any]) -> Bool) -> ReplicaHttp {
    importPackage = `import`
    return self
  }

  @discardableResult
  public func withActionHandler(
    _ handler: @escaping (String, String, Any?) -> Bool
  ) -> ReplicaHttp {
    handleAction = handler
    return self
  }

  @discardableResult
  public func withHostCapabilityHandlers(
    list: @escaping () -> [[String: Any]],
    rpc: @escaping (String, String, [String: Any], String) -> [String: Any],
    session: @escaping (String, String, [String: Any]) -> [String: Any]
  ) -> ReplicaHttp {
    listHostCapabilities = list
    handleHostRpc = rpc
    handleHostSession = session
    return self
  }

  private func exportPackageKey(_ path: String) -> String? {
    let prefix = "/v1/replica/packages/"
    let suffix = "/export"
    guard path.hasPrefix(prefix), path.hasSuffix(suffix) else { return nil }
    let mid = String(path.dropFirst(prefix.count).dropLast(suffix.count))
    return mid.isEmpty ? nil : mid.removingPercentEncoding ?? mid
  }

  private func acceptOfferId(_ path: String) -> String? {
    // /v1/replica/pair-offers/{id}/accept
    let prefix = "/v1/replica/pair-offers/"
    let suffix = "/accept"
    guard path.hasPrefix(prefix), path.hasSuffix(suffix) else { return nil }
    let mid = String(path.dropFirst(prefix.count).dropLast(suffix.count))
    return mid.isEmpty ? nil : mid
  }

  private func mineClaimAcceptId(_ path: String) -> String? {
    let prefix = "/v1/replica/mine-claims/"
    let suffix = "/accept"
    guard path.hasPrefix(prefix), path.hasSuffix(suffix) else { return nil }
    let mid = String(path.dropFirst(prefix.count).dropLast(suffix.count))
    return mid.isEmpty ? nil : mid
  }

  private func mineClaimRejectId(_ path: String) -> String? {
    let prefix = "/v1/replica/mine-claims/"
    let suffix = "/reject"
    guard path.hasPrefix(prefix), path.hasSuffix(suffix) else { return nil }
    let mid = String(path.dropFirst(prefix.count).dropLast(suffix.count))
    return mid.isEmpty ? nil : mid
  }

  private enum Role { case owner, pair }
  private struct Auth {
    let role: Role
    let peerOrigin: String?
  }

  private func catalogDeclares(packageKey: String, action: String) -> Bool {
    listCatalog().contains {
      $0.packageKey == packageKey && ($0.actions.contains(action) || $0.ports.contains(action))
    }
  }

  private func appActionVerdict(auth: Auth, action: String, declared: Bool) -> String {
    let role: String
    switch auth.role {
    case .pair: role = "peer"
    case .owner: role = "owner"
    }
    let origin = CapabilityVerdict.normalizeOrigin(auth.peerOrigin ?? "")
    let inCircle = role == "peer" && !origin.isEmpty && isMinePeerOrigin(origin)
    let row: CapabilityRegistryRow? =
      declared
      ? CapabilityRegistryRow(
        id: action,
        shareClass: "app",
        consent: "none",
        sessionFreeMethods: [],
        delivery: "runtime",
        transport: "rpc",
        route: "explicit",
        blobFields: []
      )
      : nil
    return CapabilityVerdict.verdict(
      row: row,
      role: role,
      inMineCircle: inCircle,
      method: action,
      allowCompute: true,
      allowSensors: true,
      allowSession: true,
      hasSession: false,
      sessionSlot: "",
      sessionConsented: false,
      sessionClosed: false,
      sessionPeerOrigin: "",
      callerPeerOrigin: origin,
      moduleInstalled: false,
      appDeclared: declared
    )
  }

  private func mineCircleAllows(_ auth: Auth) -> Bool {
    let role: String
    switch auth.role {
    case .pair: role = "peer"
    case .owner: role = "owner"
    }
    let inCircle = auth.role == .pair && auth.peerOrigin.map(isMinePeerOrigin) == true
    return MineHostCapabilityMesh.hostMeshCircleVerdict(role: role, inMineCircle: inCircle) == "allow"
  }

  private func authorize(_ authorization: String?) -> Auth? {
    guard let authorization, authorization.hasPrefix("Bearer ") else { return nil }
    let t = String(authorization.dropFirst("Bearer ".count)).trimmingCharacters(in: .whitespaces)
    if t == ownerToken { return Auth(role: .owner, peerOrigin: nil) }
    lock.lock()
    defer { lock.unlock() }
    for (_, slot) in pairs {
      if slot.token == t {
        let peer = CapabilityVerdict.normalizeOrigin(slot.peerOrigin)
        return Auth(role: .pair, peerOrigin: peer.isEmpty ? nil : peer)
      }
    }
    return nil
  }

  private func json(_ status: Int, _ obj: [String: Any]) -> ReplicaHttpResponse {
    guard let data = try? JSONSerialization.data(withJSONObject: obj),
          let text = String(data: data, encoding: .utf8)
    else {
      return problem(500, "error", "encode failed")
    }
    return ReplicaHttpResponse(status: status, body: text)
  }

  private func problem(_ status: Int, _ code: String, _ title: String) -> ReplicaHttpResponse {
    json(status, ["code": code, "title": title, "status": status])
      .withContentType("application/problem+json")
  }

  private func parseObject(_ text: String?) -> [String: Any]? {
    guard let text, let data = text.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return nil }
    return obj
  }

  private func string(_ any: Any?) -> String {
    if let s = any as? String { return s }
    if let n = any as? NSNumber { return n.stringValue }
    return ""
  }
}

private extension ReplicaHttpResponse {
  func withContentType(_ type: String) -> ReplicaHttpResponse {
    ReplicaHttpResponse(status: status, body: body, contentType: type)
  }
}

private extension String {
  var nilIfEmpty: String? {
    let t = trimmingCharacters(in: .whitespacesAndNewlines)
    return t.isEmpty ? nil : t
  }
}
