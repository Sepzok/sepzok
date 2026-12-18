import AppKit
import Foundation
import SepzokStoreCore
import UserNotifications
import WebKit

final class AssetSchemeHandler: NSObject, WKURLSchemeHandler {
  static let assetDomain = BridgeScript.assetDomain

  private let gateway: GatewayCore
  private let hostBridgeToken: String
  var captureVisibleHandler: (() -> String)?
  var presentingWindow: (() -> NSWindow?)?
  var oauthEmit: ((String) -> Void)?
  private var oauthKeep: NSObject?
  var openAppReplicaRpc: ((String, String?) -> String)?
  var cloudCapRpc: ((String, String?) -> String)?

  private let dataStore = DataStoreCore()
  private let publicFile = PublicFileStore()
  private let userFile = UserFileStore()
  let clipboard = ClipboardCore()
  let device = DeviceCore()
  let keepAlive = TaskKeepAliveCore()
  let speech = SpeechRecordCore()
  var permission = PermissionCore()
  var hostHttp = HostHttpCore()

  init(gateway: GatewayCore, hostBridgeToken: String) {
    self.gateway = gateway
    self.hostBridgeToken = hostBridgeToken
    super.init()
    DeliveryCache.clear()
  }

  func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
    guard let request = urlSchemeTask.request as URLRequest?,
          let url = request.url
    else {
      urlSchemeTask.didFailWithError(NSError(domain: "AssetSchemeHandler", code: 400))
      return
    }

    let path = url.path.isEmpty ? "/" : url.path
    let method = request.httpMethod?.uppercased() ?? "GET"

    if method == "POST" && path.hasPrefix("/__sepzok/") {
      routeRpc(path: path, request: request, task: urlSchemeTask)
      return
    }
    if method == "GET" && path.hasPrefix("/delivery/") {
      serveDelivery(path: path, urlSchemeTask: urlSchemeTask)
      return
    }
    serveStaticFile(path: path, urlSchemeTask: urlSchemeTask)
  }

  private func serveDelivery(path: String, urlSchemeTask: WKURLSchemeTask) {
    let header = urlSchemeTask.request.value(forHTTPHeaderField: HostAssetBridgeGate.tokenHeader)
    if !HostAssetBridgeGate.accepted(token: header, expected: hostBridgeToken) {
      respondError(urlSchemeTask, status: 403, message: "仅宿主页面可调用（缺少 host bridge token）")
      return
    }
    let rest = String(path.dropFirst("/delivery/".count))
    let id = rest.split(separator: "/").first.map(String.init) ?? ""
    guard let fileURL = DeliveryCache.resolve(id: id),
          let data = try? Data(contentsOf: fileURL)
    else {
      respondError(urlSchemeTask, status: 404, message: "Not found")
      return
    }
    let response = HTTPURLResponse(
      url: urlSchemeTask.request.url!,
      statusCode: 200,
      httpVersion: "HTTP/1.1",
      headerFields: [
        "Content-Type": DeliveryCache.contentType(id: id),
        "Access-Control-Allow-Origin": hostPageOrigin,
      ]
    )!
    urlSchemeTask.didReceive(response)
    urlSchemeTask.didReceive(data)
    urlSchemeTask.didFinish()
  }

  private let stoppedLock = NSLock()
  /// 仅登记在途的后台任务；页面取消（stop）即移除，回包时不在名单内就不再回。
  private var inflightTasks = Set<ObjectIdentifier>()
  private let speechQueue = DispatchQueue(
    label: "com.sepzok.app.speech-rpc", qos: .userInitiated)
  private let replicaQueue = DispatchQueue(
    label: "app.sepzok.replica-rpc", qos: .userInitiated, attributes: .concurrent)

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

  /// 任务已被页面取消时再回包会抛 ObjC 异常；在途名单里取走成功才允许回包。
  private func takeInflight(_ task: WKURLSchemeTask) -> Bool {
    stoppedLock.lock()
    defer { stoppedLock.unlock() }
    return inflightTasks.remove(ObjectIdentifier(task)) != nil
  }

  private func routeRpc(path: String, request: URLRequest, task: WKURLSchemeTask) {
    let name = String(path.dropFirst("/__sepzok/".count))
    switch name {
    case "gatewayRpc":
      handleGatewayRpc(request, task)
    case "systemColorScheme":
      let dark = NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
      respondJSON(task, text: ShellRpc.ok(["colorScheme": dark ? "dark" : "light"]))
    case "captureVisible":
      handleCaptureVisible(request, task)
    case "memoryInfo":
      guard acceptHostToken(request, task) != nil else { return }
      respondText(task, text: MemoryInfoCore.json(), mimeType: "application/json")
    case "peekLastCrash":
      guard acceptHostToken(request, task) != nil else { return }
      respondText(task, text: NativeCrashLog.peek(), mimeType: "application/json")
    case "peekCrashRing":
      guard acceptHostToken(request, task) != nil else { return }
      respondText(task, text: NativeCrashLog.peekRing(), mimeType: "application/json")
    case "consumeLastCrash":
      guard acceptHostToken(request, task) != nil else { return }
      respondText(task, text: NativeCrashLog.consume(), mimeType: "application/json")
    case "consumeCrashRing":
      guard acceptHostToken(request, task) != nil else { return }
      respondText(task, text: NativeCrashLog.consumeRing(), mimeType: "application/json")
    case "noteJsCrash":
      guard let bodyText = acceptHostToken(request, task) else { return }
      let payload = PocketJSON.parseObject(bodyText)["payload"] as? String ?? "{}"
      NativeCrashLog.noteJsCrash(payload)
      respondJSON(task, text: PocketJSON.stringify(["ok": true]))
    case "notifyHostFirstPaint":
      guard acceptHostToken(request, task) != nil else { return }
      respondJSON(task, text: ShellRpc.ok(["acked": true]))
    case "exitApp":
      guard acceptHostToken(request, task) != nil else { return }
      respondJSON(task, text: ShellRpc.ok(["exiting": true]))
      DispatchQueue.main.async {
        NSApp.terminate(nil)
      }
    case "openAppSettings":
      handleTokenRpc(request, task, name: "系统设置") { _, _ in
        DispatchQueue.main.async {
          if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy") {
            NSWorkspace.shared.open(url)
          }
        }
        return ShellRpc.ok(["opened": true])
      }
    case "openExternalUrl":
      handleTokenRpc(request, task, name: "外部链接") { _, bodyJson in
        let inner = PocketJSON.parseObject(bodyJson ?? "{}")
        let raw = (inner["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard raw.hasPrefix("https://"), let url = URL(string: raw) else {
          return ShellRpc.err(400, "只支持 https 链接。")
        }
        guard NSWorkspace.shared.open(url) else {
          return ShellRpc.err(500, "打开链接失败。")
        }
        return ShellRpc.ok(["opened": true])
      }
    case "dataStoreRpc":
      handleTokenRpc(request, task, name: "本机应用库桥") { method, bodyJson in
        self.dataStore.rpc(method: method, bodyJson: bodyJson)
      }
    case "secureStoreRpc":
      handleTokenRpc(request, task, name: "安全存储桥") { method, bodyJson in
        SecureStoreCore.rpc(method: method, bodyJson: bodyJson)
      }
    case "emuDevSessionRpc":
      handleTokenRpc(request, task, name: "测试会话桥") { method, bodyJson in
        EmuDevSessionHost.rpc(method: method, bodyJson: bodyJson)
      }
    case "savePublicFileRpc":
      handleTokenRpc(request, task, name: "下载目录桥") { method, bodyJson in
        self.publicFile.rpc(method: method, bodyJson: bodyJson)
      }
    case "saveUserFileRpc":
      handleTokenRpc(request, task, name: "保存到本机桥") { method, bodyJson in
        self.userFile.rpc(method: method, bodyJson: bodyJson)
      }
    case "remindRpc":
      handleTokenRpc(request, task, name: "系统提醒桥") { method, bodyJson in
        MacHostPeerSlots.remindRpc?(method, bodyJson)
          ?? Self.remindAbsent(method, bodyJson: bodyJson)
      }
    case "clipboardRpc":
      handleTokenRpc(request, task, name: "剪贴板桥") { method, bodyJson in
        self.clipboard.rpc(method: method, bodyJson: bodyJson)
      }
    case "deviceRpc":
      handleTokenRpc(request, task, name: "设备桥") { method, bodyJson in
        self.device.rpc(method: method, bodyJson: bodyJson)
      }
    case "permissionRpc":
      handleTokenRpc(request, task, name: "权限桥") { method, bodyJson in
        self.permission.rpc(method: method, bodyJson: bodyJson)
      }
    case "speechRpc":
      handleTokenRpc(request, task, name: "录音桥", background: speechQueue) {
        method, bodyJson in
        self.speech.rpc(method: method, bodyJson: bodyJson)
      }
    case "hostHttpRpc":
      handleTokenRpc(request, task, name: "宿主 HTTP 桥") { method, bodyJson in
        self.hostHttp.rpc(method: method, bodyJson: bodyJson)
      }
    case "appLogRpc":
      handleTokenRpc(request, task, name: "本机日志桥") { method, bodyJson in
        AppLogCore.shared.rpc(method: method, bodyJson: bodyJson)
      }
    case "networkAuditRpc":
      handleTokenRpc(request, task, name: "网络审计桥") { method, bodyJson in
        NetworkAuditCore.shared.rpc(method: method, bodyJson: bodyJson)
      }
    case "taskKeepAliveRpc":
      handleTokenRpc(request, task, name: "保活桥") { method, bodyJson in
        self.keepAlive.rpc(method: method, bodyJson: bodyJson)
      }
    case "speechInferRpc":
      handleTokenRpc(request, task, name: "端侧语音桥") { method, bodyJson in
        OnDeviceStub.speechInferRpc(method: method, bodyJson: bodyJson)
      }
    case "llmRpc":
      handleTokenRpc(request, task, name: "端侧模型桥") { method, bodyJson in
        OnDeviceStub.llmRpc(method: method, bodyJson: bodyJson)
      }
    case "imageRpc":
      handleTokenRpc(request, task, name: "端侧出图桥") { method, bodyJson in
        OnDeviceStub.imageRpc(method: method, bodyJson: bodyJson)
      }
    case "ocrRpc":
      handleTokenRpc(request, task, name: "端侧识字桥") { method, bodyJson in
        OnDeviceStub.ocrRpc(method: method, bodyJson: bodyJson)
      }
    case "videoRpc":
      handleTokenRpc(request, task, name: "视频剪辑桥") { method, bodyJson in
        OnDeviceStub.videoRpc(method: method, bodyJson: bodyJson)
      }
    case "detectRpc":
      handleTokenRpc(request, task, name: "端侧识别桥") { method, bodyJson in
        OnDeviceStub.detectRpc(method: method, bodyJson: bodyJson)
      }
    case "decisionRpc":
      handleTokenRpc(request, task, name: "端侧决策桥") { method, bodyJson in
        OnDeviceStub.decisionRpc(method: method, bodyJson: bodyJson)
      }
    case "assetKitRpc":
      handleTokenRpc(request, task, name: "素材包桥") { method, bodyJson in
        OnDeviceStub.assetKitRpc(method: method, bodyJson: bodyJson)
      }
    case "onDeviceMemoryRpc":
      handleTokenRpc(request, task, name: "端侧记忆桥") { method, bodyJson in
        OnDeviceStub.memoryRpc(method: method, bodyJson: bodyJson)
      }
    case "onDeviceStorageRpc":
      handleTokenRpc(request, task, name: "端侧存储桥") { method, bodyJson in
        OnDeviceStub.onDeviceStorageRpc(method: method, bodyJson: bodyJson)
      }
    case "shareOutbound":
      handleShareOutbound(request, task)
    case "oauthAppleStart":
      handleOauthAppleStart(request, task)
    case "oauthBrowserStart":
      handleOauthBrowserStart(request, task)
    case "openAppReplicaRpc":
      // 互联调用会等对端网络：后台队列执行，主线程回包，不堵页面主线程。
      handleTokenRpc(request, task, name: "Open App 互联桥", background: replicaQueue) { method, bodyJson in
        guard let replica = self.openAppReplicaRpc else {
          return ShellRpc.err(503, "互联服务未启动")
        }
        return replica(method, bodyJson)
      }
    case "cloudCapNodeRpc":
      handleTokenRpc(request, task, name: "云端节点") { method, bodyJson in
        guard let node = self.cloudCapRpc else {
          return ShellRpc.err(503, "云端节点未启动")
        }
        return node(method, bodyJson)
      }
    case "activityRpc":
      handleTokenRpc(request, task, name: name) { method, bodyJson in
        if let rpc = MacHostPeerSlots.activityRpc {
          return rpc(method, bodyJson)
        }
        if method == "available" {
          return ShellRpc.ok(["available": false])
        }
        return ShellRpc.err(501, "Mac 暂未实现：\(name)")
      }
    case "systemUiRpc", "orientationRpc", "localeRpc", "lanRpc", "packageTransferRpc",
         "alertRpc", "displayLanRpc", "motionRpc", "imeRpc":
      handleTokenRpc(request, task, name: name) { method, _ in
        if method == "available" {
          return ShellRpc.ok(["available": false])
        }
        return ShellRpc.err(501, "Mac 暂未实现：\(name)")
      }
    default:
      respondJSON(task, text: ShellRpc.err(404, "未知桥：\(name)"))
    }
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
    respondJSON(task, text: gateway.rpc(secret: secret, principal: principal, method: method, bodyJson: bodyJson))
  }

  private func handleShareOutbound(_ request: URLRequest, _ task: WKURLSchemeTask) {
    guard let bodyText = acceptHostToken(request, task) else { return }
    let json = PocketJSON.parseObject(bodyText)["payload"] as? String ?? "{}"
    let obj = PocketJSON.parseObject(json)
    let text = obj["text"] as? String ?? obj["url"] as? String ?? json
    DispatchQueue.main.async {
      let pb = NSPasteboard.general
      pb.clearContents()
      pb.setString(text, forType: .string)
    }
    respondJSON(task, text: PocketJSON.stringify(["ok": true, "copied": true]))
  }

  private func handleCaptureVisible(_ request: URLRequest, _ task: WKURLSchemeTask) {
    let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? "{}"
    let body = PocketJSON.parseObject(bodyText)
    let hostToken = body["hostToken"] as? String
    if !validHostBridgeToken(hostToken) {
      respondJSON(task, text: PocketJSON.stringify(["ok": false, "error": "缺少 host bridge token"]))
      return
    }
    guard let captureVisibleHandler else {
      respondJSON(task, text: PocketJSON.stringify(["ok": false, "error": "截图桥未就绪"]))
      return
    }
    respondJSON(task, text: captureVisibleHandler())
  }

  /// The baked macOS channel does not list exact alarms.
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
      if read > 0 { data.append(buffer, count: read) } else { break }
    }
    return data
  }

  private func serveStaticFile(path: String, urlSchemeTask: WKURLSchemeTask) {
    let relPath: String
    if path == "/" || path == "/index.html" {
      relPath = "index.html"
    } else {
      relPath = String(path.dropFirst())
    }
    guard let wwwURL = Self.resolveWwwRoot() else {
      respondError(urlSchemeTask, status: 404, message: "www bundle missing")
      return
    }
    let fileURL = wwwURL.appendingPathComponent(relPath)
    let canonicalWWW = wwwURL.standardizedFileURL.path
    let canonicalFile = fileURL.standardizedFileURL.path
    guard canonicalFile.hasPrefix(canonicalWWW + "/") || canonicalFile.hasSuffix("/index.html") else {
      respondError(urlSchemeTask, status: 403, message: "Forbidden")
      return
    }
    if !FileManager.default.fileExists(atPath: fileURL.path) {
      if relPath == "index.html" {
        let hint = """
        <!doctype html><meta charset="utf-8"><title>Sepzok</title>
        <body style="font:16px/1.4 -apple-system,sans-serif;padding:2rem">
        <h1>随造桌面</h1>
        <p>SPA 尚未同步。在仓库根目录运行：</p>
        <pre>npm run sync:macos</pre>
        <p>然后重新启动应用。</p>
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

  static func resolveWwwRoot() -> URL? {
    if let env = ProcessInfo.processInfo.environment["SEPZOK_MAC_WWW"], !env.isEmpty {
      let url = URL(fileURLWithPath: env, isDirectory: true)
      if FileManager.default.fileExists(atPath: url.path) { return url }
    }
    // Dev Sources tree before Bundle.module — SPM copies www at build time and
    // that snapshot goes stale while watch sync updates Sources/.../www.
    let cwd = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
    let candidates = [
      cwd.appendingPathComponent("apps/macos-store/Sources/SepzokStore/www"),
      cwd.appendingPathComponent("Sources/SepzokStore/www"),
      cwd.appendingPathComponent("www"),
    ]
    for c in candidates {
      let index = c.appendingPathComponent("index.html")
      if FileManager.default.fileExists(atPath: index.path) { return c }
    }
    if let resource = Bundle.module.url(forResource: "www", withExtension: nil) {
      return resource
    }
    if let main = Bundle.main.resourceURL?.appendingPathComponent("www", isDirectory: true),
       FileManager.default.fileExists(atPath: main.appendingPathComponent("index.html").path)
    {
      return main
    }
    return nil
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

  private func handleOauthAppleStart(_ request: URLRequest, _ task: WKURLSchemeTask) {
    guard acceptHostToken(request, task) != nil else { return }
    let emit = oauthEmit
    DispatchQueue.main.async { [weak self] in
      guard let self, let window = self.presentingWindow?() else {
        emit?(authPayload(ok: false, code: "cancelled", verifyToken: nil))
        return
      }
      self.oauthKeep = AuthSurface.oauthApple(window) { json in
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
      guard let self, let window = self.presentingWindow?() else {
        emit?(authPayload(ok: false, code: "cancelled", verifyToken: nil))
        return
      }
      self.oauthKeep = AuthSurface.oauthBrowser(url, window) { json in
        emit?(json)
      }
    }
    respondText(task, text: "1", mimeType: "text/plain; charset=utf-8")
  }

  /// Nil after a 403. The body is returned so the caller does not read the stream twice.
  private func acceptHostToken(_ request: URLRequest, _ task: WKURLSchemeTask) -> String? {
    let bodyText = String(data: requestBodyData(request) ?? Data(), encoding: .utf8) ?? ""
    let body = PocketJSON.parseObject(bodyText)
    let token = HostAssetBridgeGate.presentedToken(
      bodyToken: body["hostToken"] as? String,
      headerToken: request.value(forHTTPHeaderField: HostAssetBridgeGate.tokenHeader)
    )
    if HostAssetBridgeGate.accepted(token: token, expected: hostBridgeToken) {
      return bodyText
    }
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
