import Foundation

/// Save a light-app file onto this Mac (Downloads/随造).
public final class UserFileStore {
  private let lock = NSLock()
  private var session: Session?

  private static let folder = "随造"
  private static let maxChunkBytes = 256 * 1024
  private static let maxTotalBytes = 64 * 1024 * 1024

  public func rpc(method: String, bodyJson: String?) -> String {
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
    let name = Self.sanitizeFileName(body["name"] as? String ?? "")
    let mime = ((body["mimeType"] as? String) ?? "application/octet-stream")
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .lowercased()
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
      session = Session(id: UUID().uuidString, name: name, mime: mime, temp: temp)
      return ShellRpc.ok(["id": session!.id])
    } catch {
      return ShellRpc.err(500, "存不到这台电脑")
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
      return ShellRpc.err(500, "存不到这台电脑")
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
    let downloads = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
      ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Downloads")
    let folder = downloads.appendingPathComponent(Self.folder, isDirectory: true)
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
      return ShellRpc.err(500, "存不到这台电脑")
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
    let temp: URL
    var bytes: Int

    public init(id: String, name: String, mime: String, temp: URL) {
      self.id = id
      self.name = name
      self.mime = mime
      self.temp = temp
      self.bytes = 0
    }
  }
}
