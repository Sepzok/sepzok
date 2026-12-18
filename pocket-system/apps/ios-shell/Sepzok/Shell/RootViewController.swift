import AVFoundation
import UIKit
import WebKit

final class RootViewController: UIViewController, WKScriptMessageHandler {
    private var webView: WKWebView!
    private let gateway: GatewayCore
    private let hostBridgeToken: String
    private let schemeHandler: AssetSchemeHandler
    private let orientationBridge: OrientationBridge
    private let statusBarBackgroundView = UIView()

    private var lastInsetTop: CGFloat = 0
    private var lastInsetRight: CGFloat = 0
    private var lastInsetBottom: CGFloat = 0
    private var lastInsetLeft: CGFloat = 0
    private var lastKeyboardBottom: CGFloat = 0
    private var lastLayoutHeight: CGFloat = 0
    private var statusBarStyle: UIStatusBarStyle = .default
    /// First document waits until a layout pass so the document-start script has real insets.
    private var startLoadArmed = false
    private var documentStartInsetKey = ""

    private var pendingOpenAppId: String?
    private var pendingShareFlag = false

    /// Edge-swipe system back (mirrors Android OnBackPressed → __sepzokHandleBack).
    private var backPending = false
    private var backGen = 0
    private let backQueue = DispatchQueue.main

    private var sensorCaptureSem: DispatchSemaphore?
    private var sensorCaptureAllowed = false
    private let sensorCaptureLock = NSLock()

    override var preferredStatusBarStyle: UIStatusBarStyle { statusBarStyle }

    /// Phone light/dark setting (UIScreen), not the app window override.
    static func systemColorScheme() -> String {
        if #available(iOS 13.0, *) {
            return UIScreen.main.traitCollection.userInterfaceStyle == .dark ? "dark" : "light"
        }
        return "light"
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        orientationBridge.interfaceMask
    }

    override var shouldAutorotate: Bool { true }

    init(
        gateway: GatewayCore,
        hostBridgeToken: String,
        schemeHandler: AssetSchemeHandler,
        orientationBridge: OrientationBridge
    ) {
        self.gateway = gateway
        self.hostBridgeToken = hostBridgeToken
        self.schemeHandler = schemeHandler
        self.orientationBridge = orientationBridge
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground

        statusBarBackgroundView.translatesAutoresizingMaskIntoConstraints = false
        statusBarBackgroundView.backgroundColor = .clear
        statusBarBackgroundView.isUserInteractionEnabled = false
        view.addSubview(statusBarBackgroundView)

        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(schemeHandler, forURLScheme: BridgeScript.scheme)
        for legacy in BridgeScript.legacySchemes {
            config.setURLSchemeHandler(schemeHandler, forURLScheme: legacy)
        }

        let userScript = WKUserScript(source: BridgeScript.documentStart, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        config.userContentController.addUserScript(userScript)
        config.userContentController.add(self, name: "sepzokSensorCapture")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        // Host SPA owns scrolling inside #root. Leaving WK's UIScrollView
        // scrollable lets contentOffset stick after a drag/keyboard, so the
        // whole page sits high and exposes a strip under the bottom nav.
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.alwaysBounceVertical = false
        webView.scrollView.alwaysBounceHorizontal = false
        webView.scrollView.contentInset = .zero
        webView.scrollView.scrollIndicatorInsets = .zero
        // Focus still nudges contentOffset / zoomScale even when scrolling is off.
        webView.scrollView.delegate = self
        webView.scrollView.minimumZoomScale = 1
        webView.scrollView.maximumZoomScale = 1
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        // Must stay off: system back goes through __sepzokHandleBack, never WK history.
        webView.allowsBackForwardNavigationGestures = false
        webView.isOpaque = true
        webView.backgroundColor = .systemBackground
        webView.scrollView.backgroundColor = .systemBackground
        pinHostScrollToTop()
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }
        view.addSubview(webView)
        view.bringSubviewToFront(statusBarBackgroundView)
        installEdgeBackGesture()

        NSLayoutConstraint.activate([
            statusBarBackgroundView.topAnchor.constraint(equalTo: view.topAnchor),
            statusBarBackgroundView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            statusBarBackgroundView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            statusBarBackgroundView.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),

            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        // Never main.sync from WKURLSchemeHandler: sync XHR + main.sync deadlocks
        // WebKit and the watchdog kills the app. Apply UI async; return ok immediately.
        schemeHandler.systemUiHandler = { [weak self] method, bodyJson in
            guard let self else {
                return ShellRpc.err(503, "状态栏桥未就绪")
            }
            let validated = self.validateSystemUiRequest(method: method, bodyJson: bodyJson)
            if let errorJson = validated.errorJson {
                return errorJson
            }
            let applyMethod = method
            let applyBody = bodyJson
            DispatchQueue.main.async { [weak self] in
                _ = self?.handleSystemUi(method: applyMethod, bodyJson: applyBody)
            }
            return ShellRpc.ok(validated.ackBody)
        }

        // Scheme-handler thread: async to main + wait. Never main.sync (WebKit deadlock).
        schemeHandler.captureVisibleHandler = { [weak self] in
            guard let self else {
                return PocketJSON.stringify(["ok": false, "error": "截图桥未就绪"])
            }
            return self.captureVisibleJpegSync()
        }

        schemeHandler.presentingProvider = { [weak self] in self }

        orientationBridge.onChanged = { [weak self] in
            self?.setNeedsUpdateOfSupportedInterfaceOrientations()
            UIViewController.attemptRotationToDeviceOrientation()
        }

        // Track this window's docked keyboard, including changes while a
        // system sheet is presented without an app activation transition.
        // A constraint makes UIKit lay out the host on guide-only changes.
        // Keep the web view full height: the document handles the overlap.
        let keyboardRegion = UIView()
        keyboardRegion.isHidden = true
        keyboardRegion.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(keyboardRegion)
        NSLayoutConstraint.activate([
            keyboardRegion.topAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor),
            keyboardRegion.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            keyboardRegion.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            keyboardRegion.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        NotificationCenter.default.addObserver(self, selector: #selector(restoreActiveLayout), name: UIApplication.didBecomeActiveNotification, object: nil)
        loadStartURL()
    }

    // Notification Center can cover the app without changing bounds or safe area.
    @objc private func restoreActiveLayout() {
        guard viewIfLoaded?.window != nil else { return }
        view.layoutIfNeeded()
        applyInsetsToDocument()
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        applyInsetsToDocument()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let height = view.bounds.height
        if height > 0, abs(height - lastLayoutHeight) > 0.5 || keyboardOverlap != lastKeyboardBottom {
            lastLayoutHeight = height
            applyInsetsToDocument()
        }
        if startLoadArmed, height > 0 {
            commitStartURL()
        }
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        pushSystemColorSchemeToDocument()
    }

    override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        if #available(iOS 13.0, *) {
            if traitCollection.hasDifferentColorAppearance(comparedTo: previousTraitCollection) {
                pushSystemColorSchemeToDocument()
            }
        }
    }

    private func pushSystemColorSchemeToDocument() {
        guard webView != nil else { return }
        let scheme = Self.systemColorScheme()
        let script = BridgeScript.customEventInjection(
            eventName: "sepzap-system-color-scheme",
            detailJson: "{\"colorScheme\":\"\(scheme)\"}"
        )
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    private var keyboardOverlap: CGFloat {
        // A system prompt can send an empty end frame. Its origin is not
        // the keyboard top. The hidden layout guide covers just the safe area.
        let frame = view.bounds.intersection(view.keyboardLayoutGuide.layoutFrame)
        guard !frame.isEmpty, frame.maxY >= view.bounds.maxY,
              frame.height > view.safeAreaInsets.bottom else { return 0 }
        return frame.height
    }

    func setPendingOpen(appId: String?) {
        pendingOpenAppId = appId?.trimmingCharacters(in: .whitespacesAndNewlines).nilIfEmpty
    }

    func setPendingShareReload(_ flag: Bool) {
        pendingShareFlag = flag
    }

    func loadStartURL() {
        startLoadArmed = true
        if view.bounds.height > 0 {
            commitStartURL()
        }
    }

    /// Install the document-start inset script, then load. Warm opens already have a height.
    private func commitStartURL() {
        guard startLoadArmed else { return }
        startLoadArmed = false
        syncDocumentStartSafeArea()
        var urlString = "\(BridgeScript.scheme)://\(BridgeScript.assetDomain)/index.html"
        var query: [String] = []
        if let open = pendingOpenAppId, !open.isEmpty {
            let encoded = open.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? open
            query.append("open=\(encoded)")
            pendingOpenAppId = nil
        }
        if pendingShareFlag {
            query.append("share=1")
            pendingShareFlag = false
        }
        if !query.isEmpty {
            urlString += "?" + query.joined(separator: "&")
        }
        if let url = URL(string: urlString) {
            webView.load(URLRequest(url: url))
        }
    }

    func pushCapabilityStream(_ event: [String: Any]) {
        pushCustomEvent("sepzap-capability-stream", event)
    }

    func pushLanEvent(_ event: [String: Any]) {
        pushCustomEvent("sepzap-lan-native", event)
    }

    func pushTransferEvent(_ event: [String: Any]) {
        pushCustomEvent("sepzok-transfer-native", event)
    }

    func pushAlertEvent(_ record: [String: Any]) {
        pushCustomEvent("sepzok-alert-native", record)
    }

    func pushAlertPermission(_ result: [String: Any]) {
        pushCustomEvent("sepzap-alert-permission", result)
    }

    func pushRemindPermission(_ result: [String: Any]) {
        pushCustomEvent("sepzap-remind-permission", result)
    }

    func pushHostPermission(_ result: [String: Any]) {
        pushCustomEvent("sepzok-host-permission", result)
    }

    func pushHostHttp(_ result: [String: Any]) {
        pushCustomEvent("sepzok-host-http", result)
    }

    func pushSpeechRecordChunk(_ result: [String: Any]) {
        pushCustomEvent("sepzok-speech-record-chunk", result)
    }

    #if SEPZOK_FUSION
    func emitFusionAuth(_ json: String) {
        let script = BridgeScript.customEventInjection(
            eventName: "sepzok-fusion-auth",
            detailJson: json
        )
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }
    #endif

    func emitOauth(_ json: String) {
        let script = BridgeScript.customEventInjection(
            eventName: "sepzok-oauth",
            detailJson: json
        )
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    func emitStorePurchase(_ json: String) {
        let script = BridgeScript.customEventInjection(
            eventName: "sepzok-store-purchase",
            detailJson: json
        )
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    /// Calls `window.__sepzokOnRewardedAd(payload)` with the JSON payload as a string argument.
    func pushRewardedAdResult(_ payload: String) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: [.fragmentsAllowed]),
              let literal = String(data: data, encoding: .utf8) else { return }
        let script = "if (typeof window.__sepzokOnRewardedAd === 'function') { window.__sepzokOnRewardedAd(\(literal)); }"
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    private func pushCustomEvent(_ name: String, _ detail: [String: Any]) {
        let json = PocketJSON.stringify(detail)
        let script = BridgeScript.customEventInjection(eventName: name, detailJson: json)
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    private func applyInsetsToDocument() {
        let insets = view.safeAreaInsets
        lastKeyboardBottom = keyboardOverlap
        lastInsetTop = insets.top
        lastInsetRight = insets.right
        lastInsetBottom = insets.bottom
        lastInsetLeft = insets.left
        injectCachedInsets()
    }

    private func injectCachedInsets() {
        pinHostScrollToTop()
        let layoutHeight = view.bounds.height > 0 ? view.bounds.height : lastLayoutHeight
        if layoutHeight > 0 { lastLayoutHeight = layoutHeight }
        syncDocumentStartSafeArea()
        let script = BridgeScript.safeAreaInjection(
            top: lastInsetTop,
            right: lastInsetRight,
            bottom: lastInsetBottom,
            left: lastInsetLeft,
            keyboardBottom: lastKeyboardBottom,
            keyboardOpen: lastKeyboardBottom > lastInsetBottom,
            layoutHeight: layoutHeight
        )
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    /// Document-start user script carries the latest insets into the next navigation.
    private func syncDocumentStartSafeArea() {
        guard let webView else { return }
        let layoutHeight = view.bounds.height > 0 ? view.bounds.height : lastLayoutHeight
        let key = "\(lastInsetTop)|\(lastInsetRight)|\(lastInsetBottom)|\(lastInsetLeft)|\(lastKeyboardBottom)|\(layoutHeight)"
        if key == documentStartInsetKey { return }
        documentStartInsetKey = key
        let controller = webView.configuration.userContentController
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(
            source: BridgeScript.documentStart,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        let safe = BridgeScript.safeAreaInjection(
            top: lastInsetTop,
            right: lastInsetRight,
            bottom: lastInsetBottom,
            left: lastInsetLeft,
            keyboardBottom: lastKeyboardBottom,
            keyboardOpen: lastKeyboardBottom > lastInsetBottom,
            layoutHeight: layoutHeight
        )
        controller.addUserScript(WKUserScript(
            source: safe,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
    }

    /// Keep the host document pinned; SPA panes scroll, not WK's outer scroller.
    private func pinHostScrollToTop() {
        guard let scroll = webView?.scrollView else { return }
        if scroll.zoomScale != 1 {
            scroll.setZoomScale(1, animated: false)
        }
        if scroll.contentOffset != .zero {
            scroll.setContentOffset(.zero, animated: false)
        }
    }

    private func injectNativeGatewaySession() {
        let script = BridgeScript.gatewaySessionInjection(
            hostBridgeToken: hostBridgeToken,
            hostSessionSecret: gateway.hostSessionSecret(),
            baseUrl: GatewayCore.nativeBaseUrl
        )
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    /// JPEG data URL of the visible WKWebView. Called from scheme-handler thread.
    func captureVisibleJpegSync() -> String {
        final class CaptureBox {
            var dataUrl: String?
        }
        let box = CaptureBox()
        let sem = DispatchSemaphore(value: 0)
        DispatchQueue.main.async { [weak self] in
            guard let self, let webView = self.webView else {
                sem.signal()
                return
            }
            let w = webView.bounds.width
            let h = webView.bounds.height
            guard w > 1, h > 1 else {
                sem.signal()
                return
            }
            let maxW: CGFloat = 720
            let scale = w > maxW ? maxW / w : 1
            let config = WKSnapshotConfiguration()
            config.rect = webView.bounds
            if #available(iOS 13.0, *) {
                config.snapshotWidth = NSNumber(value: Double(w * scale))
            }
            webView.takeSnapshot(with: config) { image, _ in
                defer { sem.signal() }
                guard let image else { return }
                let quality: CGFloat = 0.62
                guard let data = image.jpegData(compressionQuality: quality) else { return }
                box.dataUrl = "data:image/jpeg;base64," + data.base64EncodedString()
            }
        }
        _ = sem.wait(timeout: .now() + 4)
        var body: [String: Any] = ["ok": box.dataUrl != nil]
        if let url = box.dataUrl {
            body["dataUrl"] = url
        } else {
            body["dataUrl"] = NSNull()
        }
        return PocketJSON.stringify(body)
    }

    private struct SystemUiValidation {
        var errorJson: String?
        var ackBody: [String: Any]
    }

    /// Validate on the scheme-handler thread; UIKit mutation happens on main via async.
    private func validateSystemUiRequest(method: String, bodyJson: String?) -> SystemUiValidation {
        switch method {
        case "clear":
            return SystemUiValidation(errorJson: nil, ackBody: ["cleared": true])
        case "set":
            let body = PocketJSON.parseObject(bodyJson ?? "{}")
            let themeColor = (body["themeColor"] as? String ?? "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            let colorScheme = (body["colorScheme"] as? String ?? "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if !themeColor.hasPrefix("#") || themeColor.count < 4 {
                return SystemUiValidation(
                    errorJson: ShellRpc.err(400, "themeColor 须为 #hex"),
                    ackBody: [:]
                )
            }
            if colorScheme != "light" && colorScheme != "dark" {
                return SystemUiValidation(
                    errorJson: ShellRpc.err(400, "colorScheme 须为 light 或 dark"),
                    ackBody: [:]
                )
            }
            return SystemUiValidation(
                errorJson: nil,
                ackBody: ["themeColor": themeColor, "colorScheme": colorScheme]
            )
        default:
            return SystemUiValidation(
                errorJson: ShellRpc.err(404, "未知 method: \(method)"),
                ackBody: [:]
            )
        }
    }

    /// Must run on main thread.
    private func handleSystemUi(method: String, bodyJson: String?) -> String {
        switch method {
        case "clear":
            statusBarBackgroundView.backgroundColor = .clear
            applyHostFillColor(.systemBackground)
            statusBarStyle = .default
            setNeedsStatusBarAppearanceUpdate()
            return ShellRpc.ok(["cleared": true])
        case "set":
            let body = PocketJSON.parseObject(bodyJson ?? "{}")
            let themeColor = (body["themeColor"] as? String ?? "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            let colorScheme = (body["colorScheme"] as? String ?? "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            guard themeColor.hasPrefix("#"), themeColor.count >= 4 else {
                return ShellRpc.err(400, "themeColor 须为 #hex")
            }
            guard colorScheme == "light" || colorScheme == "dark" else {
                return ShellRpc.err(400, "colorScheme 须为 light 或 dark")
            }
            let fill = Self.uiColor(fromHex: themeColor) ?? .clear
            // Match Android: status bar stays transparent so host wallpaper /
            // page paint show through. Opaque strip here was a gray band over
            // soft-prism sky (skin themeColor ≠ wallpaper top).
            statusBarBackgroundView.backgroundColor = .clear
            // Window + WK underlay only — rubber-band / pre-paint flash.
            applyHostFillColor(fill)
            // light scheme → dark status icons (.darkContent); dark scheme → light icons.
            if #available(iOS 13.0, *) {
                statusBarStyle = colorScheme == "light" ? .darkContent : .lightContent
            } else {
                statusBarStyle = colorScheme == "light" ? .default : .lightContent
            }
            setNeedsStatusBarAppearanceUpdate()
            return ShellRpc.ok([
                "themeColor": themeColor,
                "colorScheme": colorScheme,
            ])
        default:
            return ShellRpc.err(404, "未知 method: \(method)")
        }
    }

    /// Paint window + WK underlay (not the status-bar overlay — that stays clear).
    private func applyHostFillColor(_ color: UIColor) {
        view.backgroundColor = color
        webView?.backgroundColor = color
        webView?.scrollView.backgroundColor = color
    }

    /// Left-edge swipe = system back (iOS has no hardware back key).
    private func installEdgeBackGesture() {
        let edge = UIScreenEdgePanGestureRecognizer(
            target: self,
            action: #selector(onEdgeBack(_:))
        )
        edge.edges = .left
        // Attach to the WKWebView so edge touches are not eaten by the child.
        webView.addGestureRecognizer(edge)
    }

    @objc private func onEdgeBack(_ gesture: UIScreenEdgePanGestureRecognizer) {
        guard gesture.state == .ended else { return }
        let translation = gesture.translation(in: view).x
        let velocity = gesture.velocity(in: view).x
        // Short flick or a clear drag past the edge.
        guard translation > 56 || velocity > 450 else { return }
        performHostBack()
    }

    /// Same contract as Android MainActivity OnBackPressedCallback.
    private func performHostBack() {
        guard !backPending else { return }
        backPending = true
        backGen += 1
        let token = backGen
        let started = CFAbsoluteTimeGetCurrent()

        let forceHome = DispatchWorkItem { [weak self] in
            guard let self else { return }
            guard self.backPending, token == self.backGen else { return }
            self.backGen += 1
            self.backPending = false
            NSLog("[SepzokBack] js back force home waitMs=%.0f", (CFAbsoluteTimeGetCurrent() - started) * 1000)
            self.returnToHostHome()
        }
        backQueue.asyncAfter(deadline: .now() + 2.0, execute: forceHome)

        webView.evaluateJavaScript(BridgeScript.hostBackProbe) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self else { return }
                guard token == self.backGen else { return }
                self.backPending = false
                forceHome.cancel()
                if let error {
                    NSLog("[SepzokBack] evaluate failed: %@", error.localizedDescription)
                    self.returnToHostHome()
                    return
                }
                let raw = Self.normalizeHostBackResult(result)
                let waitMs = (CFAbsoluteTimeGetCurrent() - started) * 1000
                NSLog("[SepzokBack] raw=%@ waitMs=%.0f", raw, waitMs)
                switch raw {
                case "1", "true":
                    // JS already peeled history / closed overlay.
                    return
                case "exit":
                    // Android finish() leaves the task. iOS has no public
                    // equivalent — stay put; user leaves via Home indicator.
                    return
                default:
                    self.returnToHostHome()
                }
            }
        }
    }

    /// Reload host SPA at home (no open=/share=). Full Sepzok host only.
    private func returnToHostHome() {
        let urlString = "\(BridgeScript.scheme)://\(BridgeScript.assetDomain)/index.html"
        guard let url = URL(string: urlString) else { return }
        webView.load(URLRequest(url: url))
    }

    /// Strip WK/JSON quoting so `"1"` and `1` both map cleanly.
    static func normalizeHostBackResult(_ result: Any?) -> String {
        guard let result else { return "home" }
        if let s = result as? String {
            return s.trimmingCharacters(in: CharacterSet(charactersIn: "\"'")).lowercased()
        }
        if let n = result as? NSNumber {
            return n.boolValue ? "1" : "exit"
        }
        return "home"
    }

    private static func uiColor(fromHex hex: String) -> UIColor? {
        var raw = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if raw.hasPrefix("#") { raw.removeFirst() }
        if raw.count == 3 {
            raw = raw.map { "\($0)\($0)" }.joined()
        }
        guard raw.count == 6 || raw.count == 8 else { return nil }
        var value: UInt64 = 0
        guard Scanner(string: String(raw.prefix(6))).scanHexInt64(&value) else { return nil }
        let r = CGFloat((value >> 16) & 0xFF) / 255
        let g = CGFloat((value >> 8) & 0xFF) / 255
        let b = CGFloat(value & 0xFF) / 255
        return UIColor(red: r, green: g, blue: b, alpha: 1)
    }

    /// Host capture page. False when the app is not active or nobody finishes the gesture.
    func requestSensorCapture(
        slot: String,
        sessionId: String,
        requester: String,
        purpose: String
    ) -> Bool {
        if Thread.isMainThread { return false }
        if UIApplication.shared.applicationState != .active { return false }
        guard webView != nil else { return false }
        let sem = DispatchSemaphore(value: 0)
        sensorCaptureLock.lock()
        sensorCaptureSem = sem
        sensorCaptureAllowed = false
        sensorCaptureLock.unlock()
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
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(script, completionHandler: nil)
        }
        let signaled = sem.wait(timeout: .now() + 60) == .success
        sensorCaptureLock.lock()
        let allowed = sensorCaptureAllowed
        if sensorCaptureSem === sem { sensorCaptureSem = nil }
        sensorCaptureLock.unlock()
        return signaled && allowed
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard message.name == "sepzokSensorCapture" else { return }
        guard message.frameInfo.isMainFrame else { return }
        guard let body = message.body as? [String: Any] else { return }
        guard (body["token"] as? String) == hostBridgeToken else { return }
        let allowed = body["allowed"] as? Bool == true
        sensorCaptureLock.lock()
        sensorCaptureAllowed = allowed
        sensorCaptureSem?.signal()
        sensorCaptureLock.unlock()
    }
}

extension RootViewController: UIScrollViewDelegate {
    func scrollViewDidScroll(_ scrollView: UIScrollView) {
        guard scrollView === webView?.scrollView else { return }
        pinHostScrollToTop()
    }

    func scrollViewDidZoom(_ scrollView: UIScrollView) {
        guard scrollView === webView?.scrollView else { return }
        pinHostScrollToTop()
    }
}

extension RootViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        injectCachedInsets()
        injectNativeGatewaySession()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pinHostScrollToTop()
        injectCachedInsets()
        injectNativeGatewaySession()
    }
}

extension RootViewController: WKUIDelegate {
    /// Info.plist usage strings are not enough: iOS 15+ denies getUserMedia
    /// unless this delegate grants after the OS microphone/camera check.
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        let types: [AVMediaType]
        switch type {
        case .camera:
            types = [.video]
        case .microphone:
            types = [.audio]
        case .cameraAndMicrophone:
            types = [.video, .audio]
        @unknown default:
            types = [.audio]
        }
        if types.contains(.video) && !PlistPrivacy.camera {
            decisionHandler(.deny)
            return
        }
        if types.contains(.audio) && !PlistPrivacy.microphone {
            decisionHandler(.deny)
            return
        }
        Self.requestCaptureAccess(types) { granted in
            DispatchQueue.main.async {
                decisionHandler(granted ? .grant : .deny)
            }
        }
    }

    /// Authorized → grant immediately (do not re-prompt). Denied → JS can open Settings.
    private static func requestCaptureAccess(
        _ types: [AVMediaType],
        completion: @escaping (Bool) -> Void
    ) {
        func next(_ remaining: ArraySlice<AVMediaType>) {
            guard let media = remaining.first else {
                completion(true)
                return
            }
            let rest = remaining.dropFirst()
            switch AVCaptureDevice.authorizationStatus(for: media) {
            case .authorized:
                next(rest)
            case .notDetermined:
                AVCaptureDevice.requestAccess(for: media) { ok in
                    if ok { next(rest) } else { completion(false) }
                }
            default:
                completion(false)
            }
        }
        next(types[...])
    }
}

private extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}
