import Foundation

private var previousUncaughtExceptionHandler: (@convention(c) (NSException) -> Void)?

private func sepzokUncaughtExceptionHandler(_ exception: NSException) {
    NativeCrashLog.write(
        kind: "uncaught",
        message: exception.reason ?? exception.name.rawValue,
        stack: exception.callStackSymbols.joined(separator: "\n"),
        extra: ["thread": Thread.current.name ?? "main"]
    )
    previousUncaughtExceptionHandler?(exception)
}

/// Persist native / JS / abnormal-exit events so the SPA can journal them.
/// Same file names and JSON shape as Android `NativeCrashLog`.
public enum NativeCrashLog {
    private static let fileName = "pocket-last-crash.json"
    private static let ringFileName = "pocket-crash-ring.json"
    private static let lifecycleFileName = "pocket-last-lifecycle.json"
    private static let maxStack = 8_000
    private static let ringMax = 8
    private static let pauseQuickMs: Int = 8_000
    private static let lock = NSLock()
    private static var installed = false

    private static var filesDir: URL {
        let root = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = root.appendingPathComponent("sepzok-crash", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    public static func install() {
        lock.lock()
        defer { lock.unlock() }
        if installed { return }
        installed = true
        previousUncaughtExceptionHandler = NSGetUncaughtExceptionHandler()
        NSSetUncaughtExceptionHandler(sepzokUncaughtExceptionHandler)
    }

    public static func write(
        kind: String,
        message: String,
        stack: String? = nil,
        extra: [String: Any]? = nil
    ) {
        lock.lock()
        defer { lock.unlock() }
        let doc = buildDoc(kind: kind, message: message, stack: stack, extra: extra)
        let text = PocketJSON.stringify(doc)
        writeAtomic(filesDir.appendingPathComponent(fileName), text)
        appendRing(doc)
    }

    static func writeIfAbsent(
        kind: String,
        message: String,
        stack: String? = nil,
        extra: [String: Any]? = nil
    ) {
        lock.lock()
        let exists = FileManager.default.fileExists(atPath: filesDir.appendingPathComponent(fileName).path)
        lock.unlock()
        if exists { return }
        write(kind: kind, message: message, stack: stack, extra: extra)
    }

    public static func peek() -> String {
        lock.lock()
        defer { lock.unlock() }
        return readFile(filesDir.appendingPathComponent(fileName), delete: false)
    }

    static func peekRing() -> String {
        lock.lock()
        defer { lock.unlock() }
        let text = readFile(filesDir.appendingPathComponent(ringFileName), delete: false)
        return text.hasPrefix("[") ? text : "[]"
    }

    public static func consume() -> String {
        lock.lock()
        defer { lock.unlock() }
        return readFile(filesDir.appendingPathComponent(fileName), delete: true)
    }

    static func consumeRing() -> String {
        lock.lock()
        defer { lock.unlock() }
        let text = readFile(filesDir.appendingPathComponent(ringFileName), delete: false)
        try? FileManager.default.removeItem(at: filesDir.appendingPathComponent(ringFileName))
        return text.hasPrefix("[") ? text : "[]"
    }

    public static func noteJsCrash(_ json: String?) {
        let text = (json ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.hasPrefix("{") else { return }
        let parsed = PocketJSON.parseObject(text)
        let message = (parsed["message"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !message.isEmpty else { return }
        let kindRaw = (parsed["kind"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let kind = (kindRaw.isEmpty ? "js_uncaught" : kindRaw).prefix(40)
        let stack = (parsed["stack"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        writeIfAbsent(
            kind: String(kind),
            message: message,
            stack: (stack?.isEmpty == false) ? stack : nil
        )
    }

    static func noteLifecycle(_ state: String) {
        lock.lock()
        defer { lock.unlock() }
        let doc: [String: Any] = [
            "state": String(state.prefix(24)),
            "ts": Int(Date().timeIntervalSince1970 * 1000),
        ]
        writeAtomic(filesDir.appendingPathComponent(lifecycleFileName), PocketJSON.stringify(doc))
    }

    /// Call once at process start. Foreground SIGKILL still leaves a dirty_exit row.
    static func noteAbnormalExitIfNeeded() {
        lock.lock()
        let lifecyclePath = filesDir.appendingPathComponent(lifecycleFileName)
        let text = readFile(lifecyclePath, delete: false)
        lock.unlock()
        guard text.hasPrefix("{") else { return }
        let prev = PocketJSON.parseObject(text)
        let state = (prev["state"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let ts = (prev["ts"] as? Int)
            ?? (prev["ts"] as? Double).map { Int($0) }
            ?? 0
        let now = Int(Date().timeIntervalSince1970 * 1000)
        let age = ts > 0 ? now - ts : Int.max
        let quickPause = state == "pause" && age >= 0 && age <= pauseQuickMs
        if state == "resume" || state == "created" || quickPause {
            writeIfAbsent(
                kind: "dirty_exit",
                message: quickPause ? "前台异常退出（划掉/强杀）" : "前台异常退出（未捕获）",
                extra: [
                    "lastState": quickPause ? "pause_quick" : state,
                    "ageMs": age,
                ]
            )
        }
    }

    private static func appendRing(_ doc: [String: Any]) {
        let path = filesDir.appendingPathComponent(ringFileName)
        var arr: [[String: Any]] = []
        let existing = readFile(path, delete: false)
        if existing.hasPrefix("["),
           let data = existing.data(using: .utf8),
           let parsed = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
            arr = parsed
        }
        arr.append(doc)
        while arr.count > ringMax {
            arr.removeFirst()
        }
        if let data = try? JSONSerialization.data(withJSONObject: arr),
           let text = String(data: data, encoding: .utf8) {
            writeAtomic(path, text)
        }
    }

    private static func writeAtomic(_ url: URL, _ text: String) {
        let tmp = url.appendingPathExtension("tmp")
        do {
            try text.write(to: tmp, atomically: true, encoding: .utf8)
            if FileManager.default.fileExists(atPath: url.path) {
                try FileManager.default.removeItem(at: url)
            }
            try FileManager.default.moveItem(at: tmp, to: url)
        } catch {
            try? text.write(to: url, atomically: true, encoding: .utf8)
            try? FileManager.default.removeItem(at: tmp)
        }
    }

    private static func readFile(_ url: URL, delete: Bool) -> String {
        guard FileManager.default.fileExists(atPath: url.path) else { return "" }
        do {
            let text = try String(contentsOf: url, encoding: .utf8)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if delete {
                try? FileManager.default.removeItem(at: url)
            }
            if text.hasPrefix("{") || text.hasPrefix("[") { return text }
            return ""
        } catch {
            return ""
        }
    }

    private static func buildDoc(
        kind: String,
        message: String,
        stack: String?,
        extra: [String: Any]?
    ) -> [String: Any] {
        var doc: [String: Any] = [
            "kind": String(kind.prefix(40)),
            "message": String(message.prefix(500)),
            "ts": Int(Date().timeIntervalSince1970 * 1000),
        ]
        if let stack, !stack.isEmpty {
            doc["stack"] = String(stack.prefix(maxStack))
        }
        if let extra {
            for (key, value) in extra {
                if key == "kind" || key == "message" || key == "stack" || key == "ts" { continue }
                doc[key] = value
            }
        }
        return doc
    }
}
