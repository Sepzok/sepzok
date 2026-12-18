import AppKit
import Combine
import Foundation
import SepzokStoreCore
import UniformTypeIdentifiers

@MainActor
final class StoreModel: ObservableObject {
  @Published var apps: [InstalledApp] = []
  @Published var peers: [PeerInfo] = []
  @Published var incomingOffers: [PairBroker.Offer] = []
  @Published var origin: String = ""
  @Published var statusLine: String = "正在启动…"
  @Published var openInstanceId: String?
  @Published var errorText: String?
  @Published var confirmOffer: PairBroker.Offer?
  @Published var pendingPairCode: String?
  @Published var pendingPeerLabel: String?
  @Published var pendingPeerOrigin: String?
  @Published var acceptAutoConnect: Bool = true
  @Published var autoRefresh: Bool = true
  @Published var peerCatalogOrigin: String = ""
  @Published var peerCatalogLabel: String = ""
  @Published var peerCatalog: [ReplicaClient.CatalogApp] = []

  let store: PackageStore
  let host: ReplicaHost
  private var timer: Timer?
  private let autoRefreshInterval: TimeInterval = 2

  init() {
    store = PackageStore(root: PackageStore.defaultRoot())
    host = ReplicaHost(store: store)
  }

  func start() {
    do {
      // Listen-only until the user taps「让附近发现我」.
      try host.start(preferLan: true, expose: false)
      origin = host.origin
      statusLine = "随造桌面 · 只听附近"
      host.onIncomingOffersChanged = { [weak self] in
        Task { @MainActor in
          self?.refreshOffers()
        }
      }
      refresh()
      restartAutoRefreshTimer()
    } catch {
      statusLine = "启动失败"
      errorText = error.localizedDescription
    }
  }

  func setAutoRefresh(_ enabled: Bool) {
    autoRefresh = enabled
    restartAutoRefreshTimer()
  }

  private func restartAutoRefreshTimer() {
    timer?.invalidate()
    timer = nil
    guard autoRefresh else { return }
    timer = Timer.scheduledTimer(withTimeInterval: autoRefreshInterval, repeats: true) {
      [weak self] _ in
      Task { @MainActor in self?.refresh() }
    }
  }

  func toggleExposed() {
    let next = !host.exposed
    host.setExposed(next)
    statusLine = next ? "随造桌面 · 可被发现" : "随造桌面 · 只听附近"
    refresh()
  }

  func stop() {
    timer?.invalidate()
    timer = nil
    host.onIncomingOffersChanged = nil
    host.stop()
  }

  func refresh() {
    apps = store.listApps()
    peers = host.listPeers()
    origin = host.origin
    if !peerCatalogOrigin.isEmpty,
       !peers.contains(where: { $0.origin == peerCatalogOrigin })
    {
      peerCatalog = []
      peerCatalogOrigin = ""
      peerCatalogLabel = ""
    }
    refreshOffers()
    if pendingPairCode != nil {
      // Clear waiting sheet once peer shows as paired.
      let originKey = pendingPeerOrigin ?? ""
      if !originKey.isEmpty,
         peers.contains(where: { $0.paired && $0.origin == originKey })
      {
        pendingPairCode = nil
        pendingPeerLabel = nil
        pendingPeerOrigin = nil
      }
    }
  }

  func refreshOffers() {
    let offers = host.listIncomingOffers()
    incomingOffers = offers
    if confirmOffer == nil, let first = offers.first {
      confirmOffer = first
      acceptAutoConnect = true
    }
  }

  /// List action: first-time → pair code; trusted → connect without code.
  func connectPeer(_ peer: PeerInfo) {
    if peer.paired {
      do {
        let r = try host.connect(peerOrigin: peer.origin)
        statusLine = "已连接 \(peer.shortCode) · 同步 \(r.applied) 项"
        pendingPairCode = nil
        pendingPeerLabel = nil
        pendingPeerOrigin = nil
        refresh()
        loadPeerCatalog(peer)
      } catch {
        errorText = error.localizedDescription
      }
      return
    }
    do {
      let code = try host.requestPair(peerOrigin: peer.origin)
      pendingPairCode = code
      pendingPeerLabel = peer.shortCode
      pendingPeerOrigin = peer.origin
      statusLine = "等待对方确认配对码 \(code)"
    } catch {
      errorText = error.localizedDescription
    }
  }

  func cancelPendingPair() {
    pendingPairCode = nil
    pendingPeerLabel = nil
    pendingPeerOrigin = nil
    statusLine = "已取消连接"
  }

  func acceptIncoming() {
    guard let offer = confirmOffer else { return }
    let from = offer.fromOrigin
    do {
      try host.acceptPair(offerId: offer.id, autoConnect: acceptAutoConnect)
      confirmOffer = nil
      refresh()
      if let peer = peers.first(where: { $0.origin == from }) {
        statusLine = "已连接 \(peer.shortCode)"
        loadPeerCatalog(peer)
      } else {
        statusLine = "已连接"
      }
    } catch {
      errorText = error.localizedDescription
    }
  }

  func loadPeerCatalog(_ peer: PeerInfo) {
    guard peer.paired else { return }
    guard let token = host.pairsBroker.token(for: peer.origin), !token.isEmpty else {
      peerCatalog = []
      peerCatalogOrigin = peer.origin
      peerCatalogLabel = peer.shortCode
      errorText = "尚未信任该设备，无法查看对端应用"
      return
    }
    do {
      let apps = try ReplicaClient.fetchCatalog(
        peerOrigin: peer.origin,
        peerOwnerToken: token
      )
      peerCatalog = apps
      peerCatalogOrigin = peer.origin
      peerCatalogLabel = peer.shortCode
      if apps.isEmpty {
        statusLine = "已连接 \(peer.shortCode) · 对端还没有可共享的应用"
      }
    } catch {
      peerCatalog = []
      peerCatalogOrigin = peer.origin
      peerCatalogLabel = peer.shortCode
      errorText = error.localizedDescription
    }
  }

  func openPeerApp(_ app: ReplicaClient.CatalogApp) {
    let origin = peerCatalogOrigin
    guard !origin.isEmpty,
          let token = host.pairsBroker.token(for: origin),
          !token.isEmpty
    else {
      errorText = "尚未信任该设备，无法打开对端应用"
      return
    }
    do {
      let packJson = try ReplicaClient.fetchPackageJson(
        peerOrigin: origin,
        peerOwnerToken: token,
        packageKey: app.packageKey,
        includeLinkedStorage: false
      )
      guard let data = packJson.data(using: .utf8),
            let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any]
      else {
        throw ReplicaError.message("对端应用包无效")
      }
      let installed = try store.install(pack: obj)
      statusLine = "已从 \(peerCatalogLabel) 安装 \(installed.name)"
      refresh()
      open(installed)
    } catch {
      errorText = error.localizedDescription
    }
  }

  func rejectIncoming() {
    guard let offer = confirmOffer else { return }
    host.rejectPair(offerId: offer.id)
    confirmOffer = nil
    refreshOffers()
    statusLine = "已拒绝连接"
  }

  func toggleAutoConnect(_ peer: PeerInfo) {
    let next = !peer.autoConnect
    host.setAutoConnect(peerOrigin: peer.origin, enabled: next)
    statusLine = next ? "已允许 \(peer.label) 自动连接" : "已关闭 \(peer.label) 自动连接"
    refresh()
  }

  func importPack() {
    let panel = NSOpenPanel()
    panel.allowedContentTypes = [.json]
    panel.allowsMultipleSelection = false
    panel.canChooseDirectories = false
    guard panel.runModal() == .OK, let url = panel.url else { return }
    do {
      let data = try Data(contentsOf: url)
      guard let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
        throw ReplicaError.message("不是 JSON 对象")
      }
      let app = try store.install(pack: obj)
      statusLine = "已安装 \(app.name)"
      refresh()
    } catch {
      errorText = error.localizedDescription
    }
  }

  func open(_ app: InstalledApp) {
    openInstanceId = app.instanceId
  }

  func closeOpen() {
    openInstanceId = nil
  }

  func htmlDocument(for app: InstalledApp) -> String {
    let entry = app.entry
    let body = app.files[entry] ?? app.files["index.html"] ?? "<p>没有入口文件</p>"
    let bag = store.bag(for: app.packageKey)
    let bagJSON =
      (try? String(
        data: JSONSerialization.data(withJSONObject: bag),
        encoding: .utf8
      )) ?? "{}"
    return """
    <!DOCTYPE html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
    <style>html,body{margin:0;height:100%;font:14px system-ui}</style>
    <script>
    window.__sepzokStorage = \(bagJSON);
    window.sepzok = {
      storage: {
        get: async (k) => window.__sepzokStorage[k] ?? null,
        set: async (k, v) => {
          window.__sepzokStorage[k] = String(v ?? '');
          location.href = 'sepzok-store://set?' + encodeURIComponent(JSON.stringify({
            package_key: \(jsonString(app.packageKey)),
            key: k,
            value: String(v ?? '')
          }));
        },
        remove: async (k) => { delete window.__sepzokStorage[k]; },
        clear: async () => { window.__sepzokStorage = {}; }
      }
    };
    </script></head><body>\(body)</body></html>
    """
  }

  private func jsonString(_ s: String) -> String {
    let data = try? JSONSerialization.data(withJSONObject: s)
    return String(data: data ?? Data("\"\"".utf8), encoding: .utf8) ?? "\"\""
  }
}
