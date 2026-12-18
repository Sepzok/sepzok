import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var rootViewController: RootViewController?
    private var schemeHandler: AssetSchemeHandler?
    private let hostBridgeToken = GatewayStore.randomHex(32)

    private var permissionCore: PermissionCore!
    private var hostHttp: HostHttpCore!
    private let orientationBridge = OrientationBridge()
    private let localeBridge = LocaleBridge()
    private let shareBridge = ShareBridge()
    private let pinBridge = PinShortcutBridge()

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else { return }

        permissionCore = PermissionCore()
        permissionCore.onResult = { [weak self] result in
            self?.rootViewController?.pushHostPermission(result)
        }
        hostHttp = HostHttpCore()
        hostHttp.onResult = { [weak self] result in
            self?.rootViewController?.pushHostHttp(result)
        }

        let gateway = GatewayCore { [weak self] event in
            self?.rootViewController?.pushCapabilityStream(event)
        }
        let handler = AssetSchemeHandler(gateway: gateway, hostBridgeToken: hostBridgeToken)
        handler.permission = permissionCore
        handler.hostHttp = hostHttp
        handler.orientation = orientationBridge
        handler.locale = localeBridge
        handler.shareBridge = shareBridge
        handler.pinBridge = pinBridge
        schemeHandler = handler

        let root = RootViewController(
            gateway: gateway,
            hostBridgeToken: hostBridgeToken,
            schemeHandler: handler,
            orientationBridge: orientationBridge
        )
        rootViewController = root
        handler.presentingProvider = { [weak root] in root }
        #if SEPZOK_FUSION
        handler.fusionEmit = { [weak root] json in
            root?.emitFusionAuth(json)
        }
        #endif
        handler.oauthEmit = { [weak root] json in
            root?.emitOauth(json)
        }
        handler.storeEmit = { [weak root] json in
            root?.emitStorePurchase(json)
        }
        StoreSurface.emit = { [weak root] json in
            root?.emitStorePurchase(json)
        }
        shareBridge.presentingProvider = { [weak root] in root }
        pinBridge.presentingProvider = { [weak root] in root }
        handler.speech.onChunk = { [weak root] event in
            root?.pushSpeechRecordChunk(event)
        }

        ShellPeerSlots.bindAll(handler, root)

        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = root
        window.makeKeyAndVisible()
        self.window = window

        handleIncoming(urlContexts: connectionOptions.urlContexts)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        handleIncoming(urlContexts: URLContexts)
        // Cold start already loaded; warm open should reload with query.
        if rootViewController != nil {
            rootViewController?.loadStartURL()
        }
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        NativeCrashLog.noteLifecycle("resume")
    }

    func sceneWillResignActive(_ scene: UIScene) {
        NativeCrashLog.noteLifecycle("pause")
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        NativeCrashLog.noteLifecycle("pause")
    }

    func sceneDidDisconnect(_ scene: UIScene) {
        NativeCrashLog.noteLifecycle("destroy")
        ShellPeerSlots.shutdownAll()
    }

    private func handleIncoming(urlContexts: Set<UIOpenURLContext>) {
        for ctx in urlContexts {
            handleURL(ctx.url)
        }
    }

    private func handleURL(_ url: URL) {
        if ["sepzokapp", "sepzapapp", "zaogetapp", "pocketapp"].contains(url.scheme?.lowercased() ?? "") {
            // sepzokapp://open?id= (also sepzapapp / zaogetapp / pocketapp leftovers)
            let comps = URLComponents(url: url, resolvingAgainstBaseURL: false)
            let id = comps?.queryItems?.first(where: { $0.name == "id" })?.value
                ?? comps?.queryItems?.first(where: { $0.name == "open" })?.value
            if let id, !id.isEmpty {
                rootViewController?.setPendingOpen(appId: id)
            }
            return
        }

        // Shared / opened .sepzok.json or public.json file
        if url.isFileURL || looksLikePackageURL(url) {
            if let payload = readSharePayload(from: url) {
                schemeHandler?.setPendingSharePayload(payload)
                rootViewController?.setPendingShareReload(true)
            }
        }
    }

    private func looksLikePackageURL(_ url: URL) -> Bool {
        let name = url.lastPathComponent.lowercased()
        return name.hasSuffix(".sepzok.json") || name.hasSuffix(".sepzok.json") || name.hasSuffix(".sepzok.json") || name.hasSuffix(".json")
    }

    private func readSharePayload(from url: URL) -> String? {
        let accessed = url.startAccessingSecurityScopedResource()
        defer {
            if accessed { url.stopAccessingSecurityScopedResource() }
        }
        guard let data = try? Data(contentsOf: url) else {
            return PocketJSON.stringify(["error": "read_error"])
        }
        if data.count > 4 * 1024 * 1024 {
            return PocketJSON.stringify(["error": "too_large"])
        }
        let text = String(data: data, encoding: .utf8) ?? ""
        if text.isEmpty {
            return PocketJSON.stringify(["error": "read_error"])
        }
        return PocketJSON.stringify([
            "mimeType": "application/json",
            "text": text,
            "url": NSNull(),
            "fileName": url.lastPathComponent,
        ])
    }
}
