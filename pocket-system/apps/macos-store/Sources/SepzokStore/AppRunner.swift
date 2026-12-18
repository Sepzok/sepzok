import SepzokStoreCore
import SwiftUI
import WebKit

struct AppRunner: NSViewRepresentable {
  let html: String
  let packageKey: String
  let onStorageSet: (String, String, String) -> Void

  func makeNSView(context: Context) -> WKWebView {
    let config = WKWebViewConfiguration()
    let view = WKWebView(frame: .zero, configuration: config)
    view.navigationDelegate = context.coordinator
    return view
  }

  func updateNSView(_ view: WKWebView, context: Context) {
    context.coordinator.onStorageSet = onStorageSet
    if context.coordinator.lastHTML != html {
      context.coordinator.lastHTML = html
      view.loadHTMLString(html, baseURL: URL(string: "https://sepzok.store.local/"))
    }
  }

  func makeCoordinator() -> Coordinator { Coordinator() }

  final class Coordinator: NSObject, WKNavigationDelegate {
    var lastHTML: String?
    var onStorageSet: ((String, String, String) -> Void)?

    func webView(
      _ webView: WKWebView,
      decidePolicyFor navigationAction: WKNavigationAction,
      decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
      guard let url = navigationAction.request.url,
            url.scheme == "sepzok-store",
            url.host == "set",
            let q = url.query?.removingPercentEncoding,
            let data = q.data(using: .utf8),
            let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
            let pk = obj["package_key"] as? String,
            let key = obj["key"] as? String,
            let value = obj["value"] as? String
      else {
        decisionHandler(.allow)
        return
      }
      onStorageSet?(pk, key, value)
      decisionHandler(.cancel)
    }
  }
}
