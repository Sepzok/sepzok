import CoreImage
import Foundation
import Network
import UIKit

/// Phone-hosted HTTP for 投到大屏 on the same Wi-Fi. Port 8765.
final class DisplayLanCore {
    static let port = 8765

    private static let defaultLandingHtml = "<!doctype html><title>Sepzok</title><p>投到大屏</p>"

    private let lock = NSLock()
    private var listener: NWListener?
    private var running = false
    private var lanIp: String?
    private var boundPort = 0
    private var landingHtml = DisplayLanCore.defaultLandingHtml
    private var guestHtml = DisplayLanCore.defaultLandingHtml
    private var claimHtml = DisplayLanCore.defaultLandingHtml
    private var room: DisplayRoom?

    func rpc(method: String, bodyJson: String?) -> String {
        do {
            let body = ShellRpc.parseBody(bodyJson)
            switch method {
            case "available":
                return ShellRpc.ok(["available": LanCore.detectLanIpv4() != nil])
            case "start":
                return ShellRpc.ok(try start(body))
            case "status":
                return ShellRpc.ok(status())
            case "http":
                return httpProxy(body)
            case "takeIncoming":
                return ShellRpc.ok(try takeIncomingFile())
            case "stop":
                stop()
                return ShellRpc.ok(["ok": true])
            default:
                return ShellRpc.err(400, "未知大屏方法：\(method)")
            }
        } catch let e as DisplayHttpError {
            return PocketJSON.stringify([
                "ok": false,
                "status": e.status,
                "body": ["error": e.message, "code": e.code],
            ])
        } catch {
            return ShellRpc.err(500, error.localizedDescription)
        }
    }

    func shutdown() { stop() }

    private func start(_ body: [String: Any]) throws -> [String: Any] {
        guard let ip = LanCore.detectLanIpv4() else {
            AppLogCore.shared.append("displayLan start failed no_wifi")
            throw DisplayHttpError(503, "no_wifi", "现在没有同一 Wi-Fi，这条路不可用")
        }
        lock.lock()
        defer { lock.unlock() }
        if running { stopLocked() }
        if let html = body["landingHtml"] as? String { landingHtml = html }
        if let html = body["guestHtml"] as? String { guestHtml = html }
        if let html = body["claimHtml"] as? String { claimHtml = html }
        room = nil

        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        do {
            let listener = try NWListener(using: params, on: NWEndpoint.Port(rawValue: UInt16(Self.port))!)
            listener.newConnectionHandler = { [weak self] conn in
                self?.handle(conn)
            }
            listener.start(queue: .global(qos: .userInitiated))
            self.listener = listener
            running = true
            lanIp = ip
            boundPort = Self.port
            AppLogCore.shared.append("displayLan start \(ip):\(Self.port)")
            return [
                "lanUrl": "http://\(ip):\(Self.port)/display",
                "loopbackUrl": "http://127.0.0.1:\(Self.port)",
                "port": Self.port,
            ]
        } catch {
            AppLogCore.shared.append("displayLan start failed port_busy")
            throw DisplayHttpError(503, "port_busy", "这台手机的投屏端口正被占用，请稍后再试")
        }
    }

    private func status() -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        if let current = room { DisplayRooms.expireStale(current) }
        return [
            "available": LanCore.detectLanIpv4() != nil,
            "listening": running,
            "lanUrl": lanIp.map { "http://\($0):\(boundPort)/display" } as Any,
            "loopbackUrl": boundPort > 0 ? "http://127.0.0.1:\(boundPort)" : NSNull(),
            "port": boundPort,
            "roomCode": room?.code as Any,
            "claimNonce": room?.claimNonce as Any,
            "phase": room.map { DisplayRooms.phase($0) } ?? "idle",
        ]
    }

    private func stop() {
        lock.lock()
        let wasRunning = running
        stopLocked()
        lock.unlock()
        if wasRunning {
            AppLogCore.shared.append("displayLan stop")
        }
    }

    private func stopLocked() {
        running = false
        listener?.cancel()
        listener = nil
        lanIp = nil
        boundPort = 0
        room = nil
    }

    private func httpProxy(_ body: [String: Any]) -> String {
        if !running {
            return ShellRpc.err(503, "同一 Wi-Fi 大屏尚未打开")
        }
        let method = (body["method"] as? String ?? "GET").uppercased()
        let path = body["path"] as? String ?? ""
        if path.isEmpty { return ShellRpc.err(400, "缺少 path") }
        var headers: [String: String] = [:]
        if let obj = body["headers"] as? [String: Any] {
            for (k, v) in obj {
                headers[k.lowercased()] = "\(v)"
            }
        }
        let req = HttpReq(method: method, path: path, headers: headers, body: body["body"] as? String ?? "")
        do {
            let raw = try String(data: dispatch(req), encoding: .utf8) ?? ""
            let split = raw.range(of: "\r\n\r\n")
            let head = split.map { String(raw[..<$0.lowerBound]) } ?? raw
            let payload = split.map { String(raw[$0.upperBound...]) } ?? ""
            let status = Int(head.split(separator: " ").dropFirst().first.map(String.init) ?? "") ?? 500
            let parsed: Any = payload.isEmpty ? [:] : (PocketJSON.parseAny(payload) ?? ["message": payload])
            return PocketJSON.stringify([
                "ok": (200...299).contains(status),
                "status": status,
                "body": parsed,
            ])
        } catch let e as DisplayHttpError {
            return PocketJSON.stringify([
                "ok": false,
                "status": e.status,
                "body": ["error": e.message, "code": e.code],
            ])
        } catch {
            return ShellRpc.err(500, error.localizedDescription)
        }
    }

    private func handle(_ conn: NWConnection) {
        conn.start(queue: .global(qos: .userInitiated))
        readRequest(conn) { [weak self] req in
            guard let self, let req else {
                conn.cancel()
                return
            }
            let data: Data
            do {
                data = try self.dispatch(req)
            } catch let e as DisplayHttpError {
                data = Self.jsonErr(e.status, e.code, e.message)
            } catch {
                data = Self.jsonErr(500, "error", error.localizedDescription)
            }
            conn.send(content: data, completion: .contentProcessed { _ in
                conn.cancel()
            })
        }
    }

    private struct HttpReq {
        let method: String
        let path: String
        let pathname: String
        let query: [String: String]
        let headers: [String: String]
        let body: String

        init(method: String, path: String, headers: [String: String], body: String) {
            self.method = method
            self.path = path
            self.headers = headers
            self.body = body
            if let q = path.firstIndex(of: "?") {
                pathname = String(path[..<q])
                var query: [String: String] = [:]
                let rest = path[path.index(after: q)...]
                for pair in rest.split(separator: "&") {
                    let parts = pair.split(separator: "=", maxSplits: 1).map(String.init)
                    if parts.count == 2 {
                        query[parts[0].removingPercentEncoding ?? parts[0]] =
                            parts[1].removingPercentEncoding ?? parts[1]
                    }
                }
                self.query = query
            } else {
                pathname = path
                query = [:]
            }
        }
    }

    private func readRequest(_ conn: NWConnection, done: @escaping (HttpReq?) -> Void) {
        var buffer = Data()
        func more() {
            conn.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { data, _, isComplete, error in
                if let data { buffer.append(data) }
                if let range = buffer.range(of: Data([13, 10, 13, 10])) {
                    let headerData = buffer.subdata(in: buffer.startIndex..<range.lowerBound)
                    let headerText = String(data: headerData, encoding: .isoLatin1) ?? ""
                    let lines = headerText.split(separator: "\r\n", omittingEmptySubsequences: false).map(String.init)
                    guard let first = lines.first else { done(nil); return }
                    let parts = first.split(separator: " ")
                    guard parts.count >= 2 else { done(nil); return }
                    var headers: [String: String] = [:]
                    for line in lines.dropFirst() {
                        guard let colon = line.firstIndex(of: ":") else { continue }
                        let key = line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()
                        let value = line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
                        headers[key] = value
                    }
                    let length = Int(headers["content-length"] ?? "0") ?? 0
                    var body = Data()
                    if range.upperBound < buffer.endIndex {
                        body.append(buffer.subdata(in: range.upperBound..<buffer.endIndex))
                    }
                    func finish() {
                        let req = HttpReq(
                            method: String(parts[0]).uppercased(),
                            path: String(parts[1]),
                            headers: headers,
                            body: String(data: body.prefix(length), encoding: .utf8) ?? ""
                        )
                        done(req)
                    }
                    if body.count >= length || isComplete || error != nil {
                        finish()
                    } else {
                        func rest() {
                            conn.receive(minimumIncompleteLength: 1, maximumLength: length - body.count) { chunk, _, doneMore, err in
                                if let chunk { body.append(chunk) }
                                if body.count >= length || doneMore || err != nil {
                                    finish()
                                } else {
                                    rest()
                                }
                            }
                        }
                        rest()
                    }
                    return
                }
                if isComplete || error != nil || buffer.count > 64 * 1024 {
                    done(nil)
                    return
                }
                more()
            }
        }
        more()
    }

    private func dispatch(_ req: HttpReq) throws -> Data {
        if req.method == "OPTIONS" {
            return Self.httpBytes(204, "text/plain; charset=utf-8", Data())
        }
        if req.method == "GET" && req.pathname == "/ready" {
            return Self.json(["ok": true, "listening": running])
        }
        if req.method == "GET" && (req.pathname == "/" || req.pathname == "/display" || req.pathname == "/v1/display") {
            return Self.html(landingHtml)
        }
        if req.method == "POST" && req.pathname == "/v1/display/rooms" {
            return try Self.json(createRoom())
        }
        if req.pathname.hasPrefix("/v1/display/r/") {
            return try roomRoute(req)
        }
        if req.pathname.hasPrefix("/v1/display/request/") {
            return try requestRoute(req)
        }
        if req.pathname.hasPrefix("/v1/display/claim/") {
            return try claimRoute(req)
        }
        return Self.jsonErr(404, "not_found", "没有这个大屏")
    }

    private func createRoom() throws -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        if let existing = room {
            DisplayRooms.expireStale(existing)
            throw DisplayHttpError(409, "exists", "大屏已经打开")
        }
        let created = DisplayRooms.createBlank()
        room = created
        return roomOpened(created)
    }

    private func roomOpened(_ current: DisplayRoom) -> [String: Any] {
        let ip = lanIp ?? "127.0.0.1"
        return [
            "ok": true,
            "roomId": current.roomId,
            "code": current.code,
            "claimNonce": current.claimNonce,
            "ownerToken": current.ownerToken,
            "claimUrl": "http://\(ip):\(boundPort)/v1/display/claim/\(current.claimNonce)",
            "roomUrl": "http://\(ip):\(boundPort)/v1/display/r/\(current.code)",
        ]
    }

    private func loadRoom(_ codeRaw: String) throws -> DisplayRoom {
        let code = codeRaw.lowercased()
        if !DisplayRooms.isCode(code) {
            throw DisplayHttpError(404, "not_found", "没有这个大屏")
        }
        lock.lock()
        defer { lock.unlock() }
        guard let current = room else { throw DisplayHttpError(404, "not_found", "没有这个大屏") }
        DisplayRooms.expireStale(current)
        if current.code != code && current.claimNonce != code {
            throw DisplayHttpError(404, "not_found", "没有这个大屏")
        }
        return current
    }

    private func ownerOf(_ req: HttpReq) -> String {
        req.headers["x-pocket-display-owner"] ?? req.query["owner"] ?? ""
    }

    private func claimOf(_ req: HttpReq) -> String {
        req.headers["x-pocket-display-claim"] ?? req.query["claim"] ?? ""
    }

    private func jsonBody(_ text: String) -> [String: Any] {
        PocketJSON.parseObject(text)
    }

    private func fillGuest(_ room: DisplayRoom) -> String {
        guestHtml
            .replacingOccurrences(of: "__CODE__", with: room.code)
            .replacingOccurrences(of: "__CLAIM__", with: room.claimNonce)
    }

    private func roomRoute(_ req: HttpReq) throws -> Data {
        let rest = String(req.pathname.dropFirst("/v1/display/r/".count))
        let slash = rest.firstIndex(of: "/")
        let code = slash.map { String(rest[..<$0]) } ?? rest
        let tail = slash.map { String(rest[$0...]) } ?? ""
        let room = try loadRoom(code)
        if req.method == "GET" && tail.isEmpty {
            return Self.html(fillGuest(room))
        }
        if req.method == "GET" && tail == "/state" {
            let owner = ownerOf(req)
            return Self.json(DisplayRooms.publicState(room, includeOwner: owner == room.ownerToken))
        }
        if req.method == "GET" && tail == "/qr.svg" {
            if DisplayRooms.phase(room) == "occupied" {
                throw DisplayHttpError(404, "occupied", "投屏进行中")
            }
            if let png = Self.qrPng(room.claimNonce) {
                return Self.httpBytes(200, "image/png", png)
            }
            return Self.httpBytes(200, "image/svg+xml; charset=utf-8", Self.qrPlaceholder(room.claimNonce))
        }
        if req.method == "POST" && tail == "/request" {
            let created = try locked { try DisplayRooms.applyCreateRequest(room) }
            return Self.json(["ok": true, "requestId": created.requestId, "matchCode": created.matchCode])
        }
        if req.method == "POST" && tail == "/approve" {
            let body = jsonBody(req.body)
            try locked { _ = try DisplayRooms.applyApprove(room, ownerToken: ownerOf(req), requestId: body["requestId"] as? String ?? "") }
            return Self.json(["ok": true, "status": "occupied"])
        }
        if req.method == "POST" && tail == "/deny" {
            let body = jsonBody(req.body)
            try locked { try DisplayRooms.applyDeny(room, ownerToken: ownerOf(req), requestId: body["requestId"] as? String ?? "") }
            return Self.json(["ok": true])
        }
        if req.method == "PUT" && tail == "/package" {
            let body = jsonBody(req.body)
            let text = body["packageText"] as? String ?? req.body
            try locked { try DisplayRooms.applyPutPackage(room, claimToken: claimOf(req), packageText: text, appName: body["appName"] as? String ?? "") }
            return Self.json(["ok": true, "appName": room.appName])
        }
        if req.method == "POST" && tail == "/package/begin" {
            let body = jsonBody(req.body)
            let uploadId = try locked { try DisplayRooms.applyBeginPackage(room, claimToken: claimOf(req), bytes: (body["bytes"] as? NSNumber)?.intValue ?? 0) }
            return Self.json(["ok": true, "uploadId": uploadId, "chunkSize": DisplayRooms.packageChunkChars])
        }
        if req.method == "POST" && tail == "/package/chunk" {
            let body = jsonBody(req.body)
            try locked {
                try DisplayRooms.applyPutChunk(
                    room,
                    claimToken: claimOf(req),
                    uploadId: body["uploadId"] as? String ?? "",
                    index: (body["index"] as? NSNumber)?.intValue ?? 0,
                    total: (body["total"] as? NSNumber)?.intValue ?? 0,
                    data: body["data"] as? String ?? ""
                )
            }
            return Self.json(["ok": true])
        }
        if req.method == "POST" && tail == "/package/commit" {
            let body = jsonBody(req.body)
            try locked {
                try DisplayRooms.applyCommitPackage(
                    room,
                    claimToken: claimOf(req),
                    uploadId: body["uploadId"] as? String ?? "",
                    appName: body["appName"] as? String ?? ""
                )
            }
            return Self.json(["ok": true, "appName": room.appName])
        }
        if req.method == "GET" && tail == "/package" {
            let ticket = req.query["ticket"] ?? ""
            let owner = ownerOf(req)
            let ok = (!ticket.isEmpty && ticket == room.packageTicket) || owner == room.ownerToken
            if !ok { throw DisplayHttpError(403, "forbidden", "不能拉取这个应用") }
            guard let pack = room.packageText else { throw DisplayHttpError(404, "not_found", "还没有应用包") }
            return Self.json(["ok": true, "packageText": pack, "appName": room.appName])
        }
        if req.method == "POST" && tail == "/heartbeat" {
            try locked { try DisplayRooms.applyHeartbeat(room, claimToken: claimOf(req)) }
            return Self.json(["ok": true])
        }
        if req.method == "POST" && tail == "/release" {
            try locked { try DisplayRooms.applyRelease(room, claimToken: claimOf(req)) }
            return Self.json(["ok": true, "code": room.code, "claimNonce": room.claimNonce])
        }
        if req.method == "POST" && tail == "/xfer/begin" {
            let body = jsonBody(req.body)
            let files = body["files"] as? [[String: Any]] ?? []
            let uploadId = try locked {
                try DisplayRooms.applyBeginXfer(
                    room,
                    claim: claimOf(req),
                    owner: ownerOf(req),
                    kind: body["kind"] as? String ?? "",
                    direction: body["direction"] as? String ?? "",
                    name: body["name"] as? String ?? "",
                    appId: body["appId"] as? String ?? "",
                    files: files
                )
            }
            return Self.json(["ok": true, "uploadId": uploadId])
        }
        if req.method == "POST" && tail == "/xfer/chunk" {
            let body = jsonBody(req.body)
            try locked {
                try DisplayRooms.applyPutXferChunk(
                    room,
                    claim: claimOf(req),
                    owner: ownerOf(req),
                    uploadId: body["uploadId"] as? String ?? "",
                    pathRaw: body["path"] as? String ?? "",
                    index: (body["index"] as? NSNumber)?.intValue ?? 0,
                    total: (body["total"] as? NSNumber)?.intValue ?? 0,
                    data: body["data"] as? String ?? ""
                )
            }
            return Self.json(["ok": true])
        }
        if req.method == "POST" && tail == "/xfer/commit" {
            let body = jsonBody(req.body)
            try locked { try DisplayRooms.applyCommitXfer(room, claim: claimOf(req), owner: ownerOf(req), uploadId: body["uploadId"] as? String ?? "") }
            return Self.json(["ok": true])
        }
        if req.method == "GET" && tail == "/xfer/file" {
            let uploadId = req.query["uploadId"] ?? ""
            let path = req.query["path"] ?? ""
            let ticket = req.query["ticket"] ?? ""
            let xfer = room.xfer
            let ok = (!ticket.isEmpty && xfer != nil && ticket == xfer?.ticket)
                || ownerOf(req) == room.ownerToken
                || claimOf(req) == (room.occupierClaimToken ?? "")
            if !ok { throw DisplayHttpError(403, "forbidden", "不能拉取这份文件") }
            let data = try DisplayRooms.readXferFile(room, uploadId: uploadId, pathRaw: path)
            return Self.json(["ok": true, "data": data])
        }
        if req.method == "POST" && tail == "/xfer/ack" {
            let body = jsonBody(req.body)
            try locked { try DisplayRooms.applyAckXfer(room, claim: claimOf(req), owner: ownerOf(req), uploadId: body["uploadId"] as? String ?? "") }
            return Self.json(["ok": true])
        }
        return Self.jsonErr(404, "not_found", "没有这个大屏")
    }

    private func requestRoute(_ req: HttpReq) throws -> Data {
        if req.method != "GET" { return Self.jsonErr(405, "bad_request", "方法不对") }
        let id = String(req.pathname.dropFirst("/v1/display/request/".count))
        let found: DisplayRequestRow? = lockedOptional {
            guard let current = room else { return nil }
            DisplayRooms.expireStale(current)
            return current.requests.first(where: { $0.requestId == id })
        }
        guard let found else { throw DisplayHttpError(404, "not_found", "没有这条申请") }
        return Self.json(DisplayRooms.publicRequest(found))
    }

    private func claimRoute(_ req: HttpReq) throws -> Data {
        let code = String(req.pathname.dropFirst("/v1/display/claim/".count))
        let current = try loadRoom(code)
        let occupied = DisplayRooms.phase(current) == "occupied"
        let html = claimHtml
            .replacingOccurrences(of: "__CODE__", with: current.code)
            .replacingOccurrences(of: "用随造打开", with: occupied ? "已经有人在用" : "用随造打开")
        return Self.html(html)
    }

    private func takeIncomingFile() throws -> [String: Any] {
        lock.lock()
        guard let current = room else {
            lock.unlock()
            return ["kind": NSNull()]
        }
        DisplayRooms.expireStale(current)
        guard let xfer = current.xfer,
              xfer.kind == "file",
              xfer.direction == "to-phone",
              xfer.status == "ready",
              let path = xfer.files.keys.first,
              let slot = xfer.files[path]
        else {
            lock.unlock()
            return ["kind": NSNull()]
        }
        let raw: String
        do {
            raw = try DisplayRooms.readXferFile(current, uploadId: xfer.uploadId, pathRaw: path)
        } catch {
            lock.unlock()
            throw error
        }
        let fileName = path.split(separator: "/").last.map(String.init) ?? (xfer.name.isEmpty ? "file" : xfer.name)
        let uploadId = xfer.uploadId
        let claim = current.occupierClaimToken ?? ""
        let encoding = slot.encoding
        lock.unlock()

        let bytes: Data
        if encoding == "base64" {
            bytes = Data(base64Encoded: raw) ?? Data(raw.utf8)
        } else {
            bytes = Data(raw.utf8)
        }
        let saved = try writePublicFile(fileName, bytes)
        lock.lock()
        if let current = room {
            try? DisplayRooms.applyAckXfer(current, claim: claim, owner: "", uploadId: uploadId)
        }
        lock.unlock()
        return ["kind": "file", "fileName": saved.0, "where": saved.1]
    }

    private func writePublicFile(_ fileName: String, _ bytes: Data) throws -> (String, String) {
        let safe = fileName.replacingOccurrences(of: #"[\\/:*?"<>|]"#, with: "_", options: .regularExpression)
        let name = safe.isEmpty ? "file" : safe
        let lower = name.lowercased()
        let pictures = lower.hasSuffix(".jpg") || lower.hasSuffix(".jpeg") || lower.hasSuffix(".png")
            || lower.hasSuffix(".gif") || lower.hasSuffix(".webp") || lower.hasSuffix(".heic")
        let dir = FileManager.default.urls(for: pictures ? .documentDirectory : .documentDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let folder = dir.appendingPathComponent(pictures ? "随造Pictures" : "随造Downloads", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent(name)
        try bytes.write(to: url, options: .atomic)
        if pictures {
            UIImageWriteToSavedPhotosAlbum(UIImage(data: bytes) ?? UIImage(), nil, nil, nil)
        }
        return (name, pictures ? "pictures" : "downloads")
    }

    private func locked<T>(_ body: () throws -> T) throws -> T {
        lock.lock()
        defer { lock.unlock() }
        return try body()
    }

    private func lockedOptional<T>(_ body: () -> T?) -> T? {
        lock.lock()
        defer { lock.unlock() }
        return body()
    }

    private static func qrPng(_ nonce: String) -> Data? {
        guard let filter = CIFilter(name: "CIQRCodeGenerator") else { return nil }
        filter.setValue(Data(nonce.utf8), forKey: "inputMessage")
        filter.setValue("M", forKey: "inputCorrectionLevel")
        guard let output = filter.outputImage else { return nil }
        let scaled = output.transformed(by: CGAffineTransform(scaleX: 8, y: 8))
        let context = CIContext()
        return context.pngRepresentation(
            of: scaled,
            format: .RGBA8,
            colorSpace: CGColorSpaceCreateDeviceRGB()
        )
    }

    private static func qrPlaceholder(_ nonce: String) -> Data {
        let svg = """
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/><text x="10" y="64" font-size="12">\(nonce)</text></svg>
        """
        return Data(svg.utf8)
    }

    private static func html(_ text: String) -> Data {
        httpBytes(200, "text/html; charset=utf-8", Data(text.utf8))
    }

    private static func json(_ obj: [String: Any]) -> Data {
        httpBytes(200, "application/json; charset=utf-8", Data(PocketJSON.stringify(obj).utf8))
    }

    private static func jsonErr(_ status: Int, _ code: String, _ message: String) -> Data {
        let body = PocketJSON.stringify(["ok": false, "error": message, "code": code])
        return httpBytes(status, "application/json; charset=utf-8", Data(body.utf8))
    }

    private static func httpBytes(_ status: Int, _ mime: String, _ body: Data) -> Data {
        let reason = status == 204 ? "No Content" : (status == 200 ? "OK" : "Error")
        var head = "HTTP/1.1 \(status) \(reason)\r\n"
        head += "Content-Type: \(mime)\r\n"
        head += "Content-Length: \(body.count)\r\n"
        head += "Access-Control-Allow-Origin: *\r\n"
        head += "Access-Control-Allow-Headers: *\r\n"
        head += "Access-Control-Allow-Methods: GET,POST,PUT,OPTIONS\r\n"
        head += "Connection: close\r\n\r\n"
        var out = Data(head.utf8)
        out.append(body)
        return out
    }
}
