import Foundation
import UIKit

/// Host callbacks. The channel's compiled account plugin assigns the real implementations.
enum AuthSurface {
    #if SEPZOK_FUSION
    static var fusionAvailable: () -> Bool = { false }
    static var fusionStart: (String, String, String, String, String, UIViewController, @escaping (String) -> Void) -> Void = { _, _, _, _, _, _, emit in
        emit(authPayload(ok: false, code: "unavailable", verifyToken: nil))
    }
    #endif
    static var oauthApple: (UIViewController, @escaping (String) -> Void) -> NSObject = { _, emit in
        emit(authPayload(ok: false, code: "unavailable", verifyToken: nil))
        return NSObject()
    }
    static var oauthBrowser: (URL, UIViewController, @escaping (String) -> Void) -> NSObject = { _, _, emit in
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
