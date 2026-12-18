import Foundation
import SepzokStoreCore

/// SPA `openAppReplicaRpc` — same method names as Android `OpenAppReplicaCore`.
/// Local host when this process owns the desk beacon; controlBase when adopting.
final class OpenAppReplicaRpc {
  private let host: ReplicaHost?
  private let controlBase: String?

  init(host: ReplicaHost) {
    self.host = host
    self.controlBase = nil
  }

  init(controlBase: String) {
    self.host = nil
    var base = controlBase.trimmingCharacters(in: .whitespacesAndNewlines)
    while base.hasSuffix("/") { base.removeLast() }
    self.controlBase = base
  }

  func rpc(method: String, bodyJson: String?) -> String {
    if let controlBase {
      return controlRpc(method: method, bodyJson: bodyJson, base: controlBase)
    }
    guard let host else {
      return ShellRpc.err(503, "副本服务未启动")
    }
    do {
      let body = ShellRpc.parseBody(bodyJson)
      switch method {
      case "available":
        return ShellRpc.ok(["available": LanAddress.firstIPv4() != nil])
      case "start", "startListen":
        try host.start(preferLan: true, expose: false)
        return ShellRpc.ok(statusBody(host))
      case "setExposed":
        let on = (body["exposed"] as? Bool) ?? true
        if on {
          if !host.running {
            try host.start(preferLan: true, expose: true)
          } else {
            host.setExposed(true)
          }
        } else {
          host.setExposed(false)
        }
        return ShellRpc.ok(statusBody(host))
      case "setDiscoverTransport":
        let transport = string(body["transport"])
        if transport != ReplicaHost.transportBle && transport != ReplicaHost.transportLan {
          return ShellRpc.err(400, "transport must be ble or lan_multicast")
        }
        host.setDiscoverTransport(transport)
        return ShellRpc.ok(statusBody(host))
      case "setDiscoverChannels":
        let ble = (body["ble"] as? Bool) ?? true
        let lan = (body["lan"] as? Bool) ?? true
        host.setDiscoverChannels(ble: ble, lan: lan)
        return ShellRpc.ok(statusBody(host))
      case "stop":
        host.stop()
        return ShellRpc.ok(["ok": true])
      case "status":
        return ShellRpc.ok(statusBody(host))
      case "setPeerToken":
        let token = string(body["peer_owner_token"])
        host.setPeerOwnerToken(token)
        return ShellRpc.ok([
          "ok": true,
          "auto_align": !token.isEmpty,
        ])
      case "notePeer":
        let peer = trimSlash(string(body["peer_origin"]))
        if peer.isEmpty {
          return ShellRpc.err(400, "peer_origin required")
        }
        if peer == host.origin {
          return ShellRpc.ok(["ok": true, "ignored": true])
        }
        host.notePeer(
          peer,
          anonymousId: string(body["anonymous_id"]),
          shortCode: string(body["short_code"]),
          viaScan: (body["via_scan"] as? Bool) ?? true
        )
        return ShellRpc.ok(["ok": true, "origin": peer])
      case "requestPair":
        let peer = trimSlash(string(body["peer_origin"]))
        if peer.isEmpty {
          return ShellRpc.err(400, "peer_origin required")
        }
        let code = try host.requestPair(peerOrigin: peer)
        return ShellRpc.ok([
          "ok": true,
          "peer_origin": peer,
          "pair_code": code,
        ])
      case "connect":
        let peer = trimSlash(string(body["peer_origin"]))
        if peer.isEmpty {
          return ShellRpc.err(400, "peer_origin required")
        }
        let live = host.ensureReachableBondOrigin(peer)
        guard host.probePeerReachable(live, forceFresh: true) else {
          return ShellRpc.err(503, "对端局域网未通：请先进入同一网络后再连接")
        }
        let r = try host.connect(peerOrigin: live)
        return ShellRpc.ok([
          "ok": true,
          "applied": r.applied,
          "exported": r.exported,
          "origin": live,
          "resolved": live != peer,
        ])
      case "acceptPair":
        let offerId = string(body["offer_id"])
        let auto = (body["auto_connect"] as? Bool) ?? true
        let affinity = PairBroker.normalizeAffinity(string(body["affinity"]))
        if offerId.isEmpty {
          return ShellRpc.err(400, "offer_id required")
        }
        try host.acceptPair(offerId: offerId, autoConnect: auto, affinity: affinity)
        return ShellRpc.ok([
          "ok": true,
          "offer_id": offerId,
          "auto_connect": auto || affinity == PairBroker.affinityFrequent,
          "affinity": affinity,
        ])
      case "setAutoConnect":
        let peer = trimSlash(string(body["peer_origin"]))
        let enabled = (body["auto_connect"] as? Bool) ?? true
        if peer.isEmpty || !host.pairsBroker.isPaired(peer) {
          return ShellRpc.err(400, "peer_origin required or not trusted")
        }
        host.setAutoConnect(peerOrigin: peer, enabled: enabled)
        return ShellRpc.ok([
          "ok": true,
          "auto_connect": host.pairsBroker.autoConnect(for: peer),
          "affinity": host.pairsBroker.affinity(for: peer),
        ])
      case "setPeerAffinity":
        let peer = trimSlash(string(body["peer_origin"]))
        let affinity = PairBroker.normalizeAffinity(string(body["affinity"]))
        if peer.isEmpty || !host.pairsBroker.isPaired(peer) {
          return ShellRpc.err(400, "peer_origin required or not trusted")
        }
        host.setPeerAffinity(peerOrigin: peer, affinity: affinity)
        return ShellRpc.ok([
          "ok": true,
          "affinity": host.pairsBroker.affinity(for: peer),
          "auto_connect": host.pairsBroker.autoConnect(for: peer),
        ])
      case "forgetPeer":
        let peer = trimSlash(string(body["peer_origin"]))
        if peer.isEmpty {
          return ShellRpc.err(400, "peer_origin required")
        }
        host.forgetPeer(peerOrigin: peer)
        return ShellRpc.ok(["ok": true, "peer_origin": peer])
      case "rejectPair":
        let offerId = string(body["offer_id"])
        if offerId.isEmpty {
          return ShellRpc.err(400, "offer_id required")
        }
        host.rejectPair(offerId: offerId)
        return ShellRpc.ok(["ok": true])
      case "requestMineClaim":
        let peer = trimSlash(string(body["peer_origin"]))
        let targetDeviceId = string(body["target_device_id"])
        let targetName = string(body["target_name"])
        let fromDeviceId = string(body["from_device_id"]).isEmpty
          ? host.anonymousId : string(body["from_device_id"])
        if peer.isEmpty || targetDeviceId.isEmpty {
          return ShellRpc.err(400, "peer_origin and target_device_id required")
        }
        let claimId = try host.requestMineClaim(
          peerOrigin: peer,
          targetDeviceId: targetDeviceId,
          targetName: targetName.isEmpty ? "设备" : targetName,
          fromDeviceId: fromDeviceId
        )
        return ShellRpc.ok(["ok": true, "claim_id": claimId])
      case "acceptMineClaim":
        let claimId = string(body["claim_id"])
        if claimId.isEmpty {
          return ShellRpc.err(400, "claim_id required")
        }
        try host.acceptMineClaim(claimId: claimId)
        return ShellRpc.ok(["ok": true, "claim_id": claimId])
      case "rejectMineClaim":
        let claimId = string(body["claim_id"])
        if claimId.isEmpty {
          return ShellRpc.err(400, "claim_id required")
        }
        host.rejectMineClaim(claimId: claimId)
        return ShellRpc.ok(["ok": true, "claim_id": claimId])
      case "takeMineClaimResolved":
        let claimId = string(body["claim_id"])
        let resolved: MineClaimBroker.ResolvedOutgoing?
        if claimId.isEmpty {
          resolved = host.listResolvedMineClaims().first.flatMap {
            host.takeResolvedMineClaim($0.claimId)
          }
        } else {
          resolved = host.takeResolvedMineClaim(claimId)
        }
        if let r = resolved {
          return ShellRpc.ok([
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
          ])
        }
        return ShellRpc.ok(["ok": true, "resolved": NSNull()])
      case "listOffers":
        let offers: [[String: Any]] = host.listIncomingOffers().map { o in
          [
            "offer_id": o.id,
            "from_origin": o.fromOrigin,
            "display_name": o.displayName,
            "pair_code": o.pairCode,
            "anonymous_id": o.anonymousId,
            "short_code": o.shortCode,
            "created_at": o.createdAt,
          ]
        }
        return ShellRpc.ok(["offers": offers])
      case "probePeer":
        let peer = trimSlash(string(body["peer_origin"]))
        let fresh = (body["fresh"] as? Bool) ?? false
        if peer.isEmpty {
          return ShellRpc.err(400, "peer_origin required")
        }
        if fresh {
          let live = host.ensureReachableBondOrigin(peer)
          return ShellRpc.ok([
            "ok": true,
            "reachable": host.probePeerReachable(live, forceFresh: true),
            "origin": live,
            "resolved": live != peer,
          ])
        }
        return ShellRpc.ok([
          "ok": true,
          "reachable": host.probePeerReachableCached(peer),
          "origin": peer,
          "resolved": false,
        ])
      case "peerGetJson":
        let peer = trimSlash(string(body["peer_origin"]))
        let path = string(body["path"]).trimmingCharacters(in: .whitespacesAndNewlines)
        do {
          return ShellRpc.ok(try host.peerGetJson(peerOrigin: peer, path: path))
        } catch {
          let msg = (error as NSError).localizedDescription
          return ShellRpc.err((error as NSError).code == 400 ? 400 : 503, msg)
        }
      case "pushLanOrigins":
        host.pushLanOriginsOverBle()
        return ShellRpc.ok(["ok": true])
      case "shareLanStart":
        let r = try host.startShareLan()
        return ShellRpc.ok([
          "ok": true,
          "ssid": r.ssid,
          "password": r.password,
        ])
      case "shareLanStop":
        host.stopShareLan()
        return ShellRpc.ok(["ok": true])
      case "shareLanStatus":
        return ShellRpc.ok([
          "ok": true,
          "active": host.shareLanActive,
          "ssid": host.shareLanSsid,
          "password": host.shareLanPassword,
        ])
      case "alignNow":
        let peer = trimSlash(string(body["peer_origin"]))
        let tokenOverride = string(body["owner_token"])
        if peer.isEmpty {
          return ShellRpc.err(400, "尚未配对：请先选择设备并确认配对")
        }
        let live = host.ensureReachableBondOrigin(peer)
        guard host.probePeerReachable(live, forceFresh: true) else {
          return ShellRpc.err(503, "对端局域网未通：请先进入同一网络后再对齐")
        }
        let r = try host.alignNow(
          peerOrigin: live,
          ownerToken: tokenOverride.isEmpty ? nil : tokenOverride
        )
        return ShellRpc.ok([
          "ok": true,
          "applied": r.applied,
          "exported": r.exported,
          "origin": live,
          "resolved": live != peer,
        ])
      case "peerCatalog":
        let peer = trimSlash(string(body["peer_origin"]))
        guard let token = resolvePeerToken(peer),
              host.pairsBroker.isPaired(peer)
        else {
          return ShellRpc.err(401, "尚未配对：无法查看对端应用")
        }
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
        return ShellRpc.ok(["data": data])
      case "pullPackage":
        let peer = trimSlash(string(body["peer_origin"]))
        let pk = string(body["package_key"])
        let includeStorage = (body["include_storage"] as? Bool) ?? false
        guard let token = resolvePeerToken(peer),
              !pk.isEmpty,
              host.pairsBroker.isPaired(peer)
        else {
          return ShellRpc.err(401, "尚未配对：无法拉取应用包")
        }
        let pack = try ReplicaClient.fetchPackageJson(
          peerOrigin: peer,
          peerOwnerToken: token,
          packageKey: pk,
          includeLinkedStorage: includeStorage
        )
        let cleaned = ReplicaClient.cleanPulledPackageJson(pack, includeStorage: includeStorage)
        return ShellRpc.ok(["ok": true, "pack_json": cleaned])
      case "pushPackage":
        let peer = trimSlash(string(body["peer_origin"]))
        let packJson = string(body["pack_json"])
        guard let token = resolvePeerToken(peer),
              !packJson.isEmpty,
              host.pairsBroker.isPaired(peer)
        else {
          return ShellRpc.err(401, "尚未配对：无法推送应用包")
        }
        try ReplicaClient.pushPackageJson(
          peerOrigin: peer,
          peerOwnerToken: token,
          packJson: packJson
        )
        return ShellRpc.ok(["ok": true])
      case "invokeAction":
        let peer = trimSlash(string(body["peer_origin"]))
        let pk = string(body["package_key"])
        let action = string(body["action"])
        guard let token = resolvePeerToken(peer),
              !pk.isEmpty,
              !action.isEmpty,
              host.pairsBroker.isPaired(peer),
              MineHostCapabilityMesh.isMinePeerOrigin(peer)
        else {
          return ShellRpc.err(403, "只有「我的设备」可调用对端动作")
        }
        try ReplicaClient.invokeAction(
          peerOrigin: peer,
          peerOwnerToken: token,
          localOrigin: host.origin,
          packageKey: pk,
          action: action,
          payload: body["payload"]
        )
        return ShellRpc.ok(["ok": true])
      case "hostCapabilities":
        let peer = trimSlash(string(body["peer_origin"]))
        guard let token = resolvePeerToken(peer),
              host.pairsBroker.isPaired(peer),
              MineHostCapabilityMesh.isMinePeerOrigin(peer)
        else {
          return ShellRpc.err(403, "只有「我的设备」可查询宿主能力")
        }
        let slots = try ReplicaClient.fetchHostCapabilities(
          peerOrigin: peer,
          peerOwnerToken: token,
          localOrigin: host.origin
        )
        return ShellRpc.ok(["ok": true, "slots": slots])
      case "hostRpc":
        let peer = trimSlash(string(body["peer_origin"]))
        let slot = MineHostCapabilityMesh.rewriteHostCapabilitySlot(string(body["slot"]))
        let method = string(body["method"])
        guard let token = resolvePeerToken(peer),
              !slot.isEmpty,
              !method.isEmpty,
              host.pairsBroker.isPaired(peer),
              MineHostCapabilityMesh.isMinePeerOrigin(peer)
        else {
          return ShellRpc.err(403, "只有「我的设备」可调用宿主能力")
        }
        let rpcBody = body["body"] as? [String: Any] ?? [:]
        let res = try ReplicaClient.hostRpc(
          peerOrigin: peer,
          peerOwnerToken: token,
          localOrigin: host.origin,
          slot: slot,
          method: method,
          body: rpcBody
        )
        return ShellRpc.ok(DeliveryCache.spill(slot: slot, res: res))
      case "hostSession":
        let peer = trimSlash(string(body["peer_origin"]))
        guard let token = resolvePeerToken(peer),
              host.pairsBroker.isPaired(peer),
              MineHostCapabilityMesh.isMinePeerOrigin(peer)
        else {
          return ShellRpc.err(403, "只有「我的设备」可开传感器会话")
        }
        let res = try ReplicaClient.hostSession(
          peerOrigin: peer,
          peerOwnerToken: token,
          localOrigin: host.origin,
          body: body
        )
        return ShellRpc.ok(res)
      case "setMinePeer":
        let peer = trimSlash(string(body["peer_origin"]))
        let mine = (body["mine"] as? Bool) ?? false
        if peer.isEmpty {
          return ShellRpc.err(400, "peer_origin required")
        }
        MineHostCapabilityMesh.setMinePeerOrigin(peer, mine: mine)
        return ShellRpc.ok(["ok": true, "peer_origin": peer, "mine": mine])
      case "setHostShare":
        let allowCompute = body["allowCompute"] as? Bool
        let allowSensors = body["allowSensors"] as? Bool
        let allowSession = body["allowSession"] as? Bool
        let saved = MineHostCapabilityMesh.saveShare(
          allowCompute: allowCompute,
          allowSensors: allowSensors,
          allowSession: allowSession
        )
        return ShellRpc.ok(saved)
      case "getHostShare":
        let share = MineHostCapabilityMesh.loadShare()
        return ShellRpc.ok([
          "allowCompute": share.allowCompute,
          "allowSensors": share.allowSensors,
          "allowSession": share.allowSession,
        ])
      case "grantLinkedStorage":
        let pk = string(body["package_key"])
        if pk.isEmpty {
          return ShellRpc.err(400, "package_key required")
        }
        // Mac PackageStore accepts linked writes without a separate grant file.
        return ShellRpc.ok(["ok": true, "package_key": pk])
      case "setStorage":
        let pk = string(body["package_key"])
        let key = string(body["key"])
        let value = string(body["value"])
        let sync = StorageSync.parse(string(body["sync"]))
        if pk.isEmpty || key.isEmpty {
          return ShellRpc.err(400, "package_key and key required")
        }
        host.store.setStorage(packageKey: pk, key: key, value: value, sync: sync)
        return ShellRpc.ok([
          "ok": true,
          "package_key": pk,
          "key": key,
          "sync": sync.rawValue,
        ])
      default:
        return ShellRpc.err(400, "未知副本方法：\(method)")
      }
    } catch let err as ReplicaError {
      return ShellRpc.err(500, err.errorDescription ?? "副本服务异常")
    } catch {
      return ShellRpc.err(500, error.localizedDescription)
    }
  }

  private func resolvePeerToken(_ peer: String) -> String? {
    guard let host else { return nil }
    if let t = host.pairsBroker.token(for: peer), !t.isEmpty { return t }
    if !host.peerOwnerToken.isEmpty { return host.peerOwnerToken }
    return nil
  }

  /// Adopt mode: forward SPA RPC to the live owner's loopback control HTTP.
  private func controlRpc(method: String, bodyJson: String?, base: String) -> String {
    let body = ShellRpc.parseBody(bodyJson)
    do {
      switch method {
      case "available":
        return ShellRpc.ok(["available": true])
      case "start", "startListen", "stop":
        // Desk owner is another process — do not start/stop from the adoptee.
        let status = try controlGET(base: base, path: "/control/status")
        return ShellRpc.ok(status)
      case "status":
        return ShellRpc.ok(try controlGET(base: base, path: "/control/status"))
      case "setExposed":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/set-exposed", body: [
            "exposed": (body["exposed"] as? Bool) ?? true,
          ])
        )
      case "setDiscoverTransport":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/set-discover-transport", body: [
            "transport": string(body["transport"]),
          ])
        )
      case "setDiscoverChannels":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/set-discover-channels", body: [
            "ble": (body["ble"] as? Bool) ?? true,
            "lan": (body["lan"] as? Bool) ?? true,
          ])
        )
      case "setPeerToken":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/set-peer-token", body: [
            "peer_owner_token": string(body["peer_owner_token"]),
          ])
        )
      case "notePeer":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/note-peer", body: [
            "peer_origin": string(body["peer_origin"]),
            "anonymous_id": string(body["anonymous_id"]),
            "short_code": string(body["short_code"]),
            "via_scan": (body["via_scan"] as? Bool) ?? true,
          ])
        )
      case "requestPair":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/request-pair", body: [
            "peer_origin": string(body["peer_origin"]),
          ])
        )
      case "connect":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/connect", body: [
            "peer_origin": string(body["peer_origin"]),
          ])
        )
      case "acceptPair":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/accept-pair", body: [
            "offer_id": string(body["offer_id"]),
            "auto_connect": (body["auto_connect"] as? Bool) ?? true,
            "affinity": string(body["affinity"]),
          ])
        )
      case "setAutoConnect":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/set-auto-connect", body: [
            "peer_origin": string(body["peer_origin"]),
            "auto_connect": (body["auto_connect"] as? Bool) ?? true,
          ])
        )
      case "setPeerAffinity":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/set-peer-affinity", body: [
            "peer_origin": string(body["peer_origin"]),
            "affinity": string(body["affinity"]),
          ])
        )
      case "forgetPeer":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/forget-peer", body: [
            "peer_origin": string(body["peer_origin"]),
          ])
        )
      case "rejectPair":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/reject-pair", body: [
            "offer_id": string(body["offer_id"]),
          ])
        )
      case "requestMineClaim":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/request-mine-claim", body: body)
        )
      case "acceptMineClaim":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/accept-mine-claim", body: [
            "claim_id": string(body["claim_id"]),
          ])
        )
      case "rejectMineClaim":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/reject-mine-claim", body: [
            "claim_id": string(body["claim_id"]),
          ])
        )
      case "takeMineClaimResolved":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/take-mine-claim-resolved", body: [
            "claim_id": string(body["claim_id"]),
          ])
        )
      case "listOffers":
        let status = try controlGET(base: base, path: "/control/status")
        let offers = status["incoming_offers"] ?? []
        return ShellRpc.ok(["offers": offers])
      case "probePeer":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/probe-peer", body: [
            "peer_origin": string(body["peer_origin"]),
          ])
        )
      case "peerGetJson":
        let peer = trimSlash(string(body["peer_origin"]))
        let path = string(body["path"]).trimmingCharacters(in: .whitespacesAndNewlines)
        do {
          var bearer = ""
          if path != "/v1" {
            if let tok = try? controlPOST(base: base, path: "/control/peer-token", body: [
              "peer_origin": peer,
            ]) {
              bearer = string(tok["token"])
            }
          }
          return ShellRpc.ok(
            try ReplicaHost.peerGetJson(peerOrigin: peer, path: path, bearerToken: bearer))
        } catch {
          let msg = (error as NSError).localizedDescription
          return ShellRpc.err((error as NSError).code == 400 ? 400 : 503, msg)
        }
      case "pushLanOrigins":
        return ShellRpc.ok(try controlPOST(base: base, path: "/control/push-lan-origins", body: [:]))
      case "shareLanStart":
        return ShellRpc.ok(try controlPOST(base: base, path: "/control/share-lan-start", body: [:]))
      case "shareLanStop":
        return ShellRpc.ok(try controlPOST(base: base, path: "/control/share-lan-stop", body: [:]))
      case "shareLanStatus":
        return ShellRpc.ok(try controlPOST(base: base, path: "/control/share-lan-status", body: [:]))
      case "alignNow":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/align", body: [
            "peer_origin": string(body["peer_origin"]),
            "owner_token": string(body["owner_token"]),
          ])
        )
      case "peerCatalog":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/peer-catalog", body: [
            "peer_origin": string(body["peer_origin"]),
          ])
        )
      case "pullPackage":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/pull-package", body: [
            "peer_origin": string(body["peer_origin"]),
            "package_key": string(body["package_key"]),
            "include_storage": (body["include_storage"] as? Bool) ?? false,
          ])
        )
      case "pushPackage":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/push-package", body: [
            "peer_origin": string(body["peer_origin"]),
            "pack_json": string(body["pack_json"]),
          ])
        )
      case "invokeAction":
        var invokeBody: [String: Any] = [
          "peer_origin": string(body["peer_origin"]),
          "package_key": string(body["package_key"]),
          "action": string(body["action"]),
        ]
        if let payload = body["payload"] { invokeBody["payload"] = payload }
        return ShellRpc.ok(try controlPOST(base: base, path: "/control/invoke-action", body: invokeBody))
      case "hostCapabilities":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/host-capabilities", body: [
            "peer_origin": string(body["peer_origin"]),
          ])
        )
      case "hostRpc":
        let slot = string(body["slot"])
        return ShellRpc.ok(
          DeliveryCache.spill(
            slot: slot,
            res: try controlPOST(base: base, path: "/control/host-rpc", body: [
              "peer_origin": string(body["peer_origin"]),
              "slot": slot,
              "method": string(body["method"]),
              "body": body["body"] as? [String: Any] ?? [:],
            ])
          )
        )
      case "hostSession":
        return ShellRpc.ok(try controlPOST(base: base, path: "/control/host-session", body: body))
      case "setMinePeer":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/set-mine-peer", body: [
            "peer_origin": string(body["peer_origin"]),
            "mine": (body["mine"] as? Bool) ?? false,
          ])
        )
      case "setHostShare":
        return ShellRpc.ok(try controlPOST(base: base, path: "/control/set-host-share", body: body))
      case "getHostShare":
        return ShellRpc.ok(try controlPOST(base: base, path: "/control/get-host-share", body: [:]))
      case "grantLinkedStorage":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/grant-linked-storage", body: [
            "package_key": string(body["package_key"]),
          ])
        )
      case "setStorage":
        return ShellRpc.ok(
          try controlPOST(base: base, path: "/control/storage/set", body: body)
        )
      default:
        return ShellRpc.err(400, "未知副本方法：\(method)")
      }
    } catch let err as ControlProxyError {
      return ShellRpc.err(err.status, err.message)
    } catch {
      return ShellRpc.err(502, error.localizedDescription)
    }
  }

  private struct ControlProxyError: Error {
    let status: Int
    let message: String
  }

  private func controlGET(base: String, path: String) throws -> [String: Any] {
    try controlHTTP(method: "GET", url: base + path, body: nil)
  }

  private func controlPOST(base: String, path: String, body: [String: Any]) throws -> [String: Any] {
    let data = try JSONSerialization.data(withJSONObject: body)
    return try controlHTTP(method: "POST", url: base + path, body: data)
  }

  private func controlHTTP(method: String, url: String, body: Data?) throws -> [String: Any] {
    guard let u = URL(string: url) else { throw ReplicaError.message("bad control url") }
    var req = URLRequest(url: u)
    req.httpMethod = method
    req.timeoutInterval = 15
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
      var message = text
      if let data = text.data(using: .utf8),
         let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
         let err = obj["error"] as? String,
         !err.isEmpty
      {
        message = err
      } else if message.isEmpty {
        message = "control \(method) \(pathLast(url)) → \(status)"
      }
      throw ControlProxyError(status: status == 0 ? 502 : status, message: message)
    }
    if text.isEmpty { return ["ok": true] }
    guard let obj = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
    else { throw ReplicaError.message("invalid control json") }
    return obj
  }

  private func pathLast(_ url: String) -> String {
    URL(string: url)?.path ?? url
  }

  private func statusBody(_ host: ReplicaHost) -> [String: Any] {
    let peers: [[String: Any]] = host.listPeers().map { p in
      let paired = p.paired || host.pairsBroker.isPaired(p.origin)
      var row: [String: Any] = [
        "origin": p.origin,
        "seen_at": p.seenAt,
        "paired": paired,
        "auto_connect": host.pairsBroker.bond(for: p.origin)?.autoConnect
          ?? p.autoConnect,
        "affinity": host.pairsBroker.affinity(for: p.origin),
        "anonymous_id": p.anonymousId,
        "short_code": p.shortCode,
        "display_name": paired ? p.displayName : "",
        "label": p.label,
        "seen_via_ble": p.seenViaBle,
        "seen_via_multicast": p.seenViaMulticast,
        "seen_via_scan": p.seenViaScan,
      ]
      if let last = p.lastAlignAt {
        row["last_align_at"] = last
      } else {
        row["last_align_at"] = NSNull()
      }
      return row
    }
    let offers: [[String: Any]] = host.listIncomingOffers().map { o in
      [
        "offer_id": o.id,
        "from_origin": o.fromOrigin,
        "display_name": o.displayName,
        "pair_code": o.pairCode,
        "created_at": o.createdAt,
      ]
    }
    let mineClaims: [[String: Any]] = host.listIncomingMineClaims().map { c in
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
    let mineResolved: [[String: Any]] = host.listResolvedMineClaims().map { r in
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
    var body: [String: Any] = [
      "running": host.running,
      "exposed": host.exposed,
      "origin": host.origin,
      "port": host.port,
      "owner_token": host.ownerToken,
      "anonymous_id": host.anonymousId,
      "short_code": OapBeacon.shortCode(anonymousId: host.anonymousId),
      "display_name": host.displayName,
      "auto_align": !host.peerOwnerToken.isEmpty || !host.pairsBroker.allBonds().isEmpty,
      "peers": peers,
      "incoming_offers": offers,
      "incoming_mine_claims": mineClaims,
      "resolved_mine_claims": mineResolved,
    ]
    if let recv = host.multicastReceiveOk {
      body["multicast_receive_ok"] = recv
    } else {
      body["multicast_receive_ok"] = NSNull()
    }
    body["ble_available"] = host.bleAvailable
    body["ble_advertising"] = host.bleAdvertising
    body["discover_transport"] = host.discoverTransport
    body["discover_ble"] = host.discoverBle
    body["discover_lan"] = host.discoverLan
    body["discover_mode"] = OapBleLink.discoverMode(
      bleAvailable: host.bleAvailable,
      bleAdvertising: host.bleAdvertising,
      running: host.running,
      transport: host.discoverTransport
    )
    body["share_lan_active"] = host.shareLanActive
    body["share_lan_ssid"] = host.shareLanSsid
    body["share_lan_password"] = host.shareLanPassword
    return body
  }

  private func string(_ any: Any?) -> String {
    (any as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
  }

  private func trimSlash(_ s: String) -> String {
    var t = s
    while t.hasSuffix("/") { t.removeLast() }
    return t
  }
}
