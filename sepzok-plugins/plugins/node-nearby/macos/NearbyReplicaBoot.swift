import AppKit
import Foundation

enum NearbyReplicaBoot {
  static func install() {
    MacHostPeerSlots.startPeerServices = { handler in
      start(handler: handler)
    }
  }

  private static func start(handler: AssetSchemeHandler) -> (() -> Void)? {
    var replicaAdopted = false
    var replica: ReplicaHost?
    var replicaControl: ReplicaControlServer?
    var replicaOwnerMetaURL: URL?
    var replicaOwnerLockURL: URL?

    do {
      let dataRoot = WorkspaceAppCatalog.defaultRoot()
      try FileManager.default.createDirectory(at: dataRoot, withIntermediateDirectories: true)
      let existingMeta = ReplicaOwnerAdopt.readMeta(dataRoot: dataRoot)
      if let control = ReplicaOwnerAdopt.controlBase(from: existingMeta),
         ReplicaOwnerAdopt.controlAlive(control)
      {
        replicaAdopted = true
        let rpc = OpenAppReplicaRpc(controlBase: control)
        handler.openAppReplicaRpc = { method, bodyJson in rpc.rpc(method: method, bodyJson: bodyJson) }
        fputs("[SepzokStore] adopting live control \(control)\n", stderr)
        fflush(stderr)
      } else {
        let lockURL = ReplicaOwnerAdopt.lockURL(dataRoot: dataRoot)
        guard ReplicaOwnerAdopt.tryClaimOwnerLock(lockURL) else {
          fputs(
            "[SepzokStore] replica-owner.lock held and control unreachable; not starting second owner\n",
            stderr
          )
          fflush(stderr)
          throw ReplicaError.message("replica owner lock held")
        }
        replicaOwnerLockURL = lockURL
        let store = PackageStore(root: PackageStore.defaultRoot())
        guard let prefs = UserDefaults(suiteName: ReplicaOwnerAdopt.productPrefsSuite) else {
          throw ReplicaError.message("product prefs suite failed")
        }
        let host = ReplicaHost(store: store, preferences: prefs)
        host.hostSlotReady = { slot in
          if slot == "session.data" {
            return SessionDataHttp.probeHealth()
          }
          return false
        }
        host.onHostRpc = { slot, method, body in
          Self.dispatchHostRpc(slot: slot, method: method, body: body)
        }
        host.onSessionDataSpacePick = { spaces in
          Self.promptSessionSpacePick(spaces: spaces)
        }
        host.onHostSessionConsent = { slot, sessionId in
          Self.promptSensorConsent(slot: slot, sessionId: sessionId)
        }
        try host.start(preferLan: true, expose: false)
        replica = host
        let rpc = OpenAppReplicaRpc(host: host)
        handler.openAppReplicaRpc = { method, bodyJson in rpc.rpc(method: method, bodyJson: bodyJson) }
        let control = try ReplicaControlServer(host: host, store: store)
        replicaControl = control
        let meta: [String: Any] = [
          "ok": true,
          "origin": host.origin,
          "owner_token": host.ownerToken,
          "anonymous_id": host.anonymousId,
          "short_code": OapBeacon.shortCode(anonymousId: host.anonymousId),
          "control": "http://127.0.0.1:\(control.port)",
          "data_dir": dataRoot.path,
          "ble_owner": true,
        ]
        let metaURL = ReplicaOwnerAdopt.metaURL(dataRoot: dataRoot)
        let metaData = try JSONSerialization.data(withJSONObject: meta, options: [.sortedKeys])
        try metaData.write(to: metaURL)
        replicaOwnerMetaURL = metaURL
      }
    } catch {
      fputs("[SepzokStore] replica start: \(error.localizedDescription)\n", stderr)
      fflush(stderr)
    }

    return {
      if !replicaAdopted {
        replica?.stop()
        replicaControl = nil
        if let meta = replicaOwnerMetaURL {
          try? FileManager.default.removeItem(at: meta)
        }
        if let lock = replicaOwnerLockURL {
          try? FileManager.default.removeItem(at: lock)
        }
      }
    }
  }

  private static func dispatchHostRpc(
    slot: String,
    method: String,
    body: [String: Any]
  ) -> [String: Any] {
    let bodyJson: String?
    if let data = try? JSONSerialization.data(withJSONObject: body),
       let s = String(data: data, encoding: .utf8)
    {
      bodyJson = s
    } else {
      bodyJson = "{}"
    }
    let raw: String
    switch slot {
    case "chat.reply":
      raw = OnDeviceStub.llmRpc(method: method, bodyJson: bodyJson)
    case "vision.ocr":
      raw = OnDeviceStub.ocrRpc(method: method, bodyJson: bodyJson)
    case "image.generate":
      raw = OnDeviceStub.imageRpc(method: method, bodyJson: bodyJson)
    case "speech.asr", "speech.tts":
      raw = OnDeviceStub.speechInferRpc(method: method, bodyJson: bodyJson)
    case "speech.mic":
      raw = PocketJSON.stringify([
        "ok": false,
        "status": 501,
        "body": [
          "error": "这台电脑还不能把麦克风录音发给其它设备",
          "code": "slot_unavailable",
          "slot": slot,
        ],
      ])
    case "device.camera":
      raw = PocketJSON.stringify([
        "ok": false,
        "status": 501,
        "body": [
          "error": "这台电脑还不能把相机画面发给其它设备",
          "code": "slot_unavailable",
          "slot": slot,
        ],
      ])
    case "session.data":
      return SessionDataHttp.dispatch(method: method, body: body)
    default:
      raw = PocketJSON.stringify([
        "ok": false,
        "status": 501,
        "body": ["error": "slot_unavailable", "slot": slot],
      ])
    }
    guard let data = raw.data(using: .utf8),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else {
      return [
        "ok": false,
        "status": 500,
        "body": ["error": "bad_envelope"] as [String: Any],
      ]
    }
    return obj
  }

  private static func promptSessionSpacePick(spaces: [(String, String)]) -> String? {
    if spaces.isEmpty { return nil }
    if spaces.count == 1 { return spaces[0].0 }
    let run: () -> String? = {
      let alert = NSAlert()
      alert.messageText = "选择会话空间"
      alert.informativeText = "其它我的设备上的应用要使用其中一个空间。"
      alert.alertStyle = .informational
      for (_, name) in spaces {
        alert.addButton(withTitle: name)
      }
      alert.addButton(withTitle: "取消")
      let res = alert.runModal()
      let idx = res.rawValue - NSApplication.ModalResponse.alertFirstButtonReturn.rawValue
      if idx >= 0, idx < spaces.count { return spaces[idx].0 }
      return nil
    }
    if Thread.isMainThread { return run() }
    var picked: String?
    DispatchQueue.main.sync { picked = run() }
    return picked
  }

  private static func promptSensorConsent(slot: String, sessionId: String) -> Bool {
    if slot == "speech.mic" || slot == "device.camera" {
      let session = MineHostCapabilityMesh.getSession(sessionId)
      let raw = session?.callerName?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      let name = raw.isEmpty ? "其他设备" : raw
      let purpose = slot == "device.camera" ? "拍照" : "录音"
      return SensorCaptureBridge.request(
        slot: slot,
        sessionId: sessionId,
        requester: name,
        purpose: purpose
      )
    }
    let session = MineHostCapabilityMesh.getSession(sessionId)
    let app = (session?.callerName?.isEmpty == false ? session?.callerName : nil) ?? "其它设备上的应用"
    let space = (session?.spaceName?.isEmpty == false ? session?.spaceName : nil) ?? "会话空间"
    let mode = session?.allowWrite == true ? "修改" : "查看"
    let alert = NSAlert()
    alert.messageText = "允许访问本机会话数据？"
    alert.informativeText = "「\(app)」想要\(mode)「\(space)」。仅限已加入「我的设备」的手机或电脑。"
    alert.alertStyle = .informational
    alert.addButton(withTitle: "允许")
    alert.addButton(withTitle: "拒绝")
    if Thread.isMainThread {
      return alert.runModal() == .alertFirstButtonReturn
    }
    var allowed = false
    DispatchQueue.main.sync {
      allowed = alert.runModal() == .alertFirstButtonReturn
    }
    return allowed
  }
}