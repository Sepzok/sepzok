import Foundation
import Darwin

/// Application Support/sepzok-data. Paths are relative; traversal is rejected.
public final class DataStoreCore {
    private let root: URL
    private let fm = FileManager.default
    private var writes: [String: FileHandle] = [:]
    private let lock = NSLock()

    public init(root: URL? = nil) {
        if let root {
            self.root = root
        } else {
            let base =
                fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
                ?? fm.temporaryDirectory
            self.root = DurableDataRoot.resolveAndMigrate(base: base)
        }
        try? fm.createDirectory(at: self.root, withIntermediateDirectories: true)
    }

    public func rpc(method: String, bodyJson: String?) -> String {
        do {
            let body = ShellRpc.parseBody(bodyJson)
            switch method {
            case "stat":
                return ShellRpc.ok(stat(try resolve(try reqString(body, "path"))))
            case "readChunk":
                return ShellRpc.ok(try readChunk(body))
            case "writeBegin":
                try writeBegin(try resolve(try reqString(body, "path")))
                return ShellRpc.ok()
            case "writeChunk":
                try writeChunk(body)
                return ShellRpc.ok()
            case "writeEnd":
                try writeEnd(try resolve(try reqString(body, "path")))
                return ShellRpc.ok()
            case "delete":
                let url = try resolve(try reqString(body, "path"))
                try? fm.removeItem(at: url)
                return ShellRpc.ok()
            case "list":
                return ShellRpc.ok(["names": listDir(try resolve(try reqString(body, "path")))])
            case "mkdir":
                try fm.createDirectory(
                    at: try resolve(try reqString(body, "path")),
                    withIntermediateDirectories: true,
                )
                return ShellRpc.ok()
            case "exists":
                let url = try resolve(try reqString(body, "path"))
                return ShellRpc.ok(["exists": fm.fileExists(atPath: url.path)])
            case "rmrf":
                let url = try resolve(try reqString(body, "path"))
                try? fm.removeItem(at: url)
                return ShellRpc.ok()
            case "commitHead":
                let from = try resolve(try reqString(body, "from"))
                let to = try resolve(try reqString(body, "to"))
                let dir = to.deletingLastPathComponent()
                guard to.lastPathComponent == "meta.json", dir.lastPathComponent == "db",
                      from.deletingLastPathComponent() == dir, from.pathExtension == "tmp"
                else { return ShellRpc.err(400, "记录路径无效") }
                let fd = open(dir.appendingPathComponent(".commit.lock").path, O_RDWR | O_CREAT, 0o600)
                guard fd >= 0 else { return ShellRpc.err(500, "暂时无法保存") }
                defer { close(fd) }
                guard flock(fd, LOCK_EX) == 0 else { return ShellRpc.err(500, "暂时无法保存") }
                defer { flock(fd, LOCK_UN) }
                let old = fm.fileExists(atPath: to.path) ? try String(contentsOf: to, encoding: .utf8) : nil
                guard old == (body["expected"] as? String) else { return ShellRpc.ok(["committed": false]) }
                guard Darwin.rename(from.path, to.path) == 0 else { return ShellRpc.err(500, "无法保存记录") }
                return ShellRpc.ok(["committed": true])
            case "rename":
                let from = try resolve(try reqString(body, "from"))
                let to = try resolve(try reqString(body, "to"))
                try fm.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
                var isDir: ObjCBool = false
                let destExists = fm.fileExists(atPath: to.path, isDirectory: &isDir)
                if destExists && !isDir.boolValue {
                    _ = try fm.replaceItemAt(to, withItemAt: from, backupItemName: nil, options: [])
                    return ShellRpc.ok()
                }
                if destExists { try? fm.removeItem(at: to) }
                try fm.moveItem(at: from, to: to)
                return ShellRpc.ok()
            case "listAppMetas":
                return ShellRpc.ok(try listAppMetas(body))
            default:
                return ShellRpc.err(400, "未知数据存储方法：\(method)")
            }
        } catch let err as StoreError {
            return ShellRpc.err(err.status, err.message)
        } catch {
            return ShellRpc.err(500, "本机应用库异常，请稍后再试")
        }
    }

    func resolve(_ rel: String) throws -> URL {
        let n = try Self.normalizeRel(rel)
        // Foundation can shorten /private/tmp only for existing paths.
        // Resolve the existing base first so a new file uses the same prefix.
        let base = root.standardizedFileURL
        let dest = base.appendingPathComponent(n).standardizedFileURL
        let rootPath = base.path
        let destPath = dest.path
        if destPath != rootPath && !destPath.hasPrefix(rootPath + "/") {
            throw StoreError(400, "invalid durable path")
        }
        return dest
    }

    static func normalizeRel(_ rel: String) throws -> String {
        let n =
            rel.replacingOccurrences(of: "\\", with: "/")
            .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if n.isEmpty { throw StoreError(400, "invalid durable path") }
        let parts = n.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        for part in parts {
            if part.isEmpty || part == "." || part == ".." || part.contains("\0") {
                throw StoreError(400, "invalid durable path")
            }
        }
        return parts.joined(separator: "/")
    }

    private func stat(_ url: URL) -> [String: Any] {
        var isDir: ObjCBool = false
        if !fm.fileExists(atPath: url.path, isDirectory: &isDir) {
            return ["missing": true]
        }
        let size = (try? fm.attributesOfItem(atPath: url.path)[.size] as? NSNumber)?.int64Value ?? 0
        return ["missing": false, "size": size, "isDir": isDir.boolValue]
    }

    private func readChunk(_ body: [String: Any]) throws -> [String: Any] {
        let url = try resolve(try reqString(body, "path"))
        guard fm.fileExists(atPath: url.path) else {
            return ["b64": "", "eof": true]
        }
        let attrs = try fm.attributesOfItem(atPath: url.path)
        let size = (attrs[.size] as? NSNumber)?.intValue ?? 0
        let offset = max(intValue(body["offset"]), 0)
        let maxN = min(max(intValue(body["max"], fallback: 180_000), 1), 512_000)
        if offset >= size {
            return ["b64": "", "eof": true]
        }
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        if offset > 0 {
            try handle.seek(toOffset: UInt64(offset))
        }
        let slice = handle.readData(ofLength: maxN)
        return ["b64": slice.base64EncodedString(), "eof": offset + slice.count >= size]
    }

    private func writeBegin(_ url: URL) throws {
        try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        fm.createFile(atPath: url.path, contents: Data())
        lock.lock()
        writes[url.path]?.closeFile()
        writes[url.path] = try FileHandle(forWritingTo: url)
        lock.unlock()
    }

    private func writeChunk(_ body: [String: Any]) throws {
        let url = try resolve(try reqString(body, "path"))
        lock.lock()
        guard let handle = writes[url.path] else {
            lock.unlock()
            throw StoreError(409, "write not begun")
        }
        lock.unlock()
        let b64 = body["b64"] as? String ?? ""
        if b64.isEmpty { return }
        guard let data = Data(base64Encoded: b64) else {
            throw StoreError(400, "invalid b64")
        }
        handle.write(data)
    }

    private func writeEnd(_ url: URL) throws {
        lock.lock()
        guard let handle = writes.removeValue(forKey: url.path) else {
            lock.unlock()
            throw StoreError(409, "write not begun")
        }
        lock.unlock()
        handle.closeFile()
    }

    private func listDir(_ url: URL) -> [String] {
        (try? fm.contentsOfDirectory(atPath: url.path))?.sorted() ?? []
    }

    /// One-shot catalog read: scan appsDir/*/meta.json, strip bodies/chat/restore.
    private func listAppMetas(_ body: [String: Any]) throws -> [String: Any] {
        let raw = (body["path"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let rel = raw.isEmpty ? "apps" : raw
        let appsDir = try resolve(rel)
        var metas: [[String: Any]] = []
        var isDir: ObjCBool = false
        guard fm.fileExists(atPath: appsDir.path, isDirectory: &isDir), isDir.boolValue else {
            return ["metas": metas]
        }
        let children = (try? fm.contentsOfDirectory(atPath: appsDir.path))?.sorted() ?? []
        for name in children {
            let child = appsDir.appendingPathComponent(name)
            var childIsDir: ObjCBool = false
            guard fm.fileExists(atPath: child.path, isDirectory: &childIsDir), childIsDir.boolValue else {
                continue
            }
            let metaURL = child.appendingPathComponent("meta.json")
            guard let data = try? Data(contentsOf: metaURL),
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            else { continue }
            var row = obj
            if ((row["id"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                row["id"] = name
            }
            row.removeValue(forKey: "files")
            row.removeValue(forKey: "messages")
            row.removeValue(forKey: "restorePoint")
            row.removeValue(forKey: "createPlan")
            row.removeValue(forKey: "createDraft")
            row.removeValue(forKey: "taskBrief")
            row.removeValue(forKey: "pendingAsk")
            row.removeValue(forKey: "liveAsk")
            row.removeValue(forKey: "pendingContinue")
            row.removeValue(forKey: "sessionDiagnostics")
            row.removeValue(forKey: "sessionUsage")
            row.removeValue(forKey: "sessionModel")
            row.removeValue(forKey: "sessionModels")
            row.removeValue(forKey: "sessionProviderId")
            row.removeValue(forKey: "harnessSession")
            // Keep ports / quickActions — Linked catalog uses packageKey; capability
            // discovery still needs ports on slim list rows (same as Android / web).
            metas.append(row)
        }
        return ["metas": metas]
    }

    private func reqString(_ body: [String: Any], _ name: String) throws -> String {
        let v = (body[name] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if v.isEmpty { throw StoreError(400, "缺少 \(name)") }
        return v
    }

    private func intValue(_ raw: Any?, fallback: Int = 0) -> Int {
        if let n = raw as? Int { return n }
        if let n = raw as? NSNumber { return n.intValue }
        if let s = raw as? String, let n = Int(s) { return n }
        return fallback
    }

    struct StoreError: Error {
        let status: Int
        let message: String
        public init(_ status: Int, _ message: String) {
            self.status = status
            self.message = message
        }
    }
}

private enum DurableDataRoot {
    static let nextName = "sepzok-data"

    static func resolveAndMigrate(base: URL) -> URL {
        base.appendingPathComponent(nextName, isDirectory: true)
    }
}
