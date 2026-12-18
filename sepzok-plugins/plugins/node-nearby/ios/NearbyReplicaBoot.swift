import UIKit

enum NearbyReplicaBoot {
    static func install() {
        ShellPeerSlots.bind.append { handler, root in
            start(handler: handler, root: root)
        }
    }

    private static func start(handler: AssetSchemeHandler, root: RootViewController) {
        do {
            let dataRoot = WorkspaceAppCatalog.defaultRoot()
            try FileManager.default.createDirectory(at: dataRoot, withIntermediateDirectories: true)
            let store = PackageStore(root: PackageStore.defaultRoot())
            let host = ReplicaHost(store: store, workspaceRoot: dataRoot, preferences: .standard)
            host.hostSlotReady = { slot in
                switch slot {
                case "speech.mic":
                    return UIApplication.shared.applicationState == .active
                case "session.data":
                    return SessionDataHttp.probeHealth()
                default:
                    return false
                }
            }
            host.onHostRpc = { [weak handler] slot, method, body in
                dispatchHostRpc(slot: slot, method: method, body: body, speech: handler?.speech)
            }
            host.onHostSessionConsent = { [weak root] slot, sessionId in
                guard let root else { return false }
                return promptSensorConsent(root: root, slot: slot, sessionId: sessionId)
            }
            host.onSessionDataSpacePick = { spaces in
                promptSessionSpacePick(spaces: spaces)
            }
            try host.start(preferLan: true, expose: false)
            let rpc = OpenAppReplicaRpc(host: host)
            ShellPeerSlots.replicaRpc = { method, body in
                rpc.rpc(method: method, bodyJson: body)
            }
            ShellPeerSlots.shutdown.append { host.stop() }
            let line =
                "[Sepzok iOS] replica ready origin=\(host.origin) port=\(host.port) lan=\(LanAddress.firstIPv4() ?? "(none)")\n"
            fputs(line, stderr)
            fflush(stderr)
            appendReplicaDebug(line)
        } catch {
            let line = "[Sepzok iOS] replica start failed: \(error.localizedDescription)\n"
            fputs(line, stderr)
            fflush(stderr)
            appendReplicaDebug(line)
        }
    }

    private static func appendReplicaDebug(_ line: String) {
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
        guard let url = dir?.appendingPathComponent("replica-debug.log") else { return }
        let data = Data(line.utf8)
        if FileManager.default.fileExists(atPath: url.path) {
            if let handle = try? FileHandle(forWritingTo: url) {
                defer { try? handle.close() }
                try? handle.seekToEnd()
                try? handle.write(contentsOf: data)
            }
        } else {
            try? data.write(to: url)
        }
    }

    private static func dispatchHostRpc(
        slot: String,
        method: String,
        body: [String: Any],
        speech: SpeechRecordCore?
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
        case "speech.mic":
            guard let speech else {
                raw = PocketJSON.stringify([
                    "ok": false,
                    "status": 501,
                    "body": ["error": "slot_unavailable", "slot": slot],
                ])
                break
            }
            switch method {
            case "snapshot", "oneshot":
                raw = speech.rpc(method: method == "oneshot" ? "oneshot" : "snapshot", bodyJson: bodyJson)
            case "available", "status":
                raw = speech.rpc(method: "available", bodyJson: "{}")
            default:
                raw = PocketJSON.stringify([
                    "ok": false,
                    "status": 400,
                    "body": ["error": "unknown_method", "method": method],
                ])
            }
        case "session.data":
            return SessionDataHttp.dispatch(method: method, body: body)
        case "chat.reply":
            raw = OnDeviceStub.llmRpc(method: method, bodyJson: bodyJson)
        case "vision.ocr":
            raw = OnDeviceStub.ocrRpc(method: method, bodyJson: bodyJson)
        case "image.generate":
            raw = OnDeviceStub.imageRpc(method: method, bodyJson: bodyJson)
        case "speech.asr", "speech.tts":
            raw = OnDeviceStub.speechInferRpc(method: method, bodyJson: bodyJson)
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

    private static func promptSensorConsent(root: RootViewController, slot: String, sessionId: String) -> Bool {
        if slot == "speech.mic" || slot == "device.camera" {
            let session = MineHostCapabilityMesh.getSession(sessionId)
            let requester = session?.callerName?.trimmingCharacters(in: .whitespacesAndNewlines)
            let name = (requester?.isEmpty == false ? requester : nil) ?? "其他设备"
            let purpose = slot == "device.camera" ? "拍照" : "录音"
            return root.requestSensorCapture(
                slot: slot,
                sessionId: sessionId,
                requester: name,
                purpose: purpose
            )
        }
        let title = "允许其它我的设备使用本机会话空间？"
        let message = "仅限已加入「我的设备」的手机或电脑。"
        return presentBlockingAlert(root: root, title: title, message: message, confirm: "允许", cancel: "拒绝")
    }

    private static func promptSessionSpacePick(spaces: [(String, String)]) -> String? {
        if spaces.isEmpty { return nil }
        if spaces.count == 1 { return spaces[0].0 }
        return spaces[0].0
    }

    private static func presentBlockingAlert(
        root: RootViewController,
        title: String,
        message: String,
        confirm: String,
        cancel: String
    ) -> Bool {
        let sem = DispatchSemaphore(value: 0)
        var allowed = false
        let present: () -> Void = {
            let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: cancel, style: .cancel) { _ in
                allowed = false
                sem.signal()
            })
            alert.addAction(UIAlertAction(title: confirm, style: .default) { _ in
                allowed = true
                sem.signal()
            })
            root.present(alert, animated: true)
        }
        if Thread.isMainThread {
            return false
        }
        DispatchQueue.main.async(execute: present)
        _ = sem.wait(timeout: .now() + 120)
        return allowed
    }
}
