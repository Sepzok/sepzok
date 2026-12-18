import Foundation
import Network
import Darwin

/// Host-relayed LAN room: one device listens (WebSocket), peers join with joinPayload.
final class LanCore {
    private let onEvent: ([String: Any]) -> Void
    private let lock = NSLock()
    private let queue = DispatchQueue(label: "app.pocket.lan", qos: .userInitiated, attributes: .concurrent)

    private var session: Session?

    private static let defaultMaxPeers = 8
    private static let hardMaxPeers = 16
    private static let maxMessageBytes = 64 * 1024

    init(onEvent: @escaping ([String: Any]) -> Void) {
        self.onEvent = onEvent
    }

    func rpc(method: String, bodyJson: String?) -> String {
        do {
            let body = ShellRpc.parseBody(bodyJson)
            switch method {
            case "available":
                return ShellRpc.ok(["available": true])
            case "createRoom":
                return ShellRpc.ok(try createRoom(body))
            case "joinRoom":
                return ShellRpc.ok(try joinRoom(body))
            case "getRoom":
                if let room = getRoom(body) {
                    return ShellRpc.ok(["room": room])
                }
                return ShellRpc.ok(["room": NSNull()])
            case "send":
                try send(body)
                return ShellRpc.ok(["ok": true])
            case "leave":
                leave(body["appId"] as? String ?? "")
                return ShellRpc.ok(["ok": true])
            case "closeRoom":
                try closeRoom(body["appId"] as? String ?? "")
                return ShellRpc.ok(["ok": true])
            default:
                return ShellRpc.err(400, "未知局域网方法：\(method)")
            }
        } catch let e as LanError {
            return ShellRpc.err(e.status, e.message)
        } catch {
            return ShellRpc.err(500, error.localizedDescription)
        }
    }

    func shutdown() {
        lock.lock()
        session?.closeAll("host_shutdown")
        session = nil
        lock.unlock()
    }

    // MARK: - Rooms

    private func createRoom(_ body: [String: Any]) throws -> [String: Any] {
        let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if appId.isEmpty { throw LanError(400, "缺少 appId") }
        var maxPeers = (body["maxPeers"] as? Int) ?? Self.defaultMaxPeers
        if let n = body["maxPeers"] as? NSNumber { maxPeers = n.intValue }
        if maxPeers < 2 || maxPeers > Self.hardMaxPeers {
            throw LanError(400, "maxPeers 须为 2–\(Self.hardMaxPeers)")
        }
        guard let lanIp = Self.detectLanIpv4() else {
            throw LanError(503, "无法获取局域网 IPv4，请确认已连接 Wi‑Fi")
        }

        lock.lock()
        defer { lock.unlock() }
        if session != nil { throw LanError(409, "已在房间中，请先 leave") }

        let roomId = Self.randomId(8)
        let roomCode = String(roomId.prefix(6)).uppercased()
        let token = Self.randomId(16)
        let hostPeerId = "h-" + Self.randomId(6)

        let listener: NWListener
        do {
            listener = try NWListener(using: .tcp, on: .any)
        } catch {
            throw LanError(500, "无法启动房间监听：\(error.localizedDescription)")
        }
        let portReady = DispatchSemaphore(value: 0)
        var boundPort: UInt16 = 0
        listener.stateUpdateHandler = { state in
            if case .ready = state {
                boundPort = listener.port?.rawValue ?? 0
                portReady.signal()
            } else if case .failed = state {
                portReady.signal()
            }
        }
        listener.start(queue: queue)
        _ = portReady.wait(timeout: .now() + 3)
        guard boundPort > 0 else {
            listener.cancel()
            throw LanError(500, "无法绑定局域网端口")
        }

        let joinPayload: [String: Any] = [
            "v": 1,
            "host": lanIp,
            "port": Int(boundPort),
            "roomId": roomId,
            "appId": appId,
            "token": token,
        ]
        let joinText = Self.encodeJoinText(joinPayload)
        let sess = Session(
            role: .host,
            appId: appId,
            roomId: roomId,
            roomCode: roomCode,
            token: token,
            selfPeerId: hostPeerId,
            maxPeers: maxPeers,
            joinPayload: joinPayload,
            joinText: joinText,
            listener: listener
        )
        sess.peers[hostPeerId] = Peer(peerId: hostPeerId, role: .host, wsConn: nil)
        session = sess

        listener.newConnectionHandler = { [weak self, weak sess] connection in
            guard let self, let sess else {
                connection.cancel()
                return
            }
            self.queue.async {
                self.handleHostClient(sess: sess, connection: connection)
            }
        }
        return roomResult(sess)
    }

    private func joinRoom(_ body: [String: Any]) throws -> [String: Any] {
        let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if appId.isEmpty { throw LanError(400, "缺少 appId") }
        guard let payload = body["joinPayload"] as? [String: Any] else {
            throw LanError(400, "缺少 joinPayload")
        }
        let version = (payload["v"] as? Int) ?? (payload["v"] as? NSNumber)?.intValue ?? 0
        if version != 1 { throw LanError(400, "不支持的 joinPayload 版本") }
        let host = (payload["host"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let port = (payload["port"] as? Int) ?? (payload["port"] as? NSNumber)?.intValue ?? 0
        let roomId = (payload["roomId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let payloadAppId = (payload["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let token = (payload["token"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if host.isEmpty || port <= 0 || roomId.isEmpty || token.isEmpty {
            throw LanError(400, "joinPayload 字段不完整")
        }
        if payloadAppId != appId {
            throw LanError(403, "只能加入同一轻应用创建的房间（appId 不匹配）")
        }

        lock.lock()
        if session != nil {
            lock.unlock()
            throw LanError(409, "已在房间中，请先 leave")
        }
        lock.unlock()

        guard let url = URL(string: "ws://\(host):\(port)/") else {
            throw LanError(400, "无效的房间地址")
        }

        let latch = DispatchSemaphore(value: 0)
        let joinState = GuestJoinState()

        let sessionConfig = URLSessionConfiguration.ephemeral
        sessionConfig.timeoutIntervalForRequest = 12
        let urlSession = URLSession(configuration: sessionConfig)
        // Must match LanSocketOrigin.IOS_HOST. Android hosts reject a missing Origin.
        var request = URLRequest(url: url)
        request.setValue("https://appassets.sepzok.runtime", forHTTPHeaderField: "Origin")
        let ws = urlSession.webSocketTask(with: request)

        func receiveLoop() {
            ws.receive { [weak self] result in
                guard let self else { return }
                switch result {
                case .failure(let err):
                    if joinState.welcomeBox == nil && joinState.errorBox == nil {
                        joinState.errorBox = err.localizedDescription
                        latch.signal()
                    } else {
                        self.handleGuestClosed(ws: ws, reason: err.localizedDescription)
                    }
                case .success(let message):
                    let text: String?
                    switch message {
                    case .string(let s): text = s
                    case .data(let d): text = String(data: d, encoding: .utf8)
                    @unknown default: text = nil
                    }
                    if let text {
                        self.handleGuestMessage(ws: ws, text: text, latch: latch, joinState: joinState)
                    }
                    if self.session?.clientTask === ws || joinState.welcomeBox != nil {
                        receiveLoop()
                    }
                }
            }
        }

        ws.resume()
        let hello: [String: Any] = [
            "type": "hello",
            "appId": appId,
            "roomId": roomId,
            "token": token,
        ]
        ws.send(.string(PocketJSON.stringify(hello))) { err in
            if let err, joinState.welcomeBox == nil {
                joinState.errorBox = err.localizedDescription
                latch.signal()
            }
        }
        receiveLoop()

        if latch.wait(timeout: .now() + 12) == .timedOut {
            ws.cancel(with: .goingAway, reason: nil)
            throw LanError(504, "加入房间超时")
        }
        if let errMsg = joinState.errorBox {
            ws.cancel(with: .goingAway, reason: nil)
            throw LanError(502, errMsg)
        }
        guard let welcome = joinState.welcomeBox else {
            ws.cancel(with: .goingAway, reason: nil)
            throw LanError(502, "未收到 welcome")
        }
        let selfPeerId = joinState.selfPeerBox ?? (welcome["peerId"] as? String ?? "")
        let roomCode = String(roomId.prefix(6)).uppercased()

        lock.lock()
        defer { lock.unlock() }
        let sess = Session(
            role: .guest,
            appId: appId,
            roomId: roomId,
            roomCode: roomCode,
            token: token,
            selfPeerId: selfPeerId,
            maxPeers: Self.hardMaxPeers,
            joinPayload: payload,
            joinText: Self.encodeJoinText(payload),
            clientTask: ws
        )
        if let anyPeers = welcome["peers"] as? [Any] {
            for item in anyPeers {
                guard let p = item as? [String: Any] else { continue }
                let id = p["peerId"] as? String ?? ""
                let role = (p["role"] as? String) == "host" ? Role.host : Role.guest
                if !id.isEmpty {
                    sess.peers[id] = Peer(peerId: id, role: role, wsConn: nil)
                }
            }
        }
        session = sess
        return roomResult(sess)
    }

    private func handleGuestMessage(
        ws: URLSessionWebSocketTask,
        text: String,
        latch: DispatchSemaphore,
        joinState: GuestJoinState
    ) {
        let msg = PocketJSON.parseObject(text)
        switch msg["type"] as? String {
        case "welcome":
            joinState.welcomeBox = msg
            joinState.selfPeerBox = msg["peerId"] as? String
            latch.signal()
        case "error":
            joinState.errorBox = msg["message"] as? String ?? "房间拒绝连接"
            latch.signal()
        case "peerJoined":
            if let peer = msg["peer"] as? [String: Any], let id = peer["peerId"] as? String, !id.isEmpty {
                lock.lock()
                session?.peers[id] = Peer(peerId: id, role: .guest, wsConn: nil)
                lock.unlock()
                emit(["event": "peerJoined", "payload": peer])
            }
        case "peerLeft":
            let id = msg["peerId"] as? String ?? ""
            lock.lock()
            session?.peers.removeValue(forKey: id)
            lock.unlock()
            emit(["event": "peerLeft", "payload": ["peerId": id]])
        case "message":
            emit([
                "event": "message",
                "payload": [
                    "from": msg["from"] as Any,
                    "to": msg["to"] as Any,
                    "data": msg["data"] as Any,
                ],
            ])
        case "roomClosed":
            lock.lock()
            let appId: Any
            if session?.clientTask === ws {
                appId = session?.appId ?? NSNull()
                session = nil
            } else {
                appId = session?.appId ?? NSNull()
            }
            lock.unlock()
            emit([
                "event": "roomClosed",
                "appId": appId,
                "payload": ["reason": msg["reason"] as? String ?? "closed"],
            ])
        default:
            break
        }
    }

    private func handleGuestClosed(ws: URLSessionWebSocketTask, reason: String) {
        lock.lock()
        let appId: String?
        if session?.clientTask === ws {
            appId = session?.appId
            session = nil
        } else {
            appId = nil
        }
        lock.unlock()
        if let appId {
            emit([
                "event": "roomClosed",
                "appId": appId,
                "payload": ["reason": reason],
            ])
        }
    }

    private func getRoom(_ body: [String: Any]) -> [String: Any]? {
        let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        lock.lock()
        defer { lock.unlock() }
        guard let sess = session else { return nil }
        if !appId.isEmpty && sess.appId != appId { return nil }
        return roomInfo(sess)
    }

    private func send(_ body: [String: Any]) throws {
        let appId = (body["appId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let to = (body["to"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let dataJson = body["dataJson"] as? String ?? ""
        if to.isEmpty { throw LanError(400, "缺少 to") }
        if dataJson.utf8.count > Self.maxMessageBytes {
            throw LanError(413, "单条消息超过 \(Self.maxMessageBytes) 字节上限")
        }
        guard let data = PocketJSON.parseAny(dataJson) else {
            throw LanError(400, "dataJson 不是合法 JSON")
        }

        lock.lock()
        defer { lock.unlock() }
        guard let sess = session else { throw LanError(404, "不在房间中") }
        if sess.appId != appId { throw LanError(403, "appId 不匹配") }
        let wire: [String: Any] = [
            "type": "message",
            "from": sess.selfPeerId,
            "to": to,
            "data": data,
        ]
        switch sess.role {
        case .host:
            relayFromHost(sess: sess, from: sess.selfPeerId, to: to, data: data, wire: wire)
        case .guest:
            guard let task = sess.clientTask else { throw LanError(503, "未连接房间") }
            let sem = DispatchSemaphore(value: 0)
            var sendErr: String?
            task.send(.string(PocketJSON.stringify(wire))) { err in
                sendErr = err?.localizedDescription
                sem.signal()
            }
            _ = sem.wait(timeout: .now() + 8)
            if sendErr != nil { throw LanError(502, "发送失败") }
        }
    }

    private func leave(_ appId: String) {
        lock.lock()
        defer { lock.unlock() }
        guard let sess = session else { return }
        if !appId.isEmpty && sess.appId != appId { return }
        switch sess.role {
        case .host:
            closeRoomLocked(sess, reason: "host_left")
        case .guest:
            sess.clientTask?.cancel(with: .normalClosure, reason: Data("leave".utf8))
            session = nil
        }
    }

    private func closeRoom(_ appId: String) throws {
        lock.lock()
        defer { lock.unlock() }
        guard let sess = session else { return }
        if !appId.isEmpty && sess.appId != appId {
            throw LanError(403, "appId 不匹配")
        }
        if sess.role != .host {
            throw LanError(403, "仅房主可 closeRoom")
        }
        closeRoomLocked(sess, reason: "host_closed")
    }

    private func closeRoomLocked(_ sess: Session, reason: String) {
        let closed: [String: Any] = ["type": "roomClosed", "reason": reason]
        let text = PocketJSON.stringify(closed)
        for peer in sess.peers.values {
            try? peer.wsConn?.sendText(text)
            peer.wsConn?.close()
        }
        sess.listener?.cancel()
        sess.clientTask?.cancel(with: .normalClosure, reason: Data(reason.utf8))
        let appId = sess.appId
        session = nil
        emit([
            "event": "roomClosed",
            "appId": appId,
            "payload": ["reason": reason],
        ])
    }

    private func handleHostClient(sess: Session, connection: NWConnection) {
        guard let conn = PocketWsTextConnection.handshake(connection: connection, queue: queue) else {
            connection.cancel()
            return
        }
        var closedPeerId: String?
        do {
            guard let first = conn.readTextFrame(timeoutMs: 15_000, maxPayload: Self.maxMessageBytes) else {
                throw NSError(domain: "Lan", code: 1, userInfo: [NSLocalizedDescriptionKey: "no hello"])
            }
            let hello = PocketJSON.parseObject(first)
            if (hello["type"] as? String) != "hello" {
                throw NSError(domain: "Lan", code: 2, userInfo: [NSLocalizedDescriptionKey: "expected hello"])
            }
            if (hello["appId"] as? String) != sess.appId {
                try conn.sendText(PocketJSON.stringify(["type": "error", "message": "appId 不匹配"]))
                conn.close()
                return
            }
            if (hello["roomId"] as? String) != sess.roomId || (hello["token"] as? String) != sess.token {
                try conn.sendText(PocketJSON.stringify(["type": "error", "message": "房间令牌无效"]))
                conn.close()
                return
            }

            let peerId: String
            lock.lock()
            if session !== sess {
                lock.unlock()
                try conn.sendText(PocketJSON.stringify(["type": "error", "message": "房间已关闭"]))
                conn.close()
                return
            }
            if sess.peers.count >= sess.maxPeers {
                lock.unlock()
                try conn.sendText(PocketJSON.stringify(["type": "error", "message": "房间已满"]))
                conn.close()
                return
            }
            peerId = "g-" + Self.randomId(6)
            sess.peers[peerId] = Peer(peerId: peerId, role: .guest, wsConn: conn)
            var peersJson: [[String: Any]] = []
            for p in sess.peers.values {
                peersJson.append(["peerId": p.peerId, "role": p.role.wire])
            }
            lock.unlock()

            try conn.sendText(PocketJSON.stringify([
                "type": "welcome",
                "peerId": peerId,
                "peers": peersJson,
            ]))

            let joinedPeer: [String: Any] = ["peerId": peerId, "role": Role.guest.wire]
            broadcast(sess: sess, msg: ["type": "peerJoined", "peer": joinedPeer], exclude: peerId)
            emit(["event": "peerJoined", "payload": joinedPeer])

            while true {
                guard let text = conn.readTextFrame(timeoutMs: 0, maxPayload: Self.maxMessageBytes) else { break }
                let msg = PocketJSON.parseObject(text)
                if (msg["type"] as? String) != "message" { continue }
                let dataJson = msg["data"]
                let encoded = dataJson.map { PocketJSON.stringify($0) } ?? "null"
                if encoded.utf8.count > Self.maxMessageBytes { continue }
                let to = msg["to"] as? String ?? "*"
                let wire: [String: Any] = [
                    "type": "message",
                    "from": peerId,
                    "to": to,
                    "data": dataJson as Any,
                ]
                lock.lock()
                let alive = session === sess
                if alive {
                    relayFromHost(sess: sess, from: peerId, to: to, data: dataJson, wire: wire)
                }
                lock.unlock()
                if !alive { break }
            }
            closedPeerId = peerId
        } catch {
            // connection ended
        }

        lock.lock()
        if closedPeerId == nil {
            closedPeerId = sess.peers.first(where: { $0.value.wsConn === conn })?.key
        }
        if let id = closedPeerId {
            sess.peers.removeValue(forKey: id)
        }
        let stillOpen = session === sess
        lock.unlock()
        conn.close()
        if let id = closedPeerId, stillOpen {
            broadcast(sess: sess, msg: ["type": "peerLeft", "peerId": id], exclude: id)
            emit(["event": "peerLeft", "payload": ["peerId": id]])
        }
    }

    private func relayFromHost(sess: Session, from: String, to: String, data: Any?, wire: [String: Any]) {
        let deliverLocal = (to == sess.selfPeerId) || (to == "*" && from != sess.selfPeerId)
        if deliverLocal {
            emit([
                "event": "message",
                "payload": [
                    "from": from,
                    "to": to,
                    "data": data as Any,
                ],
            ])
        }
        for peer in sess.peers.values {
            if peer.role == .host { continue }
            if to != "*" && peer.peerId != to { continue }
            if peer.peerId == from { continue }
            try? peer.wsConn?.sendText(PocketJSON.stringify(wire))
        }
    }

    private func broadcast(sess: Session, msg: [String: Any], exclude: String?) {
        let text = PocketJSON.stringify(msg)
        for peer in sess.peers.values {
            if peer.peerId == exclude { continue }
            try? peer.wsConn?.sendText(text)
        }
    }

    private func roomResult(_ sess: Session) -> [String: Any] {
        [
            "roomId": sess.roomId,
            "roomCode": sess.roomCode,
            "joinPayload": sess.joinPayload,
            "joinText": sess.joinText,
            "peerId": sess.selfPeerId,
            "peers": peersArray(sess),
        ]
    }

    private func roomInfo(_ sess: Session) -> [String: Any] {
        [
            "roomId": sess.roomId,
            "roomCode": sess.roomCode,
            "role": sess.role.wire,
            "peerId": sess.selfPeerId,
            "peers": peersArray(sess),
        ]
    }

    private func peersArray(_ sess: Session) -> [[String: Any]] {
        sess.peers.values.map { ["peerId": $0.peerId, "role": $0.role.wire] }
    }

    private func emit(_ event: [String: Any]) {
        var event = event
        lock.lock()
        let appId = session?.appId
        lock.unlock()
        if let appId, event["appId"] == nil {
            event["appId"] = appId
        }
        onEvent(event)
    }

    // MARK: - Types

    private enum Role {
        case host, guest
        var wire: String { self == .host ? "host" : "guest" }
    }

    private final class Peer {
        let peerId: String
        let role: Role
        let wsConn: PocketWsTextConnection?
        init(peerId: String, role: Role, wsConn: PocketWsTextConnection?) {
            self.peerId = peerId
            self.role = role
            self.wsConn = wsConn
        }
    }

    private final class Session {
        let role: Role
        let appId: String
        let roomId: String
        let roomCode: String
        let token: String
        let selfPeerId: String
        let maxPeers: Int
        let joinPayload: [String: Any]
        let joinText: String
        let listener: NWListener?
        var clientTask: URLSessionWebSocketTask?
        var peers: [String: Peer] = [:]
        private var closed = false

        init(
            role: Role,
            appId: String,
            roomId: String,
            roomCode: String,
            token: String,
            selfPeerId: String,
            maxPeers: Int,
            joinPayload: [String: Any],
            joinText: String,
            listener: NWListener? = nil,
            clientTask: URLSessionWebSocketTask? = nil
        ) {
            self.role = role
            self.appId = appId
            self.roomId = roomId
            self.roomCode = roomCode
            self.token = token
            self.selfPeerId = selfPeerId
            self.maxPeers = maxPeers
            self.joinPayload = joinPayload
            self.joinText = joinText
            self.listener = listener
            self.clientTask = clientTask
        }

        func closeAll(_ reason: String) {
            if closed { return }
            closed = true
            listener?.cancel()
            clientTask?.cancel(with: .goingAway, reason: nil)
            for p in peers.values {
                p.wsConn?.close()
            }
            peers.removeAll()
        }
    }

    private final class GuestJoinState {
        var errorBox: String?
        var welcomeBox: [String: Any]?
        var selfPeerBox: String?
    }

    private struct LanError: Error {
        let status: Int
        let message: String
        init(_ status: Int, _ message: String) {
            self.status = status
            self.message = message
        }
    }

    // MARK: - Helpers

    static func detectLanIpv4() -> String? {
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddr) == 0, let first = ifaddr else { return nil }
        defer { freeifaddrs(ifaddr) }
        var ptr = first
        while true {
            let flags = Int32(ptr.pointee.ifa_flags)
            let isUp = (flags & IFF_UP) != 0
            let isLoopback = (flags & IFF_LOOPBACK) != 0
            if isUp && !isLoopback, let addr = ptr.pointee.ifa_addr, addr.pointee.sa_family == UInt8(AF_INET) {
                var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                let addrLen = socklen_t(MemoryLayout<sockaddr_in>.size)
                if getnameinfo(addr, addrLen, &hostname, socklen_t(hostname.count), nil, 0, NI_NUMERICHOST) == 0 {
                    let host = String(cString: hostname)
                    if !host.hasPrefix("169.254.") && host != "127.0.0.1" {
                        return host
                    }
                }
            }
            guard let next = ptr.pointee.ifa_next else { break }
            ptr = next
        }
        return nil
    }

    static func encodeJoinText(_ payload: [String: Any]) -> String {
        let json = PocketJSON.stringify(payload)
        let b64 = Data(json.utf8).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
        return "sepzap-lan:v1:\(b64)"
    }

    private static func randomId(_ bytes: Int) -> String {
        var buf = [UInt8](repeating: 0, count: bytes)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes, &buf)
        return buf.map { String(format: "%02x", $0) }.joined()
    }
}
