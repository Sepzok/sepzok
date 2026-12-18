import Foundation
#if canImport(Darwin)
import Darwin
#endif

/// Loopback control HTTP for Vite / DSH adopt (`replica-owner.json`).
public final class ReplicaControlServer: @unchecked Sendable {
  public let port: Int
  private let host: ReplicaHost
  private let store: PackageStore
  private var fd: Int32 = -1
  private let queue = DispatchQueue(label: "sepzok.store.replica.control", attributes: .concurrent)

  public init(host: ReplicaHost, store: PackageStore, preferPort: Int = 0) throws {
    self.host = host
    self.store = store
    let sock = socket(AF_INET, SOCK_STREAM, 0)
    guard sock >= 0 else { throw ReplicaError.message("control socket failed") }
    var yes: Int32 = 1
    setsockopt(sock, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout.size(ofValue: yes)))
    var addr = sockaddr_in()
    addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    addr.sin_family = sa_family_t(AF_INET)
    addr.sin_port = UInt16(preferPort > 0 ? preferPort : 0).bigEndian
    addr.sin_addr.s_addr = inet_addr("127.0.0.1")
    let bindOk = withUnsafePointer(to: &addr) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        Darwin.bind(sock, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
      }
    }
    guard bindOk == 0, Darwin.listen(sock, 16) == 0 else {
      Darwin.close(sock)
      throw ReplicaError.message("control bind failed")
    }
    var got = sockaddr_in()
    var len = socklen_t(MemoryLayout<sockaddr_in>.size)
    _ = withUnsafeMutablePointer(to: &got) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        getsockname(sock, $0, &len)
      }
    }
    port = Int(UInt16(bigEndian: got.sin_port))
    fd = sock
    acceptLoop()
  }

  private func acceptLoop() {
    let listenFD = fd
    queue.async { [weak self] in
      while let self {
        var addr = sockaddr_in()
        var len = socklen_t(MemoryLayout<sockaddr_in>.size)
        let client = withUnsafeMutablePointer(to: &addr) {
          $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            accept(listenFD, $0, &len)
          }
        }
        if client < 0 { continue }
        self.queue.async { self.serve(client) }
      }
    }
  }

  private func serve(_ client: Int32) {
    defer { Darwin.close(client) }
    // Pull/push package bodies exceed one recv; accumulate until Content-Length.
    var raw = Data()
    var buf = [UInt8](repeating: 0, count: 65536)
    var headerEndOffset: Int?
    var contentLength = 0
    while true {
      let n = recv(client, &buf, buf.count, 0)
      if n <= 0 { break }
      raw.append(contentsOf: buf.prefix(n))
      if headerEndOffset == nil {
        if let range = raw.range(of: Data([0x0d, 0x0a, 0x0d, 0x0a])) {
          headerEndOffset = range.upperBound
          if let headerText = String(data: raw.prefix(range.lowerBound), encoding: .utf8) {
            for line in headerText.split(separator: "\r\n") {
              let lower = line.lowercased()
              if lower.hasPrefix("content-length:") {
                contentLength =
                  Int(line.dropFirst("content-length:".count).trimmingCharacters(in: .whitespaces))
                  ?? 0
              }
            }
          }
        }
      }
      if let headerEnd = headerEndOffset, raw.count >= headerEnd + contentLength {
        break
      }
      // Cap runaway bodies (control is loopback-only).
      if raw.count > 32 * 1024 * 1024 { return }
    }
    guard let headerEnd = headerEndOffset,
          let headerText = String(data: raw.prefix(headerEnd), encoding: .utf8)
    else { return }
    let parts = headerText.split(separator: "\r\n", omittingEmptySubsequences: false)
    guard let requestLine = parts.first else { return }
    let rl = requestLine.split(separator: " ")
    guard rl.count >= 2 else { return }
    let method = String(rl[0]).uppercased()
    let path = String(rl[1].split(separator: "?").first ?? rl[1])
    let bodyData = raw.subdata(in: headerEnd ..< min(headerEnd + contentLength, raw.count))
    let body = String(data: bodyData, encoding: .utf8) ?? ""
    let (status, payload) = handle(method: method, path: path, body: body)
    let bytes = payload.data(using: .utf8) ?? Data()
    let head =
      "HTTP/1.1 \(status) OK\r\nContent-Type: application/json\r\nContent-Length: \(bytes.count)\r\nConnection: close\r\n\r\n"
    _ = head.withCString { ptr in send(client, ptr, strlen(ptr), 0) }
    bytes.withUnsafeBytes { raw in
      guard let base = raw.bindMemory(to: UInt8.self).baseAddress else { return }
      _ = send(client, base, bytes.count, 0)
    }
  }

  private func handle(method: String, path: String, body: String) -> (Int, String) {
    if method == "GET" && path == "/control/status" {
      // SPA polls status often — catch Wi‑Fi IP churn so beacons stay reachable.
      _ = host.refreshLanBindIfStale()
      let peers = host.listPeers().map { p -> [String: Any] in
        var row: [String: Any] = [
          "origin": p.origin,
          "display_name": p.displayName,
          "seen_at": p.seenAt,
          "paired": p.paired,
          "auto_connect": p.autoConnect,
          "anonymous_id": p.anonymousId,
          "short_code": p.shortCode,
          "advertised_short_code": p.advertisedShortCode,
          "label": p.label,
          "seen_via_ble": p.seenViaBle,
          "seen_via_multicast": p.seenViaMulticast,
          "seen_via_scan": p.seenViaScan,
        ]
        if let a = p.lastAlignAt { row["last_align_at"] = a }
        return row
      }
      let offers = host.listIncomingOffers().map { o -> [String: Any] in
        [
          "offer_id": o.id,
          "from_origin": o.fromOrigin,
          "anonymous_id": o.anonymousId,
          "short_code": o.shortCode,
          "display_name": o.displayName,
          "pair_code": o.pairCode,
          "created_at": o.createdAt,
        ]
      }
      let mineClaims = host.listIncomingMineClaims().map { c -> [String: Any] in
        [
          "claim_id": c.id,
          "from_origin": c.fromOrigin,
          "from_display_name": c.fromDisplayName,
          "from_device_id": c.fromDeviceId,
          "from_anonymous_id": c.fromAnonymousId,
          "name_for_target": c.nameForTarget,
          "created_at": c.createdAt,
        ]
      }
      let mineResolved = host.listResolvedMineClaims().map { r -> [String: Any] in
        [
          "claim_id": r.claimId,
          "accepted": r.accepted,
          "peer_origin": r.peerOrigin,
          "target_device_id": r.targetDeviceId,
          "target_name": r.targetName,
          "peer_device_id": r.peerDeviceId,
          "peer_name": r.peerName,
          "peer_anonymous_id": r.peerAnonymousId,
        ]
      }
      var statusBody: [String: Any] = [
        "ok": true,
        "origin": host.origin,
        "owner_token": host.ownerToken,
        "peer_owner_token": host.peerOwnerToken,
        "anonymous_id": host.anonymousId,
        "short_code": OapBeacon.shortCode(anonymousId: host.anonymousId),
        "exposed": host.exposed,
        "peers": peers,
        "incoming_offers": offers,
        "incoming_mine_claims": mineClaims,
        "resolved_mine_claims": mineResolved,
        "storage": store.listStorageRecords().map {
          [
            "package_key": $0.packageKey,
            "key": $0.key,
            "value": $0.value,
            "updated_at": $0.updatedAt,
          ]
        },
      ]
      if let recvOk = host.multicastReceiveOk {
        statusBody["multicast_receive_ok"] = recvOk
      }
      statusBody["ble_available"] = host.bleAvailable
      statusBody["ble_advertising"] = host.bleAdvertising
      statusBody["discover_transport"] = host.discoverTransport
      statusBody["discover_ble"] = host.discoverBle
      statusBody["discover_lan"] = host.discoverLan
      statusBody["discover_mode"] = OapBleLink.discoverMode(
        bleAvailable: host.bleAvailable,
        bleAdvertising: host.bleAdvertising,
        running: host.running,
        transport: host.discoverTransport
      )
      statusBody["share_lan_active"] = host.shareLanActive
      statusBody["share_lan_ssid"] = host.shareLanSsid
      statusBody["share_lan_password"] = host.shareLanPassword
      statusBody["running"] = host.running
      return json(200, statusBody)
    }
    if method == "POST" && path == "/control/probe-peer" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let fresh = (obj["fresh"] as? Bool) ?? false
      guard !peer.isEmpty else { return json(400, ["ok": false, "error": "peer_origin required"]) }
      if fresh {
        let live = host.ensureReachableBondOrigin(peer)
        let reachable = host.probePeerReachable(live, forceFresh: true)
        return json(200, [
          "ok": true,
          "reachable": reachable,
          "origin": live,
          "resolved": live != peer,
        ])
      }
      return json(200, [
        "ok": true,
        "reachable": host.probePeerReachableCached(peer),
        "origin": peer,
        "resolved": false,
      ])
    }
    if method == "POST" && path == "/control/push-lan-origins" {
      host.pushLanOriginsOverBle()
      return json(200, ["ok": true])
    }
    if method == "POST" && path == "/control/set-exposed" {
      let obj = parse(body)
      let on = obj["exposed"] as? Bool ?? false
      host.setExposed(on)
      return json(200, ["ok": true, "exposed": host.exposed])
    }
    if method == "POST" && path == "/control/set-discover-transport" {
      let obj = parse(body)
      let transport = string(obj["transport"]).trimmingCharacters(in: .whitespacesAndNewlines)
      guard transport == ReplicaHost.transportBle || transport == ReplicaHost.transportLan else {
        return json(400, ["ok": false, "error": "transport must be ble or lan_multicast"])
      }
      host.setDiscoverTransport(transport)
      return json(200, [
        "ok": true,
        "discover_transport": host.discoverTransport,
        "discover_ble": host.discoverBle,
        "discover_lan": host.discoverLan,
      ])
    }
    if method == "POST" && path == "/control/set-discover-channels" {
      let obj = parse(body)
      let ble = obj["ble"] as? Bool ?? true
      let lan = obj["lan"] as? Bool ?? true
      host.setDiscoverChannels(ble: ble, lan: lan)
      return json(200, [
        "ok": true,
        "discover_transport": host.discoverTransport,
        "discover_ble": host.discoverBle,
        "discover_lan": host.discoverLan,
      ])
    }
    if method == "POST" && path == "/control/note-peer" {
      let obj = parse(body)
      let origin = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let anon = string(obj["anonymous_id"])
      let shortCode = string(obj["short_code"])
      guard !origin.isEmpty else { return json(400, ["ok": false, "error": "peer_origin required"]) }
      let viaScan = obj["via_scan"] as? Bool ?? true
      host.notePeer(
        origin,
        anonymousId: anon,
        shortCode: shortCode,
        viaScan: viaScan
      )
      return json(200, ["ok": true, "origin": origin, "anonymous_id": anon, "short_code": shortCode])
    }
    if method == "POST" && path == "/control/request-pair" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      guard !peer.isEmpty else { return json(400, ["ok": false, "error": "peer_origin required"]) }
      do {
        let code = try host.requestPair(peerOrigin: peer)
        return json(200, ["ok": true, "peer_origin": peer, "pair_code": code])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/connect" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      guard !peer.isEmpty else { return json(400, ["ok": false, "error": "peer_origin required"]) }
      do {
        let r = try host.connect(peerOrigin: peer)
        return json(200, ["ok": true, "applied": r.applied, "exported": r.exported])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/accept-pair" {
      let obj = parse(body)
      let offerId = string(obj["offer_id"])
      let auto = obj["auto_connect"] as? Bool ?? true
      let affinity = PairBroker.normalizeAffinity(string(obj["affinity"]))
      guard !offerId.isEmpty else { return json(400, ["ok": false, "error": "offer_id required"]) }
      do {
        try host.acceptPair(offerId: offerId, autoConnect: auto, affinity: affinity)
        return json(200, [
          "ok": true,
          "offer_id": offerId,
          "auto_connect": auto || affinity == PairBroker.affinityFrequent,
          "affinity": affinity,
        ])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/set-auto-connect" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let enabled = obj["auto_connect"] as? Bool ?? true
      guard !peer.isEmpty, host.pairsBroker.isPaired(peer) else {
        return json(400, ["ok": false, "error": "peer_origin required or not trusted"])
      }
      host.setAutoConnect(peerOrigin: peer, enabled: enabled)
      return json(200, [
        "ok": true,
        "auto_connect": host.pairsBroker.autoConnect(for: peer),
        "affinity": host.pairsBroker.affinity(for: peer),
      ])
    }
    if method == "POST" && path == "/control/set-peer-affinity" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let affinity = PairBroker.normalizeAffinity(string(obj["affinity"]))
      guard !peer.isEmpty, host.pairsBroker.isPaired(peer) else {
        return json(400, ["ok": false, "error": "peer_origin required or not trusted"])
      }
      host.setPeerAffinity(peerOrigin: peer, affinity: affinity)
      return json(200, [
        "ok": true,
        "affinity": host.pairsBroker.affinity(for: peer),
        "auto_connect": host.pairsBroker.autoConnect(for: peer),
      ])
    }
    if method == "POST" && path == "/control/forget-peer" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      guard !peer.isEmpty else { return json(400, ["ok": false, "error": "peer_origin required"]) }
      host.forgetPeer(peerOrigin: peer)
      return json(200, ["ok": true, "peer_origin": peer])
    }
    if method == "POST" && path == "/control/peer-catalog" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      guard let token = resolvePeerToken(peer), host.pairsBroker.isPaired(peer) else {
        return json(401, ["ok": false, "error": "尚未配对：无法查看对端应用"])
      }
      do {
        let apps = try ReplicaClient.fetchCatalog(peerOrigin: peer, peerOwnerToken: token)
        let data: [[String: Any]] = apps.map { app in
          var row: [String: Any] = [
            "package_key": app.packageKey,
            "name": app.name,
            "exportable": true,
          ]
          if let icon = app.icon { row["icon"] = icon }
          return row
        }
        return json(200, ["data": data])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/pull-package" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let pk = string(obj["package_key"])
      let includeStorage = obj["include_storage"] as? Bool ?? false
      guard let token = resolvePeerToken(peer), !pk.isEmpty, host.pairsBroker.isPaired(peer) else {
        return json(401, ["ok": false, "error": "尚未配对：无法拉取应用包"])
      }
      do {
        let pack = try ReplicaClient.fetchPackageJson(
          peerOrigin: peer,
          peerOwnerToken: token,
          packageKey: pk,
          includeLinkedStorage: includeStorage
        )
        let cleaned = ReplicaClient.cleanPulledPackageJson(pack, includeStorage: includeStorage)
        return json(200, ["ok": true, "pack_json": cleaned])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/push-package" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let packJson = string(obj["pack_json"])
      guard let token = resolvePeerToken(peer), !packJson.isEmpty, host.pairsBroker.isPaired(peer) else {
        return json(401, ["ok": false, "error": "尚未配对：无法推送应用包"])
      }
      do {
        try ReplicaClient.pushPackageJson(
          peerOrigin: peer,
          peerOwnerToken: token,
          packJson: packJson
        )
        return json(200, ["ok": true])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/invoke-action" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let pk = string(obj["package_key"])
      let action = string(obj["action"])
      guard let token = resolvePeerToken(peer),
            !pk.isEmpty,
            !action.isEmpty,
            host.pairsBroker.isPaired(peer),
            MineHostCapabilityMesh.isMinePeerOrigin(peer)
      else {
        return json(403, ["ok": false, "error": "只有「我的设备」可调用对端动作"])
      }
      do {
        try ReplicaClient.invokeAction(
          peerOrigin: peer,
          peerOwnerToken: token,
          localOrigin: host.origin,
          packageKey: pk,
          action: action,
          payload: obj["payload"]
        )
        return json(200, ["ok": true])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/host-capabilities" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      guard let token = resolvePeerToken(peer),
            host.pairsBroker.isPaired(peer),
            MineHostCapabilityMesh.isMinePeerOrigin(peer)
      else {
        return json(403, ["ok": false, "error": "只有「我的设备」可查询宿主能力"])
      }
      do {
        let slots = try ReplicaClient.fetchHostCapabilities(
          peerOrigin: peer,
          peerOwnerToken: token,
          localOrigin: host.origin
        )
        return json(200, ["ok": true, "slots": slots])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/host-rpc" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let slot = string(obj["slot"])
      let methodName = string(obj["method"])
      guard let token = resolvePeerToken(peer),
            !slot.isEmpty,
            !methodName.isEmpty,
            host.pairsBroker.isPaired(peer),
            MineHostCapabilityMesh.isMinePeerOrigin(peer)
      else {
        return json(403, ["ok": false, "error": "只有「我的设备」可调用宿主能力"])
      }
      do {
        let rpcBody = obj["body"] as? [String: Any] ?? [:]
        let res = try ReplicaClient.hostRpc(
          peerOrigin: peer,
          peerOwnerToken: token,
          localOrigin: host.origin,
          slot: slot,
          method: methodName,
          body: rpcBody
        )
        return json(200, res)
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/host-session" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      guard let token = resolvePeerToken(peer),
            host.pairsBroker.isPaired(peer),
            MineHostCapabilityMesh.isMinePeerOrigin(peer)
      else {
        return json(403, ["ok": false, "error": "只有「我的设备」可开传感器会话"])
      }
      do {
        let res = try ReplicaClient.hostSession(
          peerOrigin: peer,
          peerOwnerToken: token,
          localOrigin: host.origin,
          body: obj
        )
        return json(200, res)
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/set-mine-peer" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let mine = obj["mine"] as? Bool ?? false
      guard !peer.isEmpty else { return json(400, ["ok": false, "error": "peer_origin required"]) }
      MineHostCapabilityMesh.setMinePeerOrigin(peer, mine: mine)
      return json(200, ["ok": true, "peer_origin": peer, "mine": mine])
    }
    if method == "POST" && path == "/control/set-host-share" {
      let obj = parse(body)
      let saved = MineHostCapabilityMesh.saveShare(
        allowCompute: obj["allowCompute"] as? Bool,
        allowSensors: obj["allowSensors"] as? Bool,
        allowSession: obj["allowSession"] as? Bool
      )
      return json(200, saved)
    }
    if method == "POST" && path == "/control/get-host-share" {
      let share = MineHostCapabilityMesh.loadShare()
      return json(200, [
        "allowCompute": share.allowCompute,
        "allowSensors": share.allowSensors,
        "allowSession": share.allowSession,
      ])
    }
    if method == "POST" && path == "/control/grant-linked-storage" {
      let obj = parse(body)
      let pk = string(obj["package_key"])
      guard !pk.isEmpty else { return json(400, ["ok": false, "error": "package_key required"]) }
      return json(200, ["ok": true, "package_key": pk])
    }
    if method == "POST" && path == "/control/reject-pair" {
      let obj = parse(body)
      let offerId = string(obj["offer_id"])
      guard !offerId.isEmpty else { return json(400, ["ok": false, "error": "offer_id required"]) }
      host.rejectPair(offerId: offerId)
      return json(200, ["ok": true])
    }
    if method == "POST" && path == "/control/request-mine-claim" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let targetDeviceId = string(obj["target_device_id"])
      let targetName = string(obj["target_name"])
      let fromDeviceId = string(obj["from_device_id"]).isEmpty
        ? host.anonymousId : string(obj["from_device_id"])
      guard !peer.isEmpty, !targetDeviceId.isEmpty else {
        return json(400, ["ok": false, "error": "peer_origin and target_device_id required"])
      }
      do {
        let claimId = try host.requestMineClaim(
          peerOrigin: peer,
          targetDeviceId: targetDeviceId,
          targetName: targetName.isEmpty ? "设备" : targetName,
          fromDeviceId: fromDeviceId
        )
        return json(200, ["ok": true, "claim_id": claimId])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/accept-mine-claim" {
      let obj = parse(body)
      let claimId = string(obj["claim_id"])
      guard !claimId.isEmpty else { return json(400, ["ok": false, "error": "claim_id required"]) }
      do {
        try host.acceptMineClaim(claimId: claimId)
        return json(200, ["ok": true, "claim_id": claimId])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/reject-mine-claim" {
      let obj = parse(body)
      let claimId = string(obj["claim_id"])
      guard !claimId.isEmpty else { return json(400, ["ok": false, "error": "claim_id required"]) }
      host.rejectMineClaim(claimId: claimId)
      return json(200, ["ok": true, "claim_id": claimId])
    }
    if method == "POST" && path == "/control/take-mine-claim-resolved" {
      let obj = parse(body)
      let claimId = string(obj["claim_id"])
      let resolved: MineClaimBroker.ResolvedOutgoing?
      if claimId.isEmpty {
        resolved = host.listResolvedMineClaims().first.flatMap {
          host.takeResolvedMineClaim($0.claimId)
        }
      } else {
        resolved = host.takeResolvedMineClaim(claimId)
      }
      if let r = resolved {
        return json(
          200,
          [
            "ok": true,
            "resolved": [
              "claim_id": r.claimId,
              "accepted": r.accepted,
              "peer_origin": r.peerOrigin,
              "target_device_id": r.targetDeviceId,
              "target_name": r.targetName,
              "peer_device_id": r.peerDeviceId,
              "peer_name": r.peerName,
              "peer_anonymous_id": r.peerAnonymousId,
            ] as [String: Any],
          ]
        )
      }
      return json(200, ["ok": true, "resolved": NSNull()])
    }

    if method == "POST" && path == "/control/share-lan-start" {
      do {
        let r = try host.startShareLan()
        return json(200, ["ok": true, "ssid": r.ssid, "password": r.password])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/share-lan-stop" {
      host.stopShareLan()
      return json(200, ["ok": true])
    }
    if method == "POST" && path == "/control/share-lan-status" {
      return json(200, [
        "ok": true,
        "active": host.shareLanActive,
        "ssid": host.shareLanSsid,
        "password": host.shareLanPassword,
      ])
    }
    if method == "POST" && path == "/control/peer-token" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let token = host.pairsBroker.token(for: peer) ?? ""
      return json(200, ["ok": true, "token": token])
    }
    if method == "POST" && path == "/control/set-peer-token" {
      let obj = parse(body)
      let token = string(obj["peer_owner_token"])
      host.setPeerOwnerToken(token)
      return json(200, ["ok": true, "auto_align": !token.isEmpty])
    }
    if method == "POST" && path == "/control/align" {
      let obj = parse(body)
      let peer = string(obj["peer_origin"]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let token = string(obj["owner_token"])
      do {
        let r = try host.alignNow(
          peerOrigin: peer,
          ownerToken: token.isEmpty ? nil : token
        )
        return json(200, ["ok": true, "applied": r.applied, "exported": r.exported])
      } catch {
        return json(502, ["ok": false, "error": error.localizedDescription])
      }
    }
    if method == "POST" && path == "/control/storage/set" {
      let obj = parse(body)
      let pk = string(obj["package_key"])
      let key = string(obj["key"])
      let value = string(obj["value"])
      let sync = StorageSync.parse(string(obj["sync"]))
      guard !pk.isEmpty, !key.isEmpty else {
        return json(400, ["ok": false, "error": "package_key and key required"])
      }
      store.setStorage(packageKey: pk, key: key, value: value, sync: sync)
      return json(200, ["ok": true, "sync": sync.rawValue])
    }
    if method == "POST" && path == "/control/install" {
      let obj = parse(body)
      let pack = (obj["package"] as? [String: Any]) ?? obj
      do {
        let app = try store.install(pack: pack)
        return json(
          200,
          [
            "ok": true,
            "package_key": app.packageKey,
            "name": app.name,
            "entry": app.entry,
          ]
        )
      } catch {
        return json(400, ["ok": false, "error": error.localizedDescription])
      }
    }
    return json(404, ["ok": false, "error": "not found"])
  }

  private func resolvePeerToken(_ peer: String) -> String? {
    if let t = host.pairsBroker.token(for: peer), !t.isEmpty { return t }
    if !host.peerOwnerToken.isEmpty { return host.peerOwnerToken }
    return nil
  }

  private func parse(_ body: String) -> [String: Any] {
    guard let data = body.data(using: .utf8),
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return [:] }
    return obj
  }

  private func string(_ any: Any?) -> String {
    if let s = any as? String { return s }
    if let n = any as? NSNumber { return n.stringValue }
    return ""
  }

  private func json(_ status: Int, _ obj: [String: Any]) -> (Int, String) {
    let data = (try? JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])) ?? Data()
    return (status, String(data: data, encoding: .utf8) ?? "{}")
  }
}
