import Foundation

/// Application Support log dump for Settings → Developer.
public final class AppLogCore {
    public static let shared = AppLogCore()
    private let lock = NSLock()
    private var lines: [String] = []
    private let maxLines = 400
    private let maxChars = 80_000
    private let fileURL: URL

    private init() {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = support.appendingPathComponent("pocket", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        fileURL = dir.appendingPathComponent("app.log")
        if let text = try? String(contentsOf: fileURL, encoding: .utf8) {
            lines = text.split(separator: "\n", omittingEmptySubsequences: false).map(String.init)
        }
    }

    func append(_ line: String) {
        lock.lock()
        lines.append(line)
        if lines.count > maxLines {
            lines.removeFirst(lines.count - maxLines)
        }
        persistLocked()
        lock.unlock()
    }

    public func rpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "available":
            return ShellRpc.ok(["available": true])
        case "dump":
            return ShellRpc.ok(dump())
        default:
            return ShellRpc.err(400, "未知本机日志方法：\(method)")
        }
    }

    private func dump() -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        var text = lines.joined(separator: "\n")
        var truncated = false
        if text.count > maxChars {
            text = String(text.suffix(maxChars))
            truncated = true
        }
        return [
            "available": true,
            "text": text,
            "truncated": truncated,
            "lineCount": lines.count,
        ]
    }

    private func persistLocked() {
        try? lines.joined(separator: "\n").write(to: fileURL, atomically: true, encoding: .utf8)
    }
}
