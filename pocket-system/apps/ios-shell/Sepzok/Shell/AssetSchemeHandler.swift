import Foundation
import UIKit
import UserNotifications
import WebKit

enum ShellPeerSlots {
    static var lanRpc: ((String, String?) -> String)?
    static var transferRpc: ((String, String?) -> String)?
    static var displayRpc: ((String, String?) -> String)?
    static var replicaRpc: ((String, String?) -> String)?
    static var remindRpc: ((String, String?) -> String)?
    static var alertRpc: ((String, String?) -> String)?
    static var activityRpc: ((String, String?) -> String)?
    static var imeRpc: ((String, String?) -> String)?
    static var delivery: ((String) -> (Data, String)?)?
    static var prepare: [() -> Void] = []
    static var bind: [(AssetSchemeHandler, RootViewController) -> Void] = []
    static var shutdown: [() -> Void] = []

    static func prepareAll() {
        for step in prepare { step() }
    }

    static func bindAll(_ handler: AssetSchemeHandler, _ root: RootViewController) {
        for step in bind { step(handler, root) }
    }

    static func shutdownAll() {
        let stops = shutdown
        shutdown.removeAll()
        for stop in stops { stop() }
        lanRpc = nil
        transferRpc = nil
        displayRpc = nil
        replicaRpc = nil
        remindRpc = nil
        alertRpc = nil
        activityRpc = nil
        imeRpc = nil
    }
}

final class AssetSchemeHandler: NSObject, WKURLSchemeHandler {
    static let assetDomain = BridgeScript.assetDomain

    private let gateway: GatewayCore
    private let hostBridgeToken: String
    private var pendingSharePayload: String?
    private let shareLock = NSLock()
    /// Root VC applies preferredStatusBarStyle + top safe-area strip.
    var systemUiHandler: ((String, String?) -> String)?
    /// Root VC captures WKWebView JPEG (must not main.sync from this handler).
    var captureVisibleHandler: (() -> String)?
    var orientation: OrientationBridge?
    var locale: LocaleBridge?
    var shareBridge: ShareBridge?
    var pinBridge: PinShortcutBridge?
    var clipboard = ClipboardCore()
    var device = DeviceCore()
    var permission: PermissionCore?
    var speech = SpeechRecordCore()
    var hostHttp: HostHttpCore?
    var keepAlive = TaskKeepAliveCore()
    var motion = MotionCore()
    /// Weak presenting VC provider for share / pin UI.
    var presentingProvider: (() -> UIViewController?)?
    /// Page event for a finished carrier login. The scheme thread must not wait on it.
    #if SEPZOK_FUSION
    var fusionEmit: ((String) -> Void)?
    #endif
    /// Page event for a finished system sign-in. The scheme thread must not wait on it.
    var oauthEmit: ((String) -> Void)?
    /// Page event for a store purchase step. The scheme thread must not wait on it.
    var storeEmit: ((String) -> Void)?
    private var oauthKeep: NSObject?
    private let dataStore = DataStoreCore()
    private let publicFile = PublicFileStore()
    private let userFile = UserFileStore()

    private let stoppedLock = NSLock()
    /// In-flight async scheme tasks; drop response if the page cancelled (stop).
    private var inflightTasks = Set<ObjectIdentifier>()
    private let replicaQueue = DispatchQueue(
        label: "com.sepzok.app.replica-rpc", qos: .userInitiated, attributes: .concurrent)
    /// AVAudioEngine.inputNode must not run inside WebKit's sync URL-scheme IPC on main
    /// (AudioToolbox RPC timeout → SIGABRT on Simulator). Reply when capture is ready.
    private let speechQueue = DispatchQueue(
        label: "com.sepzok.app.speech-rpc", qos: .userInitiated)

    init(gateway: GatewayCore, hostBridgeToken: String) {
        self.gateway = gateway
        self.hostBridgeToken = hostBridgeToken
        super.init()
        ShellPeerSlots.prepareAll()
    }

    func setPendingSharePayload(_ payload: String?) {
        shareLock.lock()
        pendingSharePayload = payload
        shareLock.unlock()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let request = urlSchemeTask.request as URLRequest?,
              let url = request.url else {
            urlSchemeTask.didFailWithError(NSError(domain: "AssetSchemeHandler", code: 400))
            return
        }

        let path = url.path.isEmpty ? "/" : url.path
        let method = request.httpMethod?.uppercased() ?? "GET"

        #if SEPZOK_FUSION
        if method == "POST" && path == "/__sepzok/fusionAuthAvailable" {
            handleFusionAuthAvailable(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/fusionAuthStart" {
            handleFusionAuthStart(request, urlSchemeTask)
            return
        }
        #endif
        if method == "POST" && path == "/__sepzok/oauthAppleStart" {
            handleOauthAppleStart(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/oauthBrowserStart" {
            handleOauthBrowserStart(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/storePurchaseAvailable" {
            handleStorePurchaseAvailable(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/storePurchaseProducts" {
            handleStorePurchaseProducts(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/storePurchaseStart" {
            handleStorePurchaseStart(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/storePurchaseRestore" {
            guard let text = acceptHostToken(request, urlSchemeTask) else { return }
            guard let id = PocketJSON.parseObject(text)["restoreRequest"] as? String, !id.isEmpty else {
                respondText(urlSchemeTask, text: "0", mimeType: "text/plain; charset=utf-8")
                return
            }
            let emit = storeEmit
            StoreSurface.restore { json in
                var result = PocketJSON.parseObject(json)
                result["restoreRequest"] = id
                emit?(PocketJSON.stringify(result))
            }
            respondText(urlSchemeTask, text: "1", mimeType: "text/plain; charset=utf-8")
            return
        }
        if method == "POST" && path == "/__sepzok/storePurchasePending" {
            handleStorePurchasePending(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/storePurchaseFinish" {
            handleStorePurchaseFinish(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/gatewayRpc" {
            handleGatewayRpc(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/shareOutbound" {
            handleShareOutbound(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/consumeSharePayload" {
            handleConsumeSharePayload(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/systemColorScheme" {
            respondJSON(urlSchemeTask, text: ShellRpc.ok(["colorScheme": RootViewController.systemColorScheme()]))
            return
        }
        if method == "POST" && path == "/__sepzok/systemUiRpc" {
            handleSystemUiRpc(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/lanRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "局域网桥") { method, bodyJson in
                ShellPeerSlots.lanRpc?(method, bodyJson)
                    ?? ShellRpc.err(503, "局域网桥未就绪")
            }
            return
        }
        if method == "POST" && path == "/__sepzok/packageTransferRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "传包桥") { method, bodyJson in
                ShellPeerSlots.transferRpc?(method, bodyJson)
                    ?? ShellRpc.err(503, "传包桥未就绪")
            }
            return
        }
        if method == "POST" && path == "/__sepzok/alertRpc" {
            handleAlertRpc(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/orientationRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "方向桥") { method, bodyJson in
                self.orientation?.rpc(method: method, bodyJson: bodyJson)
                    ?? ShellRpc.err(503, "方向桥未就绪")
            }
            return
        }
        if method == "POST" && path == "/__sepzok/rewardedAdRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "激励视频桥") { method, _ in
                Self.rewardedAbsent(method)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/localeRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "语言桥") { method, bodyJson in
                self.locale?.rpc(method: method, bodyJson: bodyJson)
                    ?? ShellRpc.err(503, "语言桥未就绪")
            }
            return
        }
        if method == "POST" && path == "/__sepzok/canPinShortcut" {
            let can = pinBridge?.canPinShortcut() ?? false
            respondJSON(urlSchemeTask, text: ShellRpc.ok(["canPin": can]))
            return
        }
        if method == "POST" && path == "/__sepzok/isShortcutPinned" {
            // iOS cannot query home-screen shortcuts; guided pin only.
            guard acceptHostToken(request, urlSchemeTask) != nil else { return }
            respondJSON(urlSchemeTask, text: ShellRpc.ok(["pinned": false]))
            return
        }
        if method == "POST" && path == "/__sepzok/pinShortcut" {
            handlePinShortcut(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/captureVisible" {
            handleCaptureVisible(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/memoryInfo" {
            guard acceptHostToken(request, urlSchemeTask) != nil else { return }
            respondText(urlSchemeTask, text: MemoryInfoCore.json(), mimeType: "application/json")
            return
        }
        if method == "POST" && path == "/__sepzok/peekLastCrash" {
            guard acceptHostToken(request, urlSchemeTask) != nil else { return }
            respondText(urlSchemeTask, text: NativeCrashLog.peek(), mimeType: "application/json")
            return
        }
        if method == "POST" && path == "/__sepzok/peekCrashRing" {
            guard acceptHostToken(request, urlSchemeTask) != nil else { return }
            respondText(urlSchemeTask, text: NativeCrashLog.peekRing(), mimeType: "application/json")
            return
        }
        if method == "POST" && path == "/__sepzok/consumeLastCrash" {
            guard acceptHostToken(request, urlSchemeTask) != nil else { return }
            respondText(urlSchemeTask, text: NativeCrashLog.consume(), mimeType: "application/json")
            return
        }
        if method == "POST" && path == "/__sepzok/consumeCrashRing" {
            guard acceptHostToken(request, urlSchemeTask) != nil else { return }
            respondText(urlSchemeTask, text: NativeCrashLog.consumeRing(), mimeType: "application/json")
            return
        }
        if method == "POST" && path == "/__sepzok/noteJsCrash" {
            guard let bodyText = acceptHostToken(request, urlSchemeTask) else { return }
            let payload = PocketJSON.parseObject(bodyText)["payload"] as? String ?? "{}"
            NativeCrashLog.noteJsCrash(payload)
            respondJSON(urlSchemeTask, text: PocketJSON.stringify(["ok": true]))
            return
        }
        if method == "POST" && path == "/__sepzok/notifyHostFirstPaint" {
            // No last-frame splash on iOS launch screen; ack for SPA parity.
            guard acceptHostToken(request, urlSchemeTask) != nil else { return }
            respondJSON(urlSchemeTask, text: ShellRpc.ok(["acked": true]))
            return
        }
        if method == "POST" && path == "/__sepzok/openAppSettings" {
            handleOpenAppSettings(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/openExternalUrl" {
            handleOpenExternalUrl(request, urlSchemeTask)
            return
        }
        if method == "POST" && path == "/__sepzok/dataStoreRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "本机应用库桥") { method, bodyJson in
                self.dataStore.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/savePublicFileRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "下载目录桥") { method, bodyJson in
                self.publicFile.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/saveUserFileRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "保存到本机桥") { method, bodyJson in
                self.userFile.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/secureStoreRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "安全存储桥") { method, bodyJson in
                SecureStoreCore.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/emuDevSessionRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "测试登录桥") { method, bodyJson in
                EmuDevSession.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/remindRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "系统提醒桥") { method, bodyJson in
                ShellPeerSlots.remindRpc?(method, bodyJson)
                    ?? Self.remindAbsent(method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/clipboardRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "剪贴板桥") { method, bodyJson in
                self.clipboard.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/deviceRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "设备桥") { method, bodyJson in
                self.device.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/permissionRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "权限桥") { method, bodyJson in
                self.permission?.rpc(method: method, bodyJson: bodyJson)
                    ?? ShellRpc.err(503, "权限桥未就绪")
            }
            return
        }
        if method == "POST" && path == "/__sepzok/speechRpc" {
            // Prefer speechRpcStart (async XHR). Sync XHR + AudioUnit on main deadlocks
            // (SimulatorTrampoline TCC dialog → AudioToolbox RPC timeout → SIGABRT).
            handleTokenRpc(
                request, urlSchemeTask, name: "录音桥", background: speechQueue
            ) { method, bodyJson in
                guard PlistPrivacy.microphone else {
                    return ShellRpc.err(503, "当前渠道未启用录音")
                }
                return self.speech.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/displayLanRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "投屏桥") { method, bodyJson in
                ShellPeerSlots.displayRpc?(method, bodyJson)
                    ?? ShellRpc.err(503, "投屏桥未就绪")
            }
            return
        }
        if method == "POST" && path == "/__sepzok/openAppReplicaRpc" {
            // Peer wait can block; run off the scheme-handler thread and reply on main.
            handleTokenRpc(
                request, urlSchemeTask, name: "Open App 互联桥", background: replicaQueue
            ) { method, bodyJson in
                guard let replica = ShellPeerSlots.replicaRpc else {
                    return ShellRpc.err(503, "互联服务未启动")
                }
                return replica(method, bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/hostHttpRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "宿主 HTTP 桥") { method, bodyJson in
                self.hostHttp?.rpc(method: method, bodyJson: bodyJson)
                    ?? ShellRpc.err(503, "宿主 HTTP 桥未就绪")
            }
            return
        }
        if method == "POST" && path == "/__sepzok/appLogRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "本机日志桥") { method, bodyJson in
                AppLogCore.shared.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/networkAuditRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "网络审计桥") { method, bodyJson in
                NetworkAuditCore.shared.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/taskKeepAliveRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "保活桥") { method, bodyJson in
                self.keepAlive.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/activityRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "计步桥") { method, bodyJson in
                ShellPeerSlots.activityRpc?(method, bodyJson)
                    ?? Self.activityAbsent(method)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/motionRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "体感桥") { method, bodyJson in
                self.motion.rpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/imeRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "输入法桥") { method, bodyJson in
                ShellPeerSlots.imeRpc?(method, bodyJson)
                    ?? Self.imeAbsent(method)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/speechInferRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "端侧语音桥") { method, bodyJson in
                OnDeviceStub.speechInferRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/llmRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "端侧模型桥") { method, bodyJson in
                OnDeviceStub.llmRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/imageRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "端侧出图桥") { method, bodyJson in
                OnDeviceStub.imageRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/ocrRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "端侧识字桥") { method, bodyJson in
                OnDeviceStub.ocrRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/videoRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "视频剪辑桥") { method, bodyJson in
                OnDeviceStub.videoRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/detectRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "端侧识别桥") { method, bodyJson in
                OnDeviceStub.detectRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/decisionRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "端侧决策桥") { method, bodyJson in
                OnDeviceStub.decisionRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/assetKitRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "素材包桥") { method, bodyJson in
                OnDeviceStub.assetKitRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/onDeviceMemoryRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "端侧记忆桥") { method, bodyJson in
                OnDeviceStub.memoryRpc(method: method, bodyJson: bodyJson)
            }
            return
        }
        if method == "POST" && path == "/__sepzok/onDeviceStorageRpc" {
            handleTokenRpc(request, urlSchemeTask, name: "端侧存储桥") { method, bodyJson in
                OnDeviceStub.onDeviceStorageRpc(method: method, bodyJson: bodyJson)
            }
            return
        }

        if method == "GET" && path.hasPrefix("/delivery/") {
            serveDelivery(path: path, urlSchemeTask: urlSchemeTask)
            return
        }

        serveStaticFile(path: path, urlSchemeTask: urlSchemeTask)
    }

    private func serveDelivery(path: String, urlSchemeTask: WKURLSchemeTask) {
        let header = urlSchemeTask.request.value(forHTTPHeaderField: "X-Sepzok-Host-Token")
        if !validHostBridgeToken(header) {
            respondError(urlSchemeTask, status: 403, message: "仅宿主页面可调用（缺少 host bridge token）")
            return
        }
        let rest = String(path.dropFirst("/delivery/".count))
        let id = rest.split(separator: "/").first.map(String.init) ?? ""
        guard let found = ShellPeerSlots.delivery?(id) else {
            respondError(urlSchemeTask, status: 404, message: "Not found")
            return
        }
        let (data, mime) = found
        let response = HTTPURLResponse(
            url: urlSchemeTask.request.url!,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": mime,
                "Access-Control-Allow-Origin": hostPageOrigin,
            ]
        )!
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        stoppedLock.lock()
        inflightTasks.remove(ObjectIdentifier(urlSchemeTask))
        stoppedLock.unlock()
    }

    private func markInflight(_ task: WKURLSchemeTask) {
        stoppedLock.lock()
        inflightTasks.insert(ObjectIdentifier(task))
        stoppedLock.unlock()
    }

    private func takeInflight(_ task: WKURLSchemeTask) -> Bool {
        stoppedLock.lock()
        defer { stoppedLock.unlock() }
        return inflightTasks.remove(ObjectIdentifier(task)) != nil
    }

    private func handleGatewayRpc(_ request: URLRequest, _ task: WKURLSchemeTask) {
        let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? "{}"
        let body = PocketJSON.parseObject(bodyText)
        let hostToken = body["hostToken"] as? String
        let secret = body["secret"] as? String
        let principal = body["principal"] as? String
        let method = (body["method"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let bodyJson = body["bodyJson"] as? String ?? "{}"

        if method.isEmpty {
            respondJSON(task, text: ShellRpc.err(400, "缺少 method"))
            return
        }
        if method != "health" && !validHostBridgeToken(hostToken) {
            respondJSON(task, text: ShellRpc.err(403, "仅宿主页面可调用网关桥（缺少 host bridge token）"))
            return
        }

        let result = gateway.rpc(secret: secret, principal: principal, method: method, bodyJson: bodyJson)
        respondJSON(task, text: result)
    }

    private func handleShareOutbound(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard let bodyText = acceptHostToken(request, task) else { return }
        let json = PocketJSON.parseObject(bodyText)["payload"] as? String ?? "{}"
        shareBridge?.presentingProvider = presentingProvider
        let result = shareBridge?.shareOutbound(json: json)
            ?? PocketJSON.stringify(["ok": false, "error": "分享桥未就绪"])
        respondJSON(task, text: result)
    }

    /// Sync XHR to custom schemes often puts the body in `httpBodyStream`, not `httpBody`.
    private func requestBodyData(_ request: URLRequest) -> Data? {
        if let body = request.httpBody { return body }
        guard let stream = request.httpBodyStream else { return nil }
        stream.open()
        defer { stream.close() }
        var data = Data()
        let bufferSize = 4096
        let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: bufferSize)
        defer { buffer.deallocate() }
        while stream.hasBytesAvailable {
            let read = stream.read(buffer, maxLength: bufferSize)
            if read > 0 {
                data.append(buffer, count: read)
            } else {
                break
            }
        }
        return data
    }

    private func handleConsumeSharePayload(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard acceptHostToken(request, task) != nil else { return }
        shareLock.lock()
        let payload = pendingSharePayload ?? ""
        pendingSharePayload = nil
        shareLock.unlock()
        respondText(task, text: payload, mimeType: "application/json")
    }

    private func handleSystemUiRpc(_ request: URLRequest, _ task: WKURLSchemeTask) {
        let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? "{}"
        let body = PocketJSON.parseObject(bodyText)
        let hostToken = body["hostToken"] as? String
        let method = (body["method"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let bodyJson = body["bodyJson"] as? String

        if !validHostBridgeToken(hostToken) {
            respondJSON(task, text: ShellRpc.err(403, "仅宿主页面可调用状态栏桥（缺少 host bridge token）"))
            return
        }
        if method.isEmpty {
            respondJSON(task, text: ShellRpc.err(400, "缺少 method"))
            return
        }
        guard let handler = systemUiHandler else {
            respondJSON(task, text: ShellRpc.err(503, "状态栏桥未就绪"))
            return
        }
        let result = handler(method, bodyJson)
        respondJSON(task, text: result)
    }

    /// The baked iOS channel does not list full-screen alerts.
    private static func alertAbsent(_ method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "requestPermission":
            return ShellRpc.ok(["pending": true])
        case "available":
            return ShellRpc.ok([
                "present": false,
                "scheduleNative": false,
                "canScheduleExact": false,
                "notificationsEnabled": notificationsEnabled(),
                "canUseFullScreenIntent": false,
                "backgroundReliable": false,
                "needsSettings": [] as [String],
            ])
        case "schedule":
            return ShellRpc.err(403, "当前安装包不能全屏提醒")
        case "cancel":
            return ShellRpc.ok(["cancelled": false])
        case "cancelAll":
            let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if appId.isEmpty { return ShellRpc.err(400, "缺少 appId") }
            return ShellRpc.ok(["count": 0])
        case "clearStore":
            return ShellRpc.ok(["count": 0])
        case "list":
            return ShellRpc.ok(["alerts": [] as [Any]])
        default:
            return ShellRpc.err(400, "未知全屏提醒方法：\(method)")
        }
    }

    /// The baked iOS channel does not list exact alarms.
    private static func remindAbsent(_ method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "requestPermission":
            return ShellRpc.ok(["pending": true])
        case "available":
            return ShellRpc.ok([
                "present": false,
                "scheduleNative": false,
                "canScheduleExact": false,
                "notificationsEnabled": notificationsEnabled(),
                "needsSettings": [] as [String],
            ])
        case "present", "schedule":
            return ShellRpc.err(403, "当前安装包不能系统提醒")
        case "cancel":
            return ShellRpc.ok(["cancelled": false])
        case "cancelAll":
            let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if appId.isEmpty { return ShellRpc.err(400, "缺少 appId") }
            return ShellRpc.ok(["count": 0])
        case "clearStore":
            return ShellRpc.ok(["count": 0])
        case "list":
            return ShellRpc.ok(["reminders": [] as [Any]])
        default:
            return ShellRpc.err(400, "未知系统提醒方法：\(method)")
        }
    }

    private static func notificationsEnabled() -> Bool {
        let sem = DispatchSemaphore(value: 0)
        var enabled = false
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                enabled = true
            default:
                enabled = false
            }
            sem.signal()
        }
        _ = sem.wait(timeout: .now() + 3)
        return enabled
    }

    /// The baked iOS channel does not list a rewarded-ad network.
    private static func rewardedAbsent(_ method: String) -> String {
        switch method {
        case "configured":
            return ShellRpc.ok(["configured": false])
        case "provider":
            return ShellRpc.ok(["provider": ""])
        case "show":
            return ShellRpc.err(503, "激励视频未配置")
        default:
            return ShellRpc.err(404, "未知 method: \(method)")
        }
    }

    /// The baked iOS channel does not list the input method.
    private static func imeAbsent(_ method: String) -> String {
        if method == "status" {
            return ShellRpc.ok([
                "available": false,
                "enabled": false,
                "current": false,
                "engineInstalled": false,
                "asrPackId": "",
                "asrReady": false,
                "micGranted": false,
                "presenceLevel": 50,
                "title": "",
                "holdLabel": "",
                "readyHint": "",
                "claimedAppId": "",
                "currentKeyboardAppId": "",
                "keyboardApps": [] as [Any],
                "hasKeyboard": false,
                "inputViewActive": false,
                "secret": false,
                "inputType": 0,
                "keyboardHeightPx": 280,
                "secretPad": true,
                "keySound": true,
                "keyHaptics": true,
                "surface": "none",
            ])
        }
        return ShellRpc.err(403, "当前安装包没有输入法")
    }

    /// The baked iOS channel does not list the pedometer plugin.
    private static func activityAbsent(_ method: String) -> String {
        switch method {
        case "available":
            return ShellRpc.ok(["steps": false, "source": NSNull()])
        case "getSteps":
            return ShellRpc.ok(["ok": false, "reason": "unsupported"])
        default:
            return ShellRpc.err(400, "未知运动方法：\(method)")
        }
    }

    private func handleTokenRpc(
        _ request: URLRequest,
        _ task: WKURLSchemeTask,
        name: String,
        background: DispatchQueue? = nil,
        invoke: @escaping (String, String?) -> String
    ) {
        let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? "{}"
        let body = PocketJSON.parseObject(bodyText)
        let hostToken = body["hostToken"] as? String
        let method = (body["method"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let bodyJson = body["bodyJson"] as? String

        if !validHostBridgeToken(hostToken) {
            respondJSON(task, text: ShellRpc.err(403, "仅宿主页面可调用\(name)（缺少 host bridge token）"))
            return
        }
        if method.isEmpty {
            respondJSON(task, text: ShellRpc.err(400, "缺少 method"))
            return
        }
        guard let background else {
            respondJSON(task, text: invoke(method, bodyJson))
            return
        }
        markInflight(task)
        background.async { [weak self] in
            let text = invoke(method, bodyJson)
            DispatchQueue.main.async {
                guard let self else { return }
                guard self.takeInflight(task) else { return }
                self.respondJSON(task, text: text)
            }
        }
    }

    private func handleAlertRpc(_ request: URLRequest, _ task: WKURLSchemeTask) {
        let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? "{}"
        let body = PocketJSON.parseObject(bodyText)
        let hostToken = body["hostToken"] as? String
        let method = (body["method"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let bodyJson = body["bodyJson"] as? String

        if !validHostBridgeToken(hostToken) {
            respondJSON(task, text: ShellRpc.err(403, "仅宿主页面可调用全屏提醒桥（缺少 host bridge token）"))
            return
        }
        if method.isEmpty {
            respondJSON(task, text: ShellRpc.err(400, "缺少 method"))
            return
        }
        respondJSON(
            task,
            text: ShellPeerSlots.alertRpc?(method, bodyJson)
                ?? Self.alertAbsent(method, bodyJson: bodyJson)
        )
    }

    private func handleOpenAppSettings(_ request: URLRequest, _ task: WKURLSchemeTask) {
        let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? "{}"
        let body = PocketJSON.parseObject(bodyText)
        let hostToken = body["hostToken"] as? String
        if !validHostBridgeToken(hostToken) {
            respondJSON(task, text: ShellRpc.err(403, "仅宿主页面可打开系统设置（缺少 host bridge token）"))
            return
        }
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
        }
        respondJSON(task, text: ShellRpc.ok(["opened": true]))
    }

    private func handleOpenExternalUrl(_ request: URLRequest, _ task: WKURLSchemeTask) {
        let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? "{}"
        let body = PocketJSON.parseObject(bodyText)
        let hostToken = body["hostToken"] as? String
        if !validHostBridgeToken(hostToken) {
            respondJSON(task, text: ShellRpc.err(403, "仅宿主页面可打开外部链接（缺少 host bridge token）"))
            return
        }
        let raw = (body["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard raw.hasPrefix("https://"), let url = URL(string: raw) else {
            respondJSON(task, text: ShellRpc.err(400, "只支持 https 链接。"))
            return
        }
        markInflight(task)
        DispatchQueue.main.async { [weak self] in
            UIApplication.shared.open(url, options: [:]) { opened in
                guard let self, self.takeInflight(task) else { return }
                self.respondJSON(
                    task,
                    text: opened ? ShellRpc.ok(["opened": true]) : ShellRpc.err(500, "打开链接失败。")
                )
            }
        }
    }

    private func handleCaptureVisible(_ request: URLRequest, _ task: WKURLSchemeTask) {
        let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? "{}"
        let body = PocketJSON.parseObject(bodyText)
        let hostToken = body["hostToken"] as? String
        if !validHostBridgeToken(hostToken) {
            respondJSON(
                task,
                text: PocketJSON.stringify([
                    "ok": false,
                    "error": "仅宿主页面可截取画面（缺少 host bridge token）",
                ])
            )
            return
        }
        guard let captureVisibleHandler else {
            respondJSON(
                task,
                text: PocketJSON.stringify(["ok": false, "error": "截图桥未就绪"])
            )
            return
        }
        respondJSON(task, text: captureVisibleHandler())
    }

    private func handlePinShortcut(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard let bodyText = acceptHostToken(request, task) else { return }
        let body = PocketJSON.parseObject(bodyText)
        let appId = body["appId"] as? String ?? ""
        let label = body["label"] as? String ?? ""
        let icon = body["iconBase64"] as? String
        pinBridge?.presentingProvider = presentingProvider
        let result = pinBridge?.pinShortcut(appId: appId, label: label, iconBase64: icon)
            ?? ShellRpc.err(503, "快捷方式桥未就绪")
        respondJSON(task, text: result)
    }

    private func serveStaticFile(path: String, urlSchemeTask: WKURLSchemeTask) {
        let relPath: String
        if path == "/" || path == "/index.html" {
            relPath = "index.html"
        } else {
            relPath = String(path.dropFirst())
        }

        guard let wwwURL = Bundle.main.resourceURL?.appendingPathComponent("www", isDirectory: true) else {
            respondError(urlSchemeTask, status: 404, message: "www bundle missing")
            return
        }

        let fileURL = wwwURL.appendingPathComponent(relPath)
        let canonicalWWW = wwwURL.standardizedFileURL.path
        let canonicalFile = fileURL.standardizedFileURL.path
        guard canonicalFile.hasPrefix(canonicalWWW + "/") || canonicalFile == canonicalWWW + "/index.html" || canonicalFile.hasSuffix("/index.html") else {
            respondError(urlSchemeTask, status: 403, message: "Forbidden")
            return
        }

        if !FileManager.default.fileExists(atPath: fileURL.path) {
            if relPath == "index.html" {
                let hint = """
                <!doctype html><meta charset="utf-8"><title>Sepzok</title>
                <body style="font:16px/1.4 -apple-system,sans-serif;padding:2rem">
                <h1>Sepzok</h1>
                <p>SPA 尚未同步。在仓库根目录运行：</p>
                <pre>npm run sync:ios</pre>
                <p>然后重新 Run。</p>
                </body>
                """
                respondText(urlSchemeTask, text: hint, mimeType: "text/html; charset=utf-8")
                return
            }
            respondError(urlSchemeTask, status: 404, message: "Not found")
            return
        }
        guard let data = try? Data(contentsOf: fileURL) else {
            respondError(urlSchemeTask, status: 404, message: "Not found")
            return
        }

        let mime = mimeType(for: relPath)
        let response = HTTPURLResponse(
            url: urlSchemeTask.request.url!,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": mime, "Access-Control-Allow-Origin": hostPageOrigin]
        )!
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    private func mimeType(for path: String) -> String {
        let ext = (path as NSString).pathExtension.lowercased()
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "ico": return "image/x-icon"
        case "wasm": return "application/wasm"
        default: return "application/octet-stream"
        }
    }

    private var hostPageOrigin: String {
        "\(BridgeScript.scheme)://\(BridgeScript.assetDomain)"
    }

    #if SEPZOK_FUSION
    private func handleFusionAuthAvailable(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard acceptHostToken(request, task) != nil else { return }
        let ready = AuthSurface.fusionAvailable() ? "1" : "0"
        respondText(task, text: ready, mimeType: "text/plain; charset=utf-8")
    }

    private func handleFusionAuthStart(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard let bodyText = acceptHostToken(request, task) else { return }
        let body = PocketJSON.parseObject(bodyText)
        let schemeCode = body["schemeCode"] as? String ?? ""
        let authToken = body["authToken"] as? String ?? ""
        let apiBase = body["apiBase"] as? String ?? ""
        let deviceId = body["deviceId"] as? String ?? ""
        let inviteCode = body["inviteCode"] as? String ?? ""
        guard AuthSurface.fusionAvailable() else {
            respondText(task, text: "0", mimeType: "text/plain; charset=utf-8")
            return
        }
        let emit = fusionEmit
        DispatchQueue.main.async { [weak self] in
            guard let presenter = self?.presentingProvider?() else {
                emit?(authPayload(ok: false, code: "cancelled", verifyToken: nil))
                return
            }
            AuthSurface.fusionStart(schemeCode, authToken, apiBase, deviceId, inviteCode, presenter) { json in
                emit?(json)
            }
        }
        respondText(task, text: "1", mimeType: "text/plain; charset=utf-8")
    }
    #endif

    private func handleOauthAppleStart(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard acceptHostToken(request, task) != nil else { return }
        let emit = oauthEmit
        DispatchQueue.main.async { [weak self] in
            guard let self, let presenter = self.presentingProvider?() else {
                emit?(authPayload(ok: false, code: "cancelled", verifyToken: nil))
                return
            }
            self.oauthKeep = AuthSurface.oauthApple(presenter) { json in
                emit?(json)
            }
        }
        respondText(task, text: "1", mimeType: "text/plain; charset=utf-8")
    }

    private func handleOauthBrowserStart(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard let bodyText = acceptHostToken(request, task) else { return }
        let raw = PocketJSON.parseObject(bodyText)["url"] as? String ?? ""
        guard let url = URL(string: raw), url.scheme == "https" else {
            respondText(task, text: "0", mimeType: "text/plain; charset=utf-8")
            return
        }
        let emit = oauthEmit
        DispatchQueue.main.async { [weak self] in
            guard let self, let presenter = self.presentingProvider?() else {
                emit?(authPayload(ok: false, code: "cancelled", verifyToken: nil))
                return
            }
            self.oauthKeep = AuthSurface.oauthBrowser(url, presenter) { json in
                emit?(json)
            }
        }
        respondText(task, text: "1", mimeType: "text/plain; charset=utf-8")
    }

    private func handleStorePurchaseAvailable(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard acceptHostToken(request, task) != nil else { return }
        let ready = StoreSurface.available() ? "1" : "0"
        respondText(task, text: ready, mimeType: "text/plain; charset=utf-8")
    }

    private func handleStorePurchaseProducts(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard let bodyText = acceptHostToken(request, task) else { return }
        let body = PocketJSON.parseObject(bodyText)
        let raw = body["productIds"] as? [Any] ?? []
        let ids = raw.compactMap { $0 as? String }
        let requestID = body["catalogRequest"] as? String
        let emit: (String) -> Void = { [storeEmit] json in
            guard let requestID else {
                storeEmit?(json)
                return
            }
            var result = PocketJSON.parseObject(json)
            result["catalogRequest"] = requestID
            storeEmit?(PocketJSON.stringify(result))
        }
        DispatchQueue.main.async { [weak self] in
            guard let presenter = self?.presentingProvider?() else {
                emit(storePurchasePayload(ok: false, phase: "failed", code: "unavailable"))
                return
            }
            StoreSurface.products(ids, presenter) { json in
                emit(json)
            }
        }
        respondText(task, text: "1", mimeType: "text/plain; charset=utf-8")
    }

    private func handleStorePurchaseStart(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard let bodyText = acceptHostToken(request, task) else { return }
        let body = PocketJSON.parseObject(bodyText)
        let productId = body["productId"] as? String ?? ""
        let appAccountToken = body["appAccountToken"] as? String ?? ""
        let emit = storeEmit
        DispatchQueue.main.async { [weak self] in
            guard let presenter = self?.presentingProvider?() else {
                emit?(storePurchasePayload(ok: false, phase: "failed", code: "unavailable"))
                return
            }
            StoreSurface.purchase(productId, appAccountToken, presenter) { json in
                emit?(json)
            }
        }
        respondText(task, text: "1", mimeType: "text/plain; charset=utf-8")
    }

    private func handleStorePurchasePending(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard acceptHostToken(request, task) != nil else { return }
        respondText(task, text: StoreSurface.pendingJSON(), mimeType: "application/json; charset=utf-8")
    }

    private func handleStorePurchaseFinish(_ request: URLRequest, _ task: WKURLSchemeTask) {
        guard let bodyText = acceptHostToken(request, task) else { return }
        let transactionId = PocketJSON.parseObject(bodyText)["transactionId"] as? String ?? ""
        DispatchQueue.main.async {
            StoreSurface.finish(transactionId)
        }
        respondText(task, text: "1", mimeType: "text/plain; charset=utf-8")
    }

    /// Nil after a 403. The body is returned so the caller does not read the stream twice.
    private func acceptHostToken(_ request: URLRequest, _ task: WKURLSchemeTask) -> String? {
        let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? ""
        let body = PocketJSON.parseObject(bodyText)
        let token = (body["hostToken"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            ?? request.value(forHTTPHeaderField: "X-Sepzok-Host-Token").flatMap { $0.isEmpty ? nil : $0 }
        if validHostBridgeToken(token) { return bodyText }
        respondJSON(task, text: ShellRpc.err(403, "仅宿主页面可调用（缺少 host bridge token）"))
        return nil
    }

    private func validHostBridgeToken(_ token: String?) -> Bool {
        guard let token, !token.isEmpty else { return false }
        return token == hostBridgeToken
    }

    private func respondJSON(_ task: WKURLSchemeTask, text: String) {
        respondText(task, text: text, mimeType: "application/json; charset=utf-8")
    }

    private func respondText(_ task: WKURLSchemeTask, text: String, mimeType: String) {
        let data = Data(text.utf8)
        let response = HTTPURLResponse(
            url: task.request.url!,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": mimeType, "Access-Control-Allow-Origin": hostPageOrigin]
        )!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    private func respondError(_ task: WKURLSchemeTask, status: Int, message: String) {
        let data = Data(message.utf8)
        let response = HTTPURLResponse(
            url: task.request.url!,
            statusCode: status,
            httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": "text/plain; charset=utf-8"]
        )!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }
}
