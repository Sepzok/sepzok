import UIKit

/// Host callbacks for store purchases. The channel's store plugin assigns the real implementations.
enum StoreSurface {
    static var available: () -> Bool = { false }
    static var emit: (String) -> Void = { _ in }
    static var products: ([String], UIViewController, @escaping (String) -> Void) -> Void = { _, _, done in
        done(storePurchasePayload(ok: false, phase: "failed", code: "unavailable"))
    }
    static var purchase: (String, String, UIViewController, @escaping (String) -> Void) -> Void = { _, _, _, done in
        done(storePurchasePayload(ok: false, phase: "failed", code: "unavailable"))
    }
    static var restore: (@escaping (String) -> Void) -> Void = { done in
        done(storePurchasePayload(ok: false, phase: "restore", code: "unavailable"))
    }
    static var pendingJSON: () -> String = { "{\"ok\":true,\"pending\":[]}" }
    static var finish: (String) -> Void = { _ in }
}

func storePurchasePayload(ok: Bool, phase: String, code: String?) -> String {
    var body: [String: Any] = ["ok": ok, "phase": phase]
    if let code, !code.isEmpty { body["code"] = code }
    return PocketJSON.stringify(body)
}
