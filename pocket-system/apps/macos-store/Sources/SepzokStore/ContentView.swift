import AppKit
import Darwin
import Foundation
import SepzokStoreCore
import SwiftUI

struct ContentView: View {
  @StateObject private var host = MacHostModel()

  var body: some View {
    Group {
      if let handler = host.schemeHandler {
        HostWebView(
          schemeHandler: handler,
          hostBridgeToken: host.hostBridgeToken,
          hostSessionSecret: host.hostSessionSecret
        )
        .id("sepzok-mac-host-webview")
      } else {
        ProgressView("正在启动随造桌面…")
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color(nsColor: .windowBackgroundColor))
    // GatewayStore touches Keychain — must not run inside StateObject.init on the
    // main thread before the run loop is spinning (unsigned builds deadlock).
    .task { host.bootstrap() }
    .onDisappear { host.stop() }
  }
}

@MainActor
final class MacHostModel: ObservableObject {
  @Published private(set) var schemeHandler: AssetSchemeHandler?
  private(set) var hostBridgeToken = ""
  private(set) var hostSessionSecret = ""
  private var gateway: GatewayCore?
  private var peerStop: (() -> Void)?
  private var cloudStop: (() -> Void)?
  private var bootstrapped = false

  func bootstrap() {
    if bootstrapped { return }
    bootstrapped = true
    NativeCrashLog.install()
    let token = GatewayStore.randomHex(32)
    hostBridgeToken = token
    let gateway = GatewayCore { (_: [String: Any]) in }
    self.gateway = gateway
    hostSessionSecret = gateway.hostSessionSecret()
    let handler = AssetSchemeHandler(gateway: gateway, hostBridgeToken: token)
    handler.hostHttp.onResult = { (_: [String: Any]) in }
    schemeHandler = handler

    peerStop = MacHostPeerSlots.startPeerServices?(handler)
    cloudStop = MacHostPeerSlots.attachCloudCap?(handler)
  }

  func stop() {
    schemeHandler?.speech.shutdown()
    cloudStop?()
    cloudStop = nil
    peerStop?()
    peerStop = nil
  }
}