import Foundation

public final class GatewayRateLimit {
    private struct Bucket {
        var start: TimeInterval
        var count: Int
    }

    private let lock = NSLock()
    private var buckets: [String: Bucket] = [:]

    private static let windowMs: TimeInterval = 60_000
    private static let maxInvokePerWindow = 120

    func check(_ principal: String) -> (Bool, String?) {
        lock.lock()
        defer { lock.unlock() }
        let now = Date().timeIntervalSince1970 * 1000
        var entry = buckets[principal]
        if entry == nil || now - entry!.start > Self.windowMs {
            entry = Bucket(start: now, count: 0)
        }
        entry!.count += 1
        buckets[principal] = entry!
        if entry!.count > Self.maxInvokePerWindow {
            return (false, "调用过于频繁，请稍后再试")
        }
        return (true, nil)
    }
}
