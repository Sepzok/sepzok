import AppKit
import Foundation

/// Host callbacks. The channel's compiled account plugin assigns the real implementations.
enum AuthSurface {
  static var oauthApple: (NSWindow, @escaping (String) -> Void) -> NSObject = { _, emit in
    emit(authPayload(ok: false, code: "unavailable", verifyToken: nil))
    return NSObject()
  }
  static var oauthBrowser: (URL, NSWindow, @escaping (String) -> Void) -> NSObject = { _, _, emit in
    emit(authPayload(ok: false, code: "unavailable", verifyToken: nil))
    return NSObject()
  }
}

func authPayload(ok: Bool, code: String?, verifyToken: String?) -> String {
  var body: [String: Any] = ["ok": ok]
  if let code, !code.isEmpty { body["code"] = code }
  if let verifyToken, !verifyToken.isEmpty { body["verifyToken"] = verifyToken }
  return PocketJSON.stringify(body)
}
