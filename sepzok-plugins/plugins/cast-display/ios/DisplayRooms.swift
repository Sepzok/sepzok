import Foundation

struct DisplayHttpError: Error {
    let status: Int
    let code: String
    let message: String
    init(_ status: Int, _ code: String, _ message: String) {
        self.status = status
        self.code = code
        self.message = message
    }
}

final class DisplayRequestRow {
    let requestId: String
    let matchCode: String
    let createdAt: Int64
    var expiresAt: Int64
    var status: String
    var claimToken: String?

    init(requestId: String, matchCode: String, createdAt: Int64, expiresAt: Int64, status: String, claimToken: String?) {
        self.requestId = requestId
        self.matchCode = matchCode
        self.createdAt = createdAt
        self.expiresAt = expiresAt
        self.status = status
        self.claimToken = claimToken
    }
}

final class PackageUpload {
    let uploadId: String
    var total: Int
    var chunks: [String?]
    var createdAt: Int64

    init(uploadId: String, total: Int, chunks: [String?], createdAt: Int64) {
        self.uploadId = uploadId
        self.total = total
        self.chunks = chunks
        self.createdAt = createdAt
    }
}

final class DisplayXferFile {
    var total: Int
    var chunks: [String?]
    let bytes: Int
    let encoding: String

    init(total: Int, chunks: [String?], bytes: Int, encoding: String) {
        self.total = total
        self.chunks = chunks
        self.bytes = bytes
        self.encoding = encoding
    }
}

final class DisplayXfer {
    let uploadId: String
    let kind: String
    let direction: String
    let name: String
    let appId: String
    var status: String
    let ticket: String
    var files: [String: DisplayXferFile]
    var createdAt: Int64

    init(
        uploadId: String,
        kind: String,
        direction: String,
        name: String,
        appId: String,
        status: String,
        ticket: String,
        files: [String: DisplayXferFile],
        createdAt: Int64
    ) {
        self.uploadId = uploadId
        self.kind = kind
        self.direction = direction
        self.name = name
        self.appId = appId
        self.status = status
        self.ticket = ticket
        self.files = files
        self.createdAt = createdAt
    }
}

final class DisplayRoom {
    let roomId: String
    let code: String
    var claimNonce: String
    let ownerToken: String
    var packageTicket: String
    var occupierClaimToken: String?
    var packageText: String?
    var appName: String
    var lastHeartbeatAt: Int64
    let createdAt: Int64
    var updatedAt: Int64
    var requests: [DisplayRequestRow]
    var packageUpload: PackageUpload?
    var xfer: DisplayXfer?

    init(
        roomId: String,
        code: String,
        claimNonce: String,
        ownerToken: String,
        packageTicket: String,
        occupierClaimToken: String?,
        packageText: String?,
        appName: String,
        lastHeartbeatAt: Int64,
        createdAt: Int64,
        updatedAt: Int64,
        requests: [DisplayRequestRow]
    ) {
        self.roomId = roomId
        self.code = code
        self.claimNonce = claimNonce
        self.ownerToken = ownerToken
        self.packageTicket = packageTicket
        self.occupierClaimToken = occupierClaimToken
        self.packageText = packageText
        self.appName = appName
        self.lastHeartbeatAt = lastHeartbeatAt
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.requests = requests
    }
}

enum DisplayRooms {
    static let requestTtlMs: Int64 = 30_000
    static let sessionTtlMs: Int64 = 15 * 60_000
    static let packageMaxBytes = 32 * 1024 * 1024
    static let packageChunkChars = 16_000
    static let packageMaxChunks = 4096
    static let packageUploadTtlMs: Int64 = 120_000
    static let xferChunkChars = 16_000
    static let xferMaxBytes = 256 * 1024 * 1024

    static func isCode(_ value: String) -> Bool {
        value.range(of: "^[a-z0-9]{8}$", options: .regularExpression) != nil
    }

    static func nowMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    static func randomToken(_ bytes: Int = 24) -> String {
        var buf = [UInt8](repeating: 0, count: bytes)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes, &buf)
        return Data(buf).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    static func randomCode() -> String {
        var buf = [UInt8](repeating: 0, count: 5)
        _ = SecRandomCopyBytes(kSecRandomDefault, 5, &buf)
        return buf.map { String(format: "%02x", $0) }.joined().prefix(8).description
    }

    static func createBlank() -> DisplayRoom {
        let now = nowMs()
        return DisplayRoom(
            roomId: "d_\(randomToken(10))",
            code: randomCode(),
            claimNonce: randomCode(),
            ownerToken: randomToken(32),
            packageTicket: randomToken(16),
            occupierClaimToken: nil,
            packageText: nil,
            appName: "",
            lastHeartbeatAt: 0,
            createdAt: now,
            updatedAt: now,
            requests: []
        )
    }

    static func expireStale(_ room: DisplayRoom, now: Int64 = nowMs()) {
        for row in room.requests {
            if row.status == "pending" && row.expiresAt <= now {
                row.status = "expired"
                row.claimToken = nil
            }
        }
        if let token = room.occupierClaimToken, !token.isEmpty,
           room.lastHeartbeatAt > 0,
           now - room.lastHeartbeatAt > sessionTtlMs
        {
            room.occupierClaimToken = nil
            room.packageText = nil
            room.appName = ""
            room.lastHeartbeatAt = 0
            room.packageUpload = nil
            room.xfer = nil
        }
        if let upload = room.packageUpload, now - upload.createdAt > packageUploadTtlMs {
            room.packageUpload = nil
        }
    }

    static func phase(_ room: DisplayRoom, now: Int64 = nowMs()) -> String {
        expireStale(room, now: now)
        if let token = room.occupierClaimToken, !token.isEmpty { return "occupied" }
        if room.requests.contains(where: { $0.status == "pending" && $0.expiresAt > now }) {
            return "pending"
        }
        return "waiting"
    }

    static func nextMatchCode(_ room: DisplayRoom, now: Int64 = nowMs()) throws -> String {
        let used = Set(room.requests.filter { $0.status == "pending" && $0.expiresAt > now }.map(\.matchCode))
        for _ in 0..<80 {
            let n = Int.random(in: 0..<10_000)
            let code = String(format: "%04d", n)
            if !used.contains(code) { return code }
        }
        throw DisplayHttpError(503, "match_exhausted", "待确认太多，请稍后再试")
    }

    static func publicState(_ room: DisplayRoom, includeOwner: Bool) -> [String: Any] {
        let now = nowMs()
        expireStale(room, now: now)
        let phaseNow = phase(room, now: now)
        var pending: [[String: Any]] = []
        for row in room.requests where row.status == "pending" && row.expiresAt > now {
            var item: [String: Any] = ["matchCode": row.matchCode]
            if includeOwner { item["requestId"] = row.requestId }
            pending.append(item)
        }
        var out: [String: Any] = [
            "ok": true,
            "status": phaseNow,
            "code": room.code,
            "pending": pending,
        ]
        if phaseNow == "occupied" {
            out["appName"] = room.appName
            out["hasPackage"] = !(room.packageText ?? "").isEmpty
            if includeOwner { out["packageTicket"] = room.packageTicket }
            if let xfer = room.xfer {
                var totalBytes = 0
                var receivedBytes = 0
                let files: [[String: Any]] = xfer.files.map { path, slot in
                    totalBytes += slot.bytes
                    if xfer.status == "ready" {
                        receivedBytes += slot.bytes
                    } else if slot.total > 0 {
                        let done = slot.chunks.filter { $0 != nil }.count
                        receivedBytes += (slot.bytes * done) / slot.total
                    }
                    return ["path": path, "bytes": slot.bytes, "encoding": slot.encoding]
                }
                out["xfer"] = [
                    "uploadId": xfer.uploadId,
                    "kind": xfer.kind,
                    "direction": xfer.direction,
                    "name": xfer.name,
                    "appId": xfer.appId,
                    "status": xfer.status,
                    "files": files,
                    "ticket": xfer.ticket,
                    "receivedBytes": receivedBytes,
                    "totalBytes": totalBytes,
                ]
            }
        } else {
            out["claimNonce"] = room.claimNonce
        }
        return out
    }

    static func publicRequest(_ row: DisplayRequestRow) -> [String: Any] {
        let now = nowMs()
        var status = row.status
        if status == "pending" && row.expiresAt <= now { status = "expired" }
        var out: [String: Any] = [
            "ok": true,
            "requestId": row.requestId,
            "matchCode": row.matchCode,
            "status": status,
        ]
        if status == "approved", let token = row.claimToken, !token.isEmpty {
            out["claimToken"] = token
        }
        return out
    }

    static func applyCreateRequest(_ room: DisplayRoom) throws -> DisplayRequestRow {
        let now = nowMs()
        expireStale(room, now: now)
        if let token = room.occupierClaimToken, !token.isEmpty {
            throw DisplayHttpError(409, "occupied", "已经有人在用")
        }
        let req = DisplayRequestRow(
            requestId: "q_\(randomToken(12))",
            matchCode: try nextMatchCode(room, now: now),
            createdAt: now,
            expiresAt: now + requestTtlMs,
            status: "pending",
            claimToken: nil
        )
        room.requests.append(req)
        room.updatedAt = now
        return req
    }

    static func applyApprove(_ room: DisplayRoom, ownerToken: String, requestId: String) throws -> String {
        let now = nowMs()
        expireStale(room, now: now)
        if ownerToken.isEmpty || ownerToken != room.ownerToken {
            throw DisplayHttpError(403, "owner_required", "只有这台大屏可以允许投屏")
        }
        if let token = room.occupierClaimToken, !token.isEmpty {
            throw DisplayHttpError(409, "occupied", "已经有人在用")
        }
        guard let target = room.requests.first(where: { $0.requestId == requestId }) else {
            throw DisplayHttpError(404, "not_found", "没有这条申请")
        }
        if target.status != "pending" || target.expiresAt <= now {
            throw DisplayHttpError(410, "expired", "这条申请已过期")
        }
        let claim = randomToken(32)
        for row in room.requests {
            if row.requestId == requestId {
                row.status = "approved"
                row.claimToken = claim
            } else if row.status == "pending" {
                row.status = "denied"
                row.claimToken = nil
            }
        }
        room.occupierClaimToken = claim
        room.packageText = nil
        room.appName = ""
        room.lastHeartbeatAt = now
        room.packageUpload = nil
        room.updatedAt = now
        return claim
    }

    static func applyDeny(_ room: DisplayRoom, ownerToken: String, requestId: String) throws {
        let now = nowMs()
        expireStale(room, now: now)
        if ownerToken.isEmpty || ownerToken != room.ownerToken {
            throw DisplayHttpError(403, "owner_required", "只有这台大屏可以允许投屏")
        }
        guard let target = room.requests.first(where: { $0.requestId == requestId }) else {
            throw DisplayHttpError(404, "not_found", "没有这条申请")
        }
        target.status = "denied"
        target.claimToken = nil
        room.updatedAt = now
    }

    static func applyPutPackage(_ room: DisplayRoom, claimToken: String, packageText: String, appName: String) throws {
        let now = nowMs()
        expireStale(room, now: now)
        if claimToken.isEmpty || claimToken != room.occupierClaimToken {
            throw DisplayHttpError(403, "claim_required", "投屏已换人或已不存在")
        }
        let bytes = packageText.utf8.count
        if bytes > packageMaxBytes {
            throw DisplayHttpError(413, "package_too_large", "应用包太大，换一个不超过 32MB 的")
        }
        if packageText.isEmpty {
            throw DisplayHttpError(400, "bad_request", "缺少应用包")
        }
        let parsed = PocketJSON.parseObject(packageText)
        if (parsed["format"] as? String) != "pocket-app" || parsed["app"] == nil {
            throw DisplayHttpError(400, "bad_package", "不是随造轻应用包")
        }
        guard let app = parsed["app"] as? [String: Any], app["files"] != nil else {
            throw DisplayHttpError(400, "bad_package", "不是随造轻应用包")
        }
        room.packageTicket = randomToken(16)
        room.packageText = packageText
        let name = appName.isEmpty ? (app["name"] as? String ?? "") : appName
        room.appName = String(name.prefix(80))
        room.lastHeartbeatAt = now
        room.updatedAt = now
        room.packageUpload = nil
    }

    static func applyBeginPackage(_ room: DisplayRoom, claimToken: String, bytes: Int) throws -> String {
        let now = nowMs()
        expireStale(room, now: now)
        if claimToken.isEmpty || claimToken != room.occupierClaimToken {
            throw DisplayHttpError(403, "claim_required", "投屏已换人或已不存在")
        }
        if bytes > packageMaxBytes {
            throw DisplayHttpError(413, "package_too_large", "应用包太大，换一个不超过 32MB 的")
        }
        let uploadId = randomToken(12)
        room.packageUpload = PackageUpload(uploadId: uploadId, total: 0, chunks: [], createdAt: now)
        room.lastHeartbeatAt = now
        room.updatedAt = now
        return uploadId
    }

    static func applyPutChunk(
        _ room: DisplayRoom,
        claimToken: String,
        uploadId: String,
        index: Int,
        total: Int,
        data: String
    ) throws {
        let now = nowMs()
        expireStale(room, now: now)
        if claimToken.isEmpty || claimToken != room.occupierClaimToken {
            throw DisplayHttpError(403, "claim_required", "投屏已换人或已不存在")
        }
        guard let up = room.packageUpload, up.uploadId == uploadId else {
            throw DisplayHttpError(400, "upload_stale", "这次上传已失效，请再选一次应用")
        }
        if total < 1 || total > packageMaxChunks || index < 0 || index >= total {
            throw DisplayHttpError(400, "bad_chunk", "上传分段不对")
        }
        if data.count > packageChunkChars + 200 {
            throw DisplayHttpError(400, "chunk_too_large", "这一段太大")
        }
        if up.total != 0 && up.total != total {
            throw DisplayHttpError(400, "bad_chunk", "上传分段不对")
        }
        while up.chunks.count < total { up.chunks.append(nil) }
        up.total = total
        up.chunks[index] = data
        up.createdAt = now
        room.lastHeartbeatAt = now
        room.updatedAt = now
    }

    static func applyCommitPackage(_ room: DisplayRoom, claimToken: String, uploadId: String, appName: String) throws {
        expireStale(room)
        if claimToken.isEmpty || claimToken != room.occupierClaimToken {
            throw DisplayHttpError(403, "claim_required", "投屏已换人或已不存在")
        }
        guard let up = room.packageUpload, up.uploadId == uploadId else {
            throw DisplayHttpError(400, "upload_stale", "这次上传已失效，请再选一次应用")
        }
        if up.total < 1 || up.chunks.count != up.total || up.chunks.contains(where: { $0 == nil }) {
            throw DisplayHttpError(400, "upload_incomplete", "上传还没齐")
        }
        try applyPutPackage(room, claimToken: claimToken, packageText: up.chunks.compactMap { $0 }.joined(), appName: appName)
    }

    static func applyHeartbeat(_ room: DisplayRoom, claimToken: String) throws {
        let now = nowMs()
        expireStale(room, now: now)
        if claimToken.isEmpty || claimToken != room.occupierClaimToken {
            throw DisplayHttpError(403, "claim_required", "投屏已换人或已不存在")
        }
        room.lastHeartbeatAt = now
        room.updatedAt = now
    }

    static func applyRelease(_ room: DisplayRoom, claimToken: String) throws {
        let now = nowMs()
        expireStale(room, now: now)
        if claimToken.isEmpty || claimToken != room.occupierClaimToken {
            throw DisplayHttpError(403, "claim_required", "投屏已换人或已不存在")
        }
        room.claimNonce = randomCode()
        room.packageTicket = randomToken(16)
        room.occupierClaimToken = nil
        room.packageText = nil
        room.appName = ""
        room.lastHeartbeatAt = 0
        room.requests.removeAll()
        room.packageUpload = nil
        room.xfer = nil
        room.updatedAt = now
    }

    static func sanitizeXferPath(_ raw: String) -> String? {
        let path = raw.replacingOccurrences(of: "\\", with: "/").trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmed = path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if trimmed.isEmpty || trimmed.count > 240 { return nil }
        if trimmed.contains("..") || trimmed.contains("\0") { return nil }
        if trimmed.contains(where: { "<>:\"|?*".contains($0) }) { return nil }
        return trimmed
    }

    private static func requireXferActor(_ room: DisplayRoom, claim: String, owner: String, direction: String) throws {
        let claimOk = !claim.isEmpty && claim == room.occupierClaimToken
        let ownerOk = !owner.isEmpty && owner == room.ownerToken
        if direction == "to-pc" && !claimOk {
            throw DisplayHttpError(403, "claim_required", "投屏已换人或已不存在")
        }
        if direction == "to-phone" && !claimOk && !ownerOk {
            throw DisplayHttpError(403, "claim_required", "投屏已换人或已不存在")
        }
    }

    static func applyBeginXfer(
        _ room: DisplayRoom,
        claim: String,
        owner: String,
        kind: String,
        direction: String,
        name: String,
        appId: String,
        files: [[String: Any]]
    ) throws -> String {
        let now = nowMs()
        expireStale(room, now: now)
        if !["cast", "file"].contains(kind) || !["to-pc", "to-phone"].contains(direction) {
            throw DisplayHttpError(400, "bad_xfer", "传输类型不对")
        }
        try requireXferActor(room, claim: claim, owner: owner, direction: direction)
        var map: [String: DisplayXferFile] = [:]
        var totalBytes = 0
        for row in files {
            guard let path = sanitizeXferPath(row["path"] as? String ?? "") else { continue }
            let bytes = (row["bytes"] as? NSNumber)?.intValue ?? (row["bytes"] as? Int ?? 0)
            if bytes < 0 { continue }
            if bytes > xferMaxBytes {
                throw DisplayHttpError(413, "xfer_too_large", "这个文件太大")
            }
            let encoding = (row["encoding"] as? String) == "base64" ? "base64" : "utf8"
            totalBytes += bytes
            map[path] = DisplayXferFile(total: 0, chunks: [], bytes: bytes, encoding: encoding)
        }
        if map.isEmpty { throw DisplayHttpError(400, "empty_xfer", "没有可传的文件") }
        if totalBytes > xferMaxBytes {
            throw DisplayHttpError(413, "xfer_too_large", "这次传的内容太大")
        }
        let uploadId = randomToken(12)
        room.xfer = DisplayXfer(
            uploadId: uploadId,
            kind: kind,
            direction: direction,
            name: String(name.prefix(80)),
            appId: String(appId.prefix(64)),
            status: "uploading",
            ticket: randomToken(16),
            files: map,
            createdAt: now
        )
        room.lastHeartbeatAt = now
        room.updatedAt = now
        return uploadId
    }

    static func applyPutXferChunk(
        _ room: DisplayRoom,
        claim: String,
        owner: String,
        uploadId: String,
        pathRaw: String,
        index: Int,
        total: Int,
        data: String
    ) throws {
        let now = nowMs()
        expireStale(room, now: now)
        guard let xfer = room.xfer else { throw DisplayHttpError(400, "xfer_stale", "这次传输已失效") }
        try requireXferActor(room, claim: claim, owner: owner, direction: xfer.direction)
        if xfer.uploadId != uploadId { throw DisplayHttpError(400, "xfer_stale", "这次传输已失效") }
        guard let path = sanitizeXferPath(pathRaw), let slot = xfer.files[path] else {
            throw DisplayHttpError(400, "bad_xfer_path", "没有这个文件")
        }
        if total < 1 || total > 2048 || index < 0 || index >= total {
            throw DisplayHttpError(400, "bad_chunk", "上传分段不对")
        }
        if data.count > xferChunkChars + 200 {
            throw DisplayHttpError(400, "chunk_too_large", "这一段太大")
        }
        if slot.total != 0 && slot.total != total {
            throw DisplayHttpError(400, "bad_chunk", "上传分段不对")
        }
        while slot.chunks.count < total { slot.chunks.append(nil) }
        slot.total = total
        slot.chunks[index] = data
        xfer.createdAt = now
        room.lastHeartbeatAt = now
        room.updatedAt = now
    }

    static func applyCommitXfer(_ room: DisplayRoom, claim: String, owner: String, uploadId: String) throws {
        expireStale(room)
        guard let xfer = room.xfer else { throw DisplayHttpError(400, "xfer_stale", "这次传输已失效") }
        try requireXferActor(room, claim: claim, owner: owner, direction: xfer.direction)
        if xfer.uploadId != uploadId { throw DisplayHttpError(400, "xfer_stale", "这次传输已失效") }
        for slot in xfer.files.values {
            if slot.total < 1 || slot.chunks.count != slot.total || slot.chunks.contains(where: { $0 == nil }) {
                throw DisplayHttpError(400, "upload_incomplete", "上传还没齐")
            }
        }
        xfer.status = "ready"
        room.lastHeartbeatAt = nowMs()
        room.updatedAt = room.lastHeartbeatAt
    }

    static func readXferFile(_ room: DisplayRoom, uploadId: String, pathRaw: String) throws -> String {
        guard let xfer = room.xfer else { throw DisplayHttpError(404, "not_found", "还没有这份文件") }
        if xfer.uploadId != uploadId || xfer.status != "ready" {
            throw DisplayHttpError(404, "not_found", "还没有这份文件")
        }
        guard let path = sanitizeXferPath(pathRaw), let slot = xfer.files[path] else {
            throw DisplayHttpError(404, "not_found", "还没有这份文件")
        }
        return slot.chunks.compactMap { $0 }.joined()
    }

    static func applyAckXfer(_ room: DisplayRoom, claim: String, owner: String, uploadId: String) throws {
        expireStale(room)
        guard let xfer = room.xfer else { throw DisplayHttpError(400, "xfer_stale", "这次传输已失效") }
        if xfer.uploadId != uploadId { throw DisplayHttpError(400, "xfer_stale", "这次传输已失效") }
        let claimOk = !claim.isEmpty && claim == room.occupierClaimToken
        let ownerOk = !owner.isEmpty && owner == room.ownerToken
        if !claimOk && !ownerOk {
            throw DisplayHttpError(403, "forbidden", "不能结束这次传输")
        }
        room.xfer = nil
        room.updatedAt = nowMs()
    }
}
