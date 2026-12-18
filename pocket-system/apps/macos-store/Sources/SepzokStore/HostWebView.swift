import AppKit
import Foundation
import SwiftUI
import WebKit

private func macHostLog(_ message: String) {
  let line = "[SepzokStore] \(message)\n"
  fputs(line, stderr)
  fflush(stderr)
  let urls = [
    URL(fileURLWithPath: "/tmp/sepzok-store-host.log"),
    URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("sepzok-store-host.log"),
  ]
  if let data = line.data(using: .utf8) {
    for url in urls {
      if FileManager.default.fileExists(atPath: url.path) {
        if let handle = try? FileHandle(forWritingTo: url) {
          defer { try? handle.close() }
          _ = try? handle.seekToEnd()
          try? handle.write(contentsOf: data)
        }
      } else {
        try? data.write(to: url)
      }
    }
  }
}

struct HostWebView: NSViewRepresentable {
  let schemeHandler: AssetSchemeHandler
  let hostBridgeToken: String
  let hostSessionSecret: String

  func makeCoordinator() -> Coordinator {
    Coordinator(schemeHandler: schemeHandler, hostBridgeToken: hostBridgeToken, hostSessionSecret: hostSessionSecret)
  }

  func makeNSView(context: Context) -> WKWebView {
    macHostLog("makeNSView begin")
    // Reuse one WKWebView for the life of this representable — recreating
    // configs with the same scheme handler is undefined on AppKit WebKit.
    if let existing = context.coordinator.webView {
      macHostLog("makeNSView reuse")
      return existing
    }
    let config = WKWebViewConfiguration()
    config.setURLSchemeHandler(schemeHandler, forURLScheme: BridgeScript.scheme)
    macHostLog("scheme handler attached")
    let controller = config.userContentController
    // Token must exist before SPA bootHost() polls __sepzokHostBridgeToken
    // (iOS injects on didCommit; Mac also bakes it into documentStart).
    let bootJs =
      BridgeScript.documentStart
      + BridgeScript.gatewaySessionInjection(
        hostBridgeToken: hostBridgeToken,
        hostSessionSecret: hostSessionSecret,
        baseUrl: GatewayCore.nativeBaseUrl
      )
    let start = WKUserScript(
      source: bootJs,
      injectionTime: .atDocumentStart,
      forMainFrameOnly: true
    )
    controller.addUserScript(start)
    controller.add(context.coordinator, name: "sepzokMacLog")
    controller.add(context.coordinator, name: "sepzokSensorCapture")
    let consoleHook = WKUserScript(
      source: #"""
      (function(){
        function fmt(a) {
          try {
            if (a == null) return String(a);
            if (typeof a === 'string') return a;
            if (a instanceof Error) return a.name + ': ' + a.message + '\n' + (a.stack || '');
            if (typeof a === 'object') {
              var m = a.message != null ? String(a.message) : '';
              var st = a.stack != null ? String(a.stack) : '';
              if (m || st) return m + (st ? '\n' + st : '');
              try { return JSON.stringify(a); } catch (e2) { return Object.prototype.toString.call(a); }
            }
            return String(a);
          } catch (e) { return String(a); }
        }
        function send(level, args) {
          try {
            window.webkit.messageHandlers.sepzokMacLog.postMessage({
              level: level,
              msg: Array.prototype.slice.call(args).map(fmt).join(' | ')
            });
          } catch (e) {}
        }
        var c = window.console || {};
        ['log','warn','error'].forEach(function(level){
          var orig = c[level] ? c[level].bind(c) : function(){};
          c[level] = function(){ send(level, arguments); return orig.apply(null, arguments); };
        });
        window.addEventListener('error', function(ev){
          send('error', [String(ev.message || 'error'), String(ev.filename||''), ev.lineno, ev.error]);
        });
        window.addEventListener('unhandledrejection', function(ev){
          send('error', ['unhandledrejection', ev.reason]);
        });
      })();
      """#,
      injectionTime: .atDocumentStart,
      forMainFrameOnly: true
    )
    controller.addUserScript(consoleHook)
    let view = WKWebView(frame: .zero, configuration: config)
    view.navigationDelegate = context.coordinator
    #if DEBUG
    if #available(macOS 13.3, *) {
      view.isInspectable = true
    }
    #endif
    context.coordinator.webView = view
    SensorCaptureBridge.attach(view)
    schemeHandler.captureVisibleHandler = { [weak coordinator = context.coordinator] in
      coordinator?.captureJPEG() ?? PocketJSON.stringify(["ok": false, "error": "no webview"])
    }
    schemeHandler.presentingWindow = { [weak coordinator = context.coordinator] in
      coordinator?.webView?.window
    }
    schemeHandler.oauthEmit = { [weak coordinator = context.coordinator] json in
      coordinator?.emitOauth(json)
    }
    schemeHandler.speech.onChunk = { [weak coordinator = context.coordinator] event in
      coordinator?.pushSpeechRecordChunk(event)
    }
    if let www = AssetSchemeHandler.resolveWwwRoot()?.path {
      macHostLog("www=\(www)")
      context.coordinator.startWwwSyncWatch(wwwPath: www)
    } else {
      macHostLog("www root missing — run npm run watch:macos / dev:macos-store")
    }
    macHostLog("loading \(BridgeScript.scheme)://\(BridgeScript.assetDomain)/index.html")
    context.coordinator.loadStart()
    return view
  }

  func updateNSView(_ nsView: WKWebView, context: Context) {}

  final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    let schemeHandler: AssetSchemeHandler
    let hostBridgeToken: String
    let hostSessionSecret: String
    weak var webView: WKWebView?
    private var wwwStampSource: DispatchSourceFileSystemObject?
    private var wwwStampFd: Int32 = -1
    private var wwwReloadWorkItem: DispatchWorkItem?
    private var ignoreStampReloadsUntil: Date = .distantPast

    init(schemeHandler: AssetSchemeHandler, hostBridgeToken: String, hostSessionSecret: String) {
      self.schemeHandler = schemeHandler
      self.hostBridgeToken = hostBridgeToken
      self.hostSessionSecret = hostSessionSecret
    }

    deinit {
      stopWwwSyncWatch()
    }

    func loadStart() {
      // Suppress stamp-driven reload storm while we are already loading.
      ignoreStampReloadsUntil = Date().addingTimeInterval(1.2)
      let url = URL(string: "\(BridgeScript.scheme)://\(BridgeScript.assetDomain)/index.html")!
      webView?.load(URLRequest(url: url))
    }

    func emitOauth(_ json: String) {
      let js = BridgeScript.customEventInjection(
        eventName: "sepzok-oauth",
        detailJson: json
      )
      DispatchQueue.main.async { [weak self] in
        self?.webView?.evaluateJavaScript(js, completionHandler: nil)
      }
    }

    func pushSpeechRecordChunk(_ event: [String: Any]) {
      let detailJson = PocketJSON.stringify(event)
      let js = BridgeScript.customEventInjection(
        eventName: "sepzok-speech-record-chunk",
        detailJson: detailJson
      )
      DispatchQueue.main.async { [weak self] in
        self?.webView?.evaluateJavaScript(js, completionHandler: nil)
      }
    }

    /// Dev: when SPA watch rewrites www/.macos-sync-stamp, reload the page.
    func startWwwSyncWatch(wwwPath: String) {
      stopWwwSyncWatch()
      let stampPath = (wwwPath as NSString).appendingPathComponent(".macos-sync-stamp")
      if !FileManager.default.fileExists(atPath: stampPath) {
        FileManager.default.createFile(atPath: stampPath, contents: Data("0\n".utf8))
      }
      let fd = open(stampPath, O_EVTONLY)
      guard fd >= 0 else {
        macHostLog("www stamp watch open failed")
        return
      }
      wwwStampFd = fd
      let src = DispatchSource.makeFileSystemObjectSource(
        fileDescriptor: fd,
        eventMask: [.write, .rename, .delete, .extend, .attrib],
        queue: .main
      )
      src.setEventHandler { [weak self] in
        guard let self else { return }
        let flags = src.data
        // clearWww deletes the stamp; re-arm after the next write lands.
        if flags.contains(.delete) || flags.contains(.rename) {
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in
            self?.startWwwSyncWatch(wwwPath: wwwPath)
            self?.scheduleWwwReload()
          }
          return
        }
        self.scheduleWwwReload()
      }
      src.setCancelHandler {
        close(fd)
      }
      wwwStampSource = src
      src.resume()
      macHostLog("www stamp watch on \(stampPath)")
    }

    private func stopWwwSyncWatch() {
      wwwReloadWorkItem?.cancel()
      wwwReloadWorkItem = nil
      wwwStampSource?.cancel()
      wwwStampSource = nil
      wwwStampFd = -1
    }

    private func scheduleWwwReload() {
      if Date() < ignoreStampReloadsUntil { return }
      wwwReloadWorkItem?.cancel()
      let work = DispatchWorkItem { [weak self] in
        guard let self else { return }
        if Date() < self.ignoreStampReloadsUntil { return }
        macHostLog("www synced — reloading SPA")
        self.loadStart()
      }
      wwwReloadWorkItem = work
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.35, execute: work)
    }

    private func injectNativeGatewaySession(into webView: WKWebView) {
      let js = BridgeScript.gatewaySessionInjection(
        hostBridgeToken: hostBridgeToken,
        hostSessionSecret: hostSessionSecret,
        baseUrl: GatewayCore.nativeBaseUrl
      )
      webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
      macHostLog("didCommit \(webView.url?.absoluteString ?? "")")
      injectNativeGatewaySession(into: webView)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
      macHostLog("didFinish \(webView.url?.absoluteString ?? "")")
      injectNativeGatewaySession(into: webView)
      webView.evaluateJavaScript(
        "JSON.stringify({token:!!window.__sepzokHostBridgeToken,host:typeof window.SepzokMac,href:location.href,cls:document.documentElement.className})"
      ) { result, error in
        if let error {
          macHostLog("probe err \(error.localizedDescription)")
        } else {
          macHostLog("probe \(result as? String ?? String(describing: result))")
        }
      }
      #if DEBUG
      DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak webView] in
        webView?.evaluateJavaScript(
          """
          JSON.stringify({
            desktop: !!document.querySelector('[data-testid="mac-desktop"]'),
            retry: !!document.querySelector('.host-boot-retry-msg'),
            rootKids: document.getElementById('root') ? document.getElementById('root').childElementCount : -1
          })
          """
        ) { result, error in
          if let error {
            macHostLog("ui probe err \(error.localizedDescription)")
          } else {
            macHostLog("ui \(result as? String ?? String(describing: result))")
          }
        }
      }
      #endif
    }

    func webView(
      _ webView: WKWebView,
      didFail navigation: WKNavigation!,
      withError error: Error
    ) {
      macHostLog("nav fail: \(error.localizedDescription)")
    }

    func webView(
      _ webView: WKWebView,
      didFailProvisionalNavigation navigation: WKNavigation!,
      withError error: Error
    ) {
      macHostLog("provisional fail: \(error.localizedDescription)")
    }

    func userContentController(
      _ userContentController: WKUserContentController,
      didReceive message: WKScriptMessage
    ) {
      if message.name == "sepzokSensorCapture" {
        guard message.frameInfo.isMainFrame else { return }
        SensorCaptureBridge.complete(message.body, expectedToken: hostBridgeToken)
        return
      }
      guard message.name == "sepzokMacLog" else { return }
      if let body = message.body as? [String: Any] {
        let level = body["level"] as? String ?? "log"
        let msg = body["msg"] as? String ?? String(describing: message.body)
        macHostLog("js:\(level) \(msg)")
      } else {
        macHostLog("js \(message.body)")
      }
    }

    func captureJPEG() -> String {
      guard let webView else {
        return PocketJSON.stringify(["ok": false, "error": "no webview"])
      }
      let sem = DispatchSemaphore(value: 0)
      var result = PocketJSON.stringify(["ok": false, "error": "timeout"])
      // Must not call from scheme-handler thread with main.sync — take snapshot async.
      DispatchQueue.main.async {
        webView.takeSnapshot(with: nil) { image, error in
          defer { sem.signal() }
          if let error {
            result = PocketJSON.stringify(["ok": false, "error": error.localizedDescription])
            return
          }
          guard let image,
                let tiff = image.tiffRepresentation,
                let rep = NSBitmapImageRep(data: tiff),
                let jpeg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.72])
          else {
            result = PocketJSON.stringify(["ok": false, "error": "encode failed"])
            return
          }
          let b64 = jpeg.base64EncodedString()
          result = PocketJSON.stringify([
            "ok": true,
            "mime": "image/jpeg",
            "b64": b64,
            "dataUrl": "data:image/jpeg;base64," + b64,
          ])
        }
      }
      _ = sem.wait(timeout: .now() + 3)
      return result
    }
  }
}

enum SensorCaptureBridge {
  private static weak var webView: WKWebView?
  private static let lock = NSLock()
  private static var sem: DispatchSemaphore?
  private static var allowed = false

  static func attach(_ view: WKWebView) {
    webView = view
  }

  static func complete(_ body: Any, expectedToken: String) {
    guard let dict = body as? [String: Any] else { return }
    let token = dict["token"] as? String ?? ""
    guard !expectedToken.isEmpty, token == expectedToken else { return }
    let ok = dict["allowed"] as? Bool == true
    lock.lock()
    allowed = ok
    sem?.signal()
    lock.unlock()
  }

  /// False when the app is not active, the page is missing, or nobody finishes the gesture.
  static func request(slot: String, sessionId: String, requester: String, purpose: String) -> Bool {
    if Thread.isMainThread { return false }
    if !NSApp.isActive { return false }
    guard let webView else { return false }
    let wait = DispatchSemaphore(value: 0)
    lock.lock()
    sem = wait
    allowed = false
    lock.unlock()
    let detail: [String: String] = [
      "slot": slot,
      "sessionId": sessionId,
      "requesterName": requester,
      "purpose": purpose,
    ]
    let jsonData = try? JSONSerialization.data(withJSONObject: detail)
    let json = jsonData.flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
    let script = BridgeScript.customEventInjection(
      eventName: "sepzok-sensor-capture",
      detailJson: json
    )
    DispatchQueue.main.async {
      webView.evaluateJavaScript(script, completionHandler: nil)
    }
    let signaled = wait.wait(timeout: .now() + 60) == .success
    lock.lock()
    let ok = allowed
    if sem === wait { sem = nil }
    lock.unlock()
    return signaled && ok
  }
}
