import Foundation
import Photos

/// Save a light-app file onto this phone.
/// Image/video → Photos; other files → Documents/随造.
/// SPA talks via saveUserFileRpc in begin / append / finish chunks.
final class UserFileStore {
    private let lock = NSLock()
    private var session: Session?

    private static let folder = "随造"
    private static let maxChunkBytes = 256 * 1024
    private static let maxTotalBytes = 64 * 1024 * 1024

    func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "available":
            return ShellRpc.ok([
                "save": true,
                "folder": Self.folder,
                "maxBytes": Self.maxTotalBytes,
                "chunkBytes": Self.maxChunkBytes,
            ])
        case "begin":
            return begin(body)
        case "append":
            return append(body)
        case "finish":
            return finish(body)
        case "cancel":
            return cancel(body)
        default:
            return ShellRpc.err(400, "未知保存方法：\(method)")
        }
    }

    private func begin(_ body: [String: Any]) -> String {
        if body["dest"] != nil || body["where"] != nil || body["folder"] != nil {
            return ShellRpc.err(400, "保存位置由宿主按类型决定")
        }
        let name = Self.sanitizeFileName(body["name"] as? String ?? "")
        let mime = ((body["mimeType"] as? String) ?? "application/octet-stream")
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
        let dest = Self.destForMime(mime)
        lock.lock()
        defer { lock.unlock() }
        if let current = session {
            try? FileManager.default.removeItem(at: current.temp)
            session = nil
        }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("user-save", isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let temp = dir.appendingPathComponent("\(UUID().uuidString)-\(name)")
            FileManager.default.createFile(atPath: temp.path, contents: Data())
            session = Session(id: UUID().uuidString, name: name, mime: mime, dest: dest, temp: temp)
            return ShellRpc.ok(["id": session!.id])
        } catch {
            return ShellRpc.err(500, "存不到这台手机")
        }
    }

    private func append(_ body: [String: Any]) -> String {
        let id = (body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let b64 = body["base64"] as? String ?? ""
        if id.isEmpty { return ShellRpc.err(400, "缺少保存会话") }
        if b64.isEmpty { return ShellRpc.err(400, "缺少文件内容") }
        guard let bytes = Data(base64Encoded: b64) else {
            return ShellRpc.err(400, "文件内容无效")
        }
        if bytes.isEmpty { return ShellRpc.err(400, "文件内容为空") }
        if bytes.count > Self.maxChunkBytes { return ShellRpc.err(413, "这一段太大") }
        lock.lock()
        defer { lock.unlock() }
        guard let current = session, current.id == id else {
            return ShellRpc.err(404, "保存会话已结束")
        }
        if current.bytes + bytes.count > Self.maxTotalBytes {
            try? FileManager.default.removeItem(at: current.temp)
            session = nil
            return ShellRpc.err(413, "文件太大")
        }
        do {
            let handle = try FileHandle(forWritingTo: current.temp)
            defer { try? handle.close() }
            try handle.seekToEnd()
            try handle.write(contentsOf: bytes)
            current.bytes += bytes.count
            return ShellRpc.ok(["ok": true, "bytes": current.bytes])
        } catch {
            return ShellRpc.err(500, "存不到这台手机")
        }
    }

    private func finish(_ body: [String: Any]) -> String {
        let id = (body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if id.isEmpty { return ShellRpc.err(400, "缺少保存会话") }
        lock.lock()
        guard let current = session, current.id == id else {
            lock.unlock()
            return ShellRpc.err(404, "保存会话已结束")
        }
        session = nil
        lock.unlock()
        defer { try? FileManager.default.removeItem(at: current.temp) }
        if current.dest == "pictures" || current.dest == "movies" {
            switch Self.saveToPhotos(current) {
            case .saved:
                return ShellRpc.ok([
                    "name": current.name,
                    "where": current.dest,
                    "folder": Self.folder,
                ])
            case .denied:
                return ShellRpc.err(403, "未允许保存到相册")
            case .failed:
                return ShellRpc.err(500, "存不到相册")
            }
        }
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let folder = docs.appendingPathComponent(Self.folder, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let dest = folder.appendingPathComponent(current.name)
            if FileManager.default.fileExists(atPath: dest.path) {
                try FileManager.default.removeItem(at: dest)
            }
            try FileManager.default.copyItem(at: current.temp, to: dest)
            return ShellRpc.ok([
                "name": current.name,
                "where": "downloads",
                "folder": Self.folder,
            ])
        } catch {
            return ShellRpc.err(500, "存不到这台手机")
        }
    }

    private func cancel(_ body: [String: Any]) -> String {
        let id = (body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        lock.lock()
        defer { lock.unlock() }
        if let current = session, id.isEmpty || current.id == id {
            try? FileManager.default.removeItem(at: current.temp)
            session = nil
        }
        return ShellRpc.ok()
    }

    private static func destForMime(_ mime: String) -> String {
        if mime.hasPrefix("image/") { return "pictures" }
        if mime.hasPrefix("video/") { return "movies" }
        return "downloads"
    }

    private enum PhotosSaveResult {
        case saved
        case denied
        case failed
    }

    private static func saveToPhotos(_ current: Session) -> PhotosSaveResult {
        guard PlistPrivacy.photoAdd else { return .denied }
        let sem = DispatchSemaphore(value: 0)
        var result: PhotosSaveResult = .failed
        let run = {
            var created = false
            PHPhotoLibrary.shared().performChanges({
                let request: PHAssetChangeRequest?
                if current.dest == "movies" {
                    request = PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: current.temp)
                } else {
                    request = PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: current.temp)
                }
                created = request != nil
            }, completionHandler: { success, _ in
                result = success && created ? .saved : .failed
                sem.signal()
            })
        }
        if #available(iOS 14, *) {
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                if status == .authorized || status == .limited {
                    run()
                } else {
                    result = .denied
                    sem.signal()
                }
            }
        } else {
            PHPhotoLibrary.requestAuthorization { status in
                if status == .authorized {
                    run()
                } else {
                    result = .denied
                    sem.signal()
                }
            }
        }
        _ = sem.wait(timeout: .now() + 20)
        return result
    }

    static func sanitizeFileName(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let safe = trimmed
            .replacingOccurrences(of: #"[\\/:*?"<>|]"#, with: "_", options: .regularExpression)
            .replacingOccurrences(of: "..", with: "_")
        let cut = String(safe.prefix(120))
        return cut.isEmpty ? "file" : cut
    }

    private final class Session {
        let id: String
        let name: String
        let mime: String
        let dest: String
        let temp: URL
        var bytes: Int

        init(id: String, name: String, mime: String, dest: String, temp: URL) {
            self.id = id
            self.name = name
            self.mime = mime
            self.dest = dest
            self.temp = temp
            self.bytes = 0
        }
    }
}
