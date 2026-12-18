import AppKit
import Foundation
import SwiftUI

@main
struct SepzokStoreApp: App {
  @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

  var body: some Scene {
    WindowGroup("随造桌面") {
      ContentView()
        .frame(minWidth: 960, minHeight: 640)
    }
    .defaultSize(width: 1280, height: 800)
  }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
  func applicationDidFinishLaunching(_ notification: Notification) {
    AppleChannelPlugins.install()
    NSApp.setActivationPolicy(.regular)
    NSApp.activate(ignoringOtherApps: true)
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
    true
  }
}
