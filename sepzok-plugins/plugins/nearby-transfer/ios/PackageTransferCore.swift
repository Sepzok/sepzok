import Foundation
import Network
import CryptoKit
import UIKit
import Photos
import PhotosUI
import UniformTypeIdentifiers

/// 1:1 LAN transfer of light-app packages or arbitrary files between Sepzok apps.
final class PackageTransferCore {
    private let onEvent: ([String: Any]) -> Void
    private let lock = NSLock()
    /// Concurrent: NW callbacks and semaphore waits (control JSON / file stream) share this queue.
    private let queue = DispatchQueue(label: "app.pocket.transfer", qos: .userInitiated, attributes: .concurrent)

    private var session: TransferSession?
    private var presence: PresenceState?

    private static let maxPackageBytes = 4 * 1024 * 1024
    private static let maxFileBytes: Int64 = 2_000_000_000
    private static let binaryChunkBytes = 64 * 1024
    private static let maxFrameBytes = 64 * 1024
    private static let joinPrefix = "sepzok-transfer:v1:"
    private static let bonjourType = "_sepzok-xfer._tcp"
    private static let protoVersion = "2"
    private static let maxControlBytes = 256 * 1024

    init(onEvent: @escaping ([String: Any]) -> Void) {
        self.onEvent = onEvent
    }

    func rpc(method: String, bodyJson: String?) -> String {
        do {
            let body = ShellRpc.parseBody(bodyJson)
            switch method {
            case "available":
                return ShellRpc.ok(["available": true])
            case "startSend":
                return ShellRpc.ok(try startSend(body))
            case "startSendFiles":
                return ShellRpc.ok(try startSendFiles(body))
            case "joinReceive":
                return ShellRpc.ok(try joinReceive(body))
            case "startPresence":
                return ShellRpc.ok(try startPresence(body))
            case "stopPresence":
                stopPresence()
                return ShellRpc.ok(["ok": true])
            case "listPeers":
                return ShellRpc.ok(["peers": listPeers()])
            case "pickFiles":
                return ShellRpc.ok(try pickFiles(body))
            case "offerToPeer":
                return ShellRpc.ok(try offerToPeer(body))
            case "respondOffer":
                return ShellRpc.ok(try respondOffer(body))
            case "getStatus":
                return ShellRpc.ok(getStatus())
            case "cancel":
                cancel("cancelled")
                return ShellRpc.ok(["ok": true])
            default:
                return ShellRpc.err(400, "未知传包方法：\(method)")
            }
        } catch let e as TransferError {
            return ShellRpc.err(e.status, e.message)
        } catch {
            return ShellRpc.err(500, error.localizedDescription)
        }
    }

    func shutdown() {
        cancel("host_shutdown")
        stopPresence()
    }

    // MARK: - Send

    private func startSend(_ body: [String: Any]) throws -> [String: Any] {
        var fileName = (body["fileName"] as? String ?? "app.sepzok.json")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if fileName.isEmpty { fileName = "app.sepzok.json" }
        let packageText = body["packageText"] as? String ?? ""
        if packageText.isEmpty { throw TransferError(400, "缺少 packageText") }
        let bytes = Data(packageText.utf8)
        if bytes.count > Self.maxPackageBytes {
            throw TransferError(413, "应用包超过 \(Self.maxPackageBytes / 1024 / 1024)MB 上限")
        }
        let sha256 = Self.sha256Hex(bytes)
        let item = SendItem(
            url: nil,
            fileName: fileName,
            mime: "application/json",
            size: Int64(bytes.count)
        )
        return try beginSend(
            kind: "pocket-app",
            fileName: fileName,
            totalBytes: Int64(bytes.count),
            sha256: sha256,
            packageBytes: bytes,
            items: [item]
        )
    }

    private func startSendFiles(_ body: [String: Any]) throws -> [String: Any] {
        guard let rawItems = body["items"] as? [Any], !rawItems.isEmpty else {
            throw TransferError(400, "缺少 items")
        }
        var items: [SendItem] = []
        var total: Int64 = 0
        for raw in rawItems {
            guard let obj = raw as? [String: Any] else {
                throw TransferError(400, "items 项无效")
            }
            let uri = (obj["uri"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if uri.isEmpty { throw TransferError(400, "缺少 uri") }
            let url = try Self.resolveFileURL(uri)
            var fileName = (obj["fileName"] as? String ?? url.lastPathComponent)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if fileName.isEmpty { fileName = url.lastPathComponent }
            fileName = Self.sanitizeFileName(fileName)
            var mime = (obj["mime"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if mime.isEmpty { mime = Self.mimeForFileName(fileName) }
            var size = Self.int64(obj["size"])
            if size <= 0 { size = Self.fileSize(url) }
            if size < 0 { throw TransferError(400, "无效的文件大小") }
            if size > Self.maxFileBytes {
                throw TransferError(413, "单个文件超过约 2GB 上限")
            }
            total += size
            if total > Self.maxFileBytes {
                throw TransferError(413, "合计超过约 2GB 上限")
            }
            items.append(SendItem(url: url, fileName: fileName, mime: mime, size: size))
        }
        let fileName = items.count == 1 ? items[0].fileName : items[0].fileName
        return try beginSend(
            kind: "file",
            fileName: fileName,
            totalBytes: total,
            sha256: "",
            packageBytes: nil,
            items: items
        )
    }

    private func beginSend(
        kind: String,
        fileName: String,
        totalBytes: Int64,
        sha256: String,
        packageBytes: Data?,
        items: [SendItem]
    ) throws -> [String: Any] {
        guard let lanIp = LanCore.detectLanIpv4() else {
            throw TransferError(503, "无法获取局域网 IPv4，请确认已连接 Wi‑Fi")
        }

        lock.lock()
        let busy = session != nil
        lock.unlock()
        if busy { throw TransferError(409, "已有传包会话，请先取消") }

        let transferId = Self.randomId(10)
        let token = Self.randomId(16)
        let listener: NWListener
        do {
            listener = try NWListener(using: .tcp, on: .any)
        } catch {
            throw TransferError(500, "无法启动传包监听")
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
            throw TransferError(500, "无法绑定传包端口")
        }

        let wireItems = items.map { $0.wire }
        let joinPayload: [String: Any] = [
            "v": 1,
            "host": lanIp,
            "port": Int(boundPort),
            "transferId": transferId,
            "token": token,
            "fileName": fileName,
            "totalBytes": NSNumber(value: totalBytes),
            "sha256": sha256,
            "kind": kind,
            "items": wireItems,
        ]
        let joinText = Self.encodeJoinText(joinPayload)
        lock.lock()
        if session != nil {
            lock.unlock()
            listener.cancel()
            throw TransferError(409, "已有传包会话，请先取消")
        }
        let sess = TransferSession(
            role: .sender,
            transferId: transferId,
            token: token,
            fileName: fileName,
            kind: kind,
            totalBytes: totalBytes,
            sha256: sha256,
            packageBytes: packageBytes,
            items: items,
            joinPayload: joinPayload,
            joinText: joinText,
            listener: listener,
            state: "waiting_peer"
        )
        session = sess
        listener.newConnectionHandler = { [weak self, weak sess] connection in
            guard let self, let sess else {
                connection.cancel()
                return
            }
            listener.newConnectionHandler = nil
            self.queue.async {
                self.acceptAndSend(sess: sess, connection: connection)
            }
        }
        lock.unlock()
        return [
            "transferId": transferId,
            "joinText": joinText,
            "joinPayload": joinPayload,
            "fileName": fileName,
            "totalBytes": NSNumber(value: totalBytes),
            "sha256": sha256,
            "kind": kind,
        ]
    }

    // MARK: - Receive

    private func joinReceive(_ body: [String: Any]) throws -> [String: Any] {
        let joinText = (body["joinText"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let payload: [String: Any]
        if let p = body["joinPayload"] as? [String: Any] {
            payload = p
        } else if !joinText.isEmpty {
            payload = try Self.parseJoinText(joinText)
        } else {
            throw TransferError(400, "需要 joinText 或 joinPayload")
        }
        let version = (payload["v"] as? Int) ?? (payload["v"] as? NSNumber)?.intValue ?? 0
        if version != 1 { throw TransferError(400, "不支持的 joinPayload 版本") }
        let host = (payload["host"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let port = (payload["port"] as? Int) ?? (payload["port"] as? NSNumber)?.intValue ?? 0
        let transferId = (payload["transferId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let token = (payload["token"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let fileName = payload["fileName"] as? String ?? "app.sepzok.json"
        let totalBytes = Self.int64(payload["totalBytes"])
        let sha256 = payload["sha256"] as? String ?? ""
        let kind = Self.normalizeTransferKind(
            (payload["kind"] as? String ?? "pocket-app").trimmingCharacters(in: .whitespacesAndNewlines)
        )
        if host.isEmpty || port <= 0 || transferId.isEmpty || token.isEmpty {
            throw TransferError(400, "joinPayload 字段不完整")
        }
        let maxAllowed: Int64 = kind == "file" ? Self.maxFileBytes : Int64(Self.maxPackageBytes)
        if totalBytes <= 0 || totalBytes > maxAllowed {
            throw TransferError(400, "无效的 totalBytes")
        }

        lock.lock()
        if session != nil {
            lock.unlock()
            throw TransferError(409, "已有传包会话，请先取消")
        }
        lock.unlock()

        guard let url = URL(string: "ws://\(host):\(port)/") else {
            throw TransferError(400, "无效的传包地址")
        }

        let state = ReceiveJoinState(kind: kind, fileName: fileName, totalBytes: totalBytes, sha256: sha256)
        let welcomeLatch = DispatchSemaphore(value: 0)
        let sessionConfig = URLSessionConfiguration.ephemeral
        // Welcome is gated by a 12s latch; keep the socket alive for multi-GB streams.
        sessionConfig.timeoutIntervalForRequest = 300
        sessionConfig.timeoutIntervalForResource = 7 * 24 * 3600
        let urlSession = URLSession(configuration: sessionConfig)
        let ws = urlSession.webSocketTask(with: url)
        state.urlSession = urlSession

        func receiveLoop() {
            ws.receive { [weak self] result in
                guard let self else { return }
                switch result {
                case .failure(let err):
                    state.errorBox = err.localizedDescription
                    welcomeLatch.signal()
                    if state.finished.compareAndSwap(expected: false, desired: true) {
                        state.closeCurrentFile(delete: true)
                        self.clearSession()
                        self.emitFail(err.localizedDescription)
                    }
                case .success(let message):
                    switch message {
                    case .string(let text):
                        self.handleReceiveText(
                            ws: ws,
                            text: text,
                            state: state,
                            welcomeLatch: welcomeLatch,
                            payload: payload,
                            transferId: transferId,
                            token: token
                        )
                    case .data(let data):
                        self.handleReceiveBinary(ws: ws, data: data, state: state)
                    @unknown default:
                        break
                    }
                    if !state.finished.value {
                        receiveLoop()
                    }
                }
            }
        }

        ws.resume()
        let hello: [String: Any] = [
            "type": "hello",
            "transferId": transferId,
            "token": token,
        ]
        ws.send(.string(PocketJSON.stringify(hello))) { err in
            if let err {
                state.errorBox = err.localizedDescription
                welcomeLatch.signal()
            }
        }
        receiveLoop()

        if welcomeLatch.wait(timeout: .now() + 12) == .timedOut {
            ws.cancel(with: .goingAway, reason: nil)
            clearSession()
            throw TransferError(504, "加入传包会话超时")
        }
        if let err = state.errorBox {
            ws.cancel(with: .goingAway, reason: nil)
            clearSession()
            throw TransferError(502, err)
        }
        return [
            "ok": true,
            "transferId": transferId,
            "fileName": fileName,
            "totalBytes": NSNumber(value: totalBytes),
            "sha256": sha256,
            "kind": kind,
            "state": "receiving",
        ]
    }

    private func handleReceiveText(
        ws: URLSessionWebSocketTask,
        text: String,
        state: ReceiveJoinState,
        welcomeLatch: DispatchSemaphore,
        payload: [String: Any],
        transferId: String,
        token: String
    ) {
        let msg = PocketJSON.parseObject(text)
        switch msg["type"] as? String {
        case "welcome":
            lock.lock()
            if session == nil {
                session = TransferSession(
                    role: .receiver,
                    transferId: transferId,
                    token: token,
                    fileName: state.fileName,
                    kind: state.kind,
                    totalBytes: state.totalBytes,
                    sha256: state.sha256,
                    packageBytes: nil,
                    items: [],
                    joinPayload: payload,
                    joinText: Self.encodeJoinText(payload),
                    clientTask: ws,
                    state: "receiving"
                )
            }
            lock.unlock()
            welcomeLatch.signal()
        case "file":
            if state.usingLegacyChunks {
                finishReceiveError(ws: ws, message: "协议混乱：已在接收旧分块", state: state)
                return
            }
            state.usingFileFrames = true
            let name = (msg["fileName"] as? String ?? state.fileName).trimmingCharacters(in: .whitespacesAndNewlines)
            let mime = (msg["mime"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let expected = Self.int64(msg["totalBytes"])
            if expected < 0 || expected > Self.maxFileBytes {
                finishReceiveError(ws: ws, message: "无效的文件大小", state: state)
                return
            }
            do {
                try state.openFile(fileName: name.isEmpty ? state.fileName : name, mime: mime, expected: expected)
            } catch {
                finishReceiveError(ws: ws, message: error.localizedDescription, state: state)
            }
        case "fileDone":
            if let err = state.finishCurrentFile() {
                finishReceiveError(ws: ws, message: err, state: state)
            }
        case "chunk":
            if state.usingFileFrames {
                finishReceiveError(ws: ws, message: "协议混乱：已在接收二进制帧", state: state)
                return
            }
            state.usingLegacyChunks = true
            let seq = (msg["seq"] as? Int) ?? (msg["seq"] as? NSNumber)?.intValue ?? -1
            if seq != state.expectedSeq {
                finishReceiveError(ws: ws, message: "分块序号错误（期望 \(state.expectedSeq)，收到 \(seq)）", state: state)
                return
            }
            let b64 = msg["data"] as? String ?? ""
            guard let chunk = Self.base64URLDecode(b64) else {
                finishReceiveError(ws: ws, message: "分块解码失败", state: state)
                return
            }
            if state.assembled.count + chunk.count > Self.maxPackageBytes {
                finishReceiveError(ws: ws, message: "应用包超过上限", state: state)
                return
            }
            state.assembled.append(chunk)
            state.expectedSeq += 1
            emitProgress(bytes: Int64(state.assembled.count), total: state.totalBytes, role: "receiver")
            ws.send(.string(PocketJSON.stringify(["type": "ack", "seq": seq]))) { _ in }
        case "done":
            finishReceiveSuccess(ws: ws, state: state)
        case "error":
            finishReceiveError(ws: ws, message: msg["message"] as? String ?? "发送方报错", state: state)
        default:
            break
        }
    }

    private func handleReceiveBinary(ws: URLSessionWebSocketTask, data: Data, state: ReceiveJoinState) {
        if state.usingLegacyChunks {
            finishReceiveError(ws: ws, message: "协议混乱：旧分块会话收到二进制", state: state)
            return
        }
        if state.currentHandle == nil {
            finishReceiveError(ws: ws, message: "未收到文件头就收到二进制", state: state)
            return
        }
        if let err = state.writeBinary(data) {
            finishReceiveError(ws: ws, message: err, state: state)
            return
        }
        emitProgress(bytes: state.totalWritten, total: state.totalBytes, role: "receiver")
    }

    private func finishReceiveSuccess(ws: URLSessionWebSocketTask, state: ReceiveJoinState) {
        guard state.finished.compareAndSwap(expected: false, desired: true) else { return }
        if state.currentHandle != nil {
            if let err = state.finishCurrentFile() {
                clearSession()
                emitFail(err)
                ws.cancel(with: .goingAway, reason: nil)
                return
            }
        }
        if state.usingLegacyChunks {
            let bytes = state.assembled
            if bytes.count != state.totalBytes {
                clearSession()
                emitFail("长度不符（期望 \(state.totalBytes)，实际 \(bytes.count)）")
                ws.cancel(with: .goingAway, reason: nil)
                return
            }
            if !state.sha256.isEmpty && Self.sha256Hex(bytes) != state.sha256 {
                clearSession()
                emitFail("内容摘要校验失败")
                ws.cancel(with: .goingAway, reason: nil)
                return
            }
            let dest: URL
            do {
                dest = try ReceiveJoinState.makeDestURL(fileName: state.fileName)
                try bytes.write(to: dest, options: .atomic)
            } catch {
                clearSession()
                emitFail("保存失败")
                ws.cancel(with: .goingAway, reason: nil)
                return
            }
            state.savedURLs.append(dest)
            let packageText = String(data: bytes, encoding: .utf8) ?? ""
            clearSession()
            var payload: [String: Any] = [
                "fileName": state.fileName,
                "totalBytes": NSNumber(value: state.totalBytes),
                "sha256": state.sha256,
                "kind": state.kind,
                "role": "receiver",
                "savedUri": dest.absoluteString,
            ]
            if Self.isAppPackageKind(state.kind) {
                payload["packageText"] = packageText
                payload["kind"] = "pocket-app"
            }
            emit(["event": "transferComplete", "payload": payload])
            ws.cancel(with: .goingAway, reason: nil)
            return
        }

        if state.totalWritten != state.totalBytes && state.totalBytes > 0 {
            clearSession()
            emitFail("长度不符（期望 \(state.totalBytes)，实际 \(state.totalWritten)）")
            ws.cancel(with: .goingAway, reason: nil)
            return
        }
        let savedUri = state.savedURLs.first?.absoluteString ?? ""
        var packageText: String?
        if Self.isAppPackageKind(state.kind),
           state.totalBytes <= Int64(Self.maxPackageBytes),
           let first = state.savedURLs.first,
           let data = try? Data(contentsOf: first),
           data.count <= Self.maxPackageBytes
        {
            if !state.sha256.isEmpty && Self.sha256Hex(data) != state.sha256 {
                clearSession()
                emitFail("内容摘要校验失败")
                ws.cancel(with: .goingAway, reason: nil)
                return
            }
            packageText = String(data: data, encoding: .utf8)
        }
        for url in state.savedURLs {
            if ReceiveJoinState.isImage(fileName: url.lastPathComponent, mime: "") {
                DispatchQueue.global(qos: .utility).async {
                    Self.saveImageToPhotos(url)
                }
            }
        }
        clearSession()
        var payload: [String: Any] = [
            "fileName": state.fileName,
            "totalBytes": NSNumber(value: state.totalBytes),
            "sha256": state.sha256,
            "kind": Self.isAppPackageKind(state.kind) ? "pocket-app" : state.kind,
            "role": "receiver",
            "savedUri": savedUri,
        ]
        if let packageText {
            payload["packageText"] = packageText
        }
        emit(["event": "transferComplete", "payload": payload])
        ws.cancel(with: .goingAway, reason: nil)
    }

    private func finishReceiveError(ws: URLSessionWebSocketTask, message: String, state: ReceiveJoinState) {
        guard state.finished.compareAndSwap(expected: false, desired: true) else { return }
        state.closeCurrentFile(delete: true)
        clearSession()
        emitFail(message)
        ws.cancel(with: .goingAway, reason: nil)
    }

    // MARK: - Sender data path (binary frames)

    private func acceptAndSend(sess: TransferSession, connection: NWConnection) {
        guard let ws = PocketWsTextConnection.handshake(connection: connection, queue: queue) else {
            connection.cancel()
            failSession(sess, "WebSocket 握手失败")
            return
        }
        do {
            guard let helloText = ws.readTextFrame(timeoutMs: 15_000, maxPayload: Self.maxFrameBytes) else {
                failSession(sess, "未收到 hello")
                return
            }
            let hello = PocketJSON.parseObject(helloText)
            if (hello["type"] as? String) != "hello"
                || (hello["transferId"] as? String) != sess.transferId
                || (hello["token"] as? String) != sess.token
            {
                try ws.sendText(PocketJSON.stringify(["type": "error", "message": "鉴权失败"]))
                failSession(sess, "接收方鉴权失败")
                return
            }
            try ws.sendText(PocketJSON.stringify(["type": "welcome", "transferId": sess.transferId]))
            lock.lock()
            if session === sess { sess.state = "sending" }
            lock.unlock()
            emit(["event": "peerJoined", "payload": ["transferId": sess.transferId]])

            var sent: Int64 = 0
            if let data = sess.packageBytes {
                try ws.sendText(PocketJSON.stringify([
                    "type": "file",
                    "fileName": sess.fileName,
                    "totalBytes": NSNumber(value: data.count),
                    "mime": "application/json",
                ]))
                var offset = 0
                while offset < data.count {
                    if sess.closed { return }
                    let end = min(offset + Self.binaryChunkBytes, data.count)
                    try ws.sendBinary(data.subdata(in: offset..<end))
                    offset = end
                    sent = Int64(offset)
                    emitProgress(bytes: sent, total: sess.totalBytes, role: "sender")
                }
                try ws.sendText(PocketJSON.stringify(["type": "fileDone"]))
            } else {
                for item in sess.items {
                    if sess.closed { return }
                    guard let url = item.url else {
                        failSession(sess, "发送文件缺少本地路径")
                        return
                    }
                    try ws.sendText(PocketJSON.stringify([
                        "type": "file",
                        "fileName": item.fileName,
                        "totalBytes": NSNumber(value: item.size),
                        "mime": item.mime,
                    ]))
                    let written = try streamFile(url: url, to: ws, sess: sess, alreadySent: sent)
                    sent += written
                    try ws.sendText(PocketJSON.stringify(["type": "fileDone"]))
                }
            }
            try ws.sendText(PocketJSON.stringify(["type": "done"]))
            emit([
                "event": "transferComplete",
                "payload": [
                    "fileName": sess.fileName,
                    "totalBytes": NSNumber(value: sess.totalBytes),
                    "sha256": sess.sha256,
                    "kind": sess.kind,
                    "role": "sender",
                ],
            ])
            lock.lock()
            if session === sess {
                sess.closeAll()
                session = nil
            }
            lock.unlock()
            ws.close()
        } catch {
            failSession(sess, error.localizedDescription)
        }
    }

    private func streamFile(
        url: URL,
        to ws: PocketWsTextConnection,
        sess: TransferSession,
        alreadySent: Int64
    ) throws -> Int64 {
        let accessed = url.startAccessingSecurityScopedResource()
        defer {
            if accessed { url.stopAccessingSecurityScopedResource() }
        }
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        var written: Int64 = 0
        while true {
            if sess.closed { return written }
            let chunk = handle.readData(ofLength: Self.binaryChunkBytes)
            if chunk.isEmpty { break }
            try ws.sendBinary(chunk)
            written += Int64(chunk.count)
            emitProgress(bytes: alreadySent + written, total: sess.totalBytes, role: "sender")
        }
        return written
    }

    // MARK: - Presence

    private func startPresence(_ body: [String: Any]) throws -> [String: Any] {
        guard let lanIp = LanCore.detectLanIpv4() else {
            throw TransferError(503, "无法获取局域网 IPv4，请确认已连接 Wi‑Fi")
        }
        lock.lock()
        if let existing = presence {
            let port = existing.controlPort
            let name = existing.deviceName
            lock.unlock()
            return [
                "ok": true,
                "deviceName": name,
                "port": Int(port),
                "host": lanIp,
            ]
        }
        lock.unlock()

        var deviceName = (body["deviceName"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if deviceName.isEmpty {
            deviceName = UIDevice.current.name.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if deviceName.isEmpty { deviceName = "Sepzok" }
        deviceName = Self.truncateBonjourName(deviceName)

        let listener: NWListener
        do {
            listener = try NWListener(using: .tcp, on: .any)
        } catch {
            throw TransferError(500, "无法启动附近发现")
        }
        var txt = NWTXTRecord()
        txt["name"] = deviceName
        txt["proto"] = Self.protoVersion
        listener.service = NWListener.Service(
            name: deviceName,
            type: Self.bonjourType,
            domain: nil,
            txtRecord: txt
        )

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
            throw TransferError(500, "无法绑定发现端口")
        }

        let browser = NWBrowser(
            for: .bonjourWithTXTRecord(type: Self.bonjourType, domain: nil),
            using: .tcp
        )
        let state = PresenceState(
            deviceName: deviceName,
            lanIp: lanIp,
            controlPort: boundPort,
            listener: listener,
            browser: browser
        )

        listener.serviceRegistrationUpdateHandler = { [weak self, weak state] update in
            guard let state else { return }
            if case .add(let endpoint) = update {
                self?.lock.lock()
                state.ownEndpointKey = "\(endpoint)"
                self?.lock.unlock()
            }
        }
        listener.newConnectionHandler = { [weak self] connection in
            self?.queue.async {
                self?.handleControlConnection(connection)
            }
        }

        // iOS 18+/SDK: browseResultsChangedHandler is (Set<Result>, Set<Change>) -> Void
        let onBrowse: (Set<NWBrowser.Result>, Set<NWBrowser.Result.Change>) -> Void = { [weak self, weak state] _, changes in
            guard let self, let state else { return }
            for change in changes {
                switch change {
                case .added(let result):
                    self.resolveBrowseResult(result, presence: state)
                case .removed(let result):
                    self.removeBrowseResult(result, presence: state)
                case .changed(_, let new, _):
                    self.resolveBrowseResult(new, presence: state)
                default:
                    break
                }
            }
        }
        browser.browseResultsChangedHandler = onBrowse
        browser.stateUpdateHandler = { _ in }

        lock.lock()
        if presence != nil {
            lock.unlock()
            listener.cancel()
            browser.cancel()
            throw TransferError(409, "附近发现已启动")
        }
        presence = state
        lock.unlock()
        browser.start(queue: queue)

        return [
            "ok": true,
            "deviceName": deviceName,
            "port": Int(boundPort),
            "host": lanIp,
        ]
    }

    private func stopPresence() {
        lock.lock()
        let state = presence
        presence = nil
        let peers = state?.peers.values.map { $0 } ?? []
        lock.unlock()
        state?.closeAll()
        for peer in peers {
            emit([
                "event": "peerLost",
                "payload": [
                    "peerId": peer.peerId,
                    "name": peer.name,
                    "host": peer.host,
                    "port": Int(peer.port),
                ],
            ])
        }
    }

    private func listPeers() -> [[String: Any]] {
        lock.lock()
        defer { lock.unlock() }
        return presence?.peers.values.map(\.wire) ?? []
    }

    private func resolveBrowseResult(_ result: NWBrowser.Result, presence: PresenceState) {
        lock.lock()
        let ownKey = presence.ownEndpointKey
        lock.unlock()
        let key = "\(result.endpoint)"
        if !ownKey.isEmpty && key == ownKey { return }
        if case .bonjour(let txt) = result.metadata {
            if let proto = txt["proto"], proto != Self.protoVersion { return }
        }

        let conn = NWConnection(to: result.endpoint, using: .tcp)
        lock.lock()
        presence.resolveConns.append(conn)
        lock.unlock()
        conn.stateUpdateHandler = { [weak self, weak presence] state in
            guard let self, let presence else { return }
            switch state {
            case .ready:
                if let remote = conn.currentPath?.remoteEndpoint,
                   let (host, port) = Self.endpointHostPort(remote)
                {
                    let display = Self.peerDisplayName(result)
                    self.addResolvedPeer(
                        presence: presence,
                        browseKey: key,
                        host: host,
                        port: port,
                        name: display
                    )
                }
                conn.cancel()
                self.dropResolveConn(conn, presence: presence)
            case .failed, .cancelled:
                self.dropResolveConn(conn, presence: presence)
            default:
                break
            }
        }
        conn.start(queue: queue)
    }

    private func addResolvedPeer(
        presence: PresenceState,
        browseKey: String,
        host: String,
        port: UInt16,
        name: String
    ) {
        lock.lock()
        if host == presence.lanIp && port == presence.controlPort {
            lock.unlock()
            return
        }
        if host.hasPrefix("169.254.") || host == "127.0.0.1" {
            lock.unlock()
            return
        }
        let peerId = "\(host):\(port)"
        let existed = presence.peers[peerId] != nil
        let peer = PeerInfo(peerId: peerId, name: name, host: host, port: port)
        presence.peers[peerId] = peer
        presence.browseKeyToPeerId[browseKey] = peerId
        lock.unlock()
        if !existed {
            emit(["event": "peerFound", "payload": peer.wire])
        }
    }

    private func removeBrowseResult(_ result: NWBrowser.Result, presence: PresenceState) {
        let key = "\(result.endpoint)"
        lock.lock()
        let peerId = presence.browseKeyToPeerId.removeValue(forKey: key)
        var lost: PeerInfo?
        if let peerId {
            lost = presence.peers.removeValue(forKey: peerId)
        }
        lock.unlock()
        if let lost {
            emit(["event": "peerLost", "payload": lost.wire])
        }
    }

    private func dropResolveConn(_ conn: NWConnection, presence: PresenceState) {
        lock.lock()
        presence.resolveConns.removeAll { $0 === conn }
        lock.unlock()
    }

    // MARK: - Control offer / accept

    private func handleControlConnection(_ connection: NWConnection) {
        let sock = ControlSocket(connection: connection, queue: queue)
        sock.start()
        guard let obj = sock.readObject(timeoutMs: 15_000) else {
            sock.cancel()
            return
        }
        guard (obj["type"] as? String) == "offer" else {
            sock.cancel()
            return
        }
        let transferId = (obj["transferId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let token = (obj["token"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let host = (obj["host"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let port = (obj["port"] as? Int) ?? (obj["port"] as? NSNumber)?.intValue ?? 0
        let senderName = (obj["senderName"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let kind = (obj["kind"] as? String ?? "file").trimmingCharacters(in: .whitespacesAndNewlines)
        var joinText = (obj["joinText"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        var items: [[String: Any]] = []
        if let raw = obj["items"] as? [Any] {
            for entry in raw {
                if let d = entry as? [String: Any] { items.append(d) }
            }
        }
        if transferId.isEmpty || token.isEmpty || host.isEmpty || port <= 0 {
            sock.cancel()
            return
        }
        var joinPayload: [String: Any]
        if joinText.hasPrefix(Self.joinPrefix),
           let parsed = try? Self.parseJoinText(joinText)
        {
            joinPayload = parsed
        } else {
            let fileName = (items.first?["fileName"] as? String) ?? "file"
            let total = items.reduce(Int64(0)) { $0 + Self.int64($1["size"]) }
            joinPayload = [
                "v": 1,
                "host": host,
                "port": port,
                "transferId": transferId,
                "token": token,
                "fileName": fileName,
                "totalBytes": NSNumber(value: total),
                "sha256": "",
                "kind": kind,
                "items": items,
            ]
            joinText = Self.encodeJoinText(joinPayload)
        }
        let incoming = IncomingOffer(
            transferId: transferId,
            senderName: senderName,
            kind: kind,
            items: items,
            joinText: joinText,
            joinPayload: joinPayload,
            socket: sock
        )
        lock.lock()
        let stored = presence != nil
        presence?.pendingOffers[transferId] = incoming
        lock.unlock()
        if !stored {
            incoming.socket.cancel()
            return
        }
        queue.asyncAfter(deadline: .now() + 120) { [weak self] in
            self?.expireOffer(transferId)
        }
        emit([
            "event": "incomingOffer",
            "payload": [
                "transferId": transferId,
                "senderName": senderName,
                "kind": kind,
                "items": items,
                "joinText": joinText,
                "joinPayload": joinPayload,
            ],
        ])
    }

    private func expireOffer(_ transferId: String) {
        lock.lock()
        let incoming = presence?.pendingOffers.removeValue(forKey: transferId)
        lock.unlock()
        incoming?.socket.cancel()
    }

    private func offerToPeer(_ body: [String: Any]) throws -> [String: Any] {
        let peerId = (body["peerId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if peerId.isEmpty { throw TransferError(400, "缺少 peerId") }

        lock.lock()
        let peer = presence?.peers[peerId]
        let sess = session
        lock.unlock()
        guard let peer else { throw TransferError(404, "未找到附近设备") }
        guard let sess, sess.role == .sender else {
            throw TransferError(400, "没有可发送的会话")
        }
        guard let port = NWEndpoint.Port(rawValue: peer.port) else {
            throw TransferError(400, "无效的对端端口")
        }

        let sock = ControlSocket(
            connection: NWConnection(host: NWEndpoint.Host(peer.host), port: port, using: .tcp),
            queue: queue
        )
        guard sock.waitReady(timeoutMs: 8_000) else {
            sock.cancel()
            throw TransferError(504, "连接附近设备超时")
        }
        let offer: [String: Any] = [
            "type": "offer",
            "transferId": sess.transferId,
            "token": sess.token,
            "host": sess.joinPayload["host"] as? String ?? "",
            "port": sess.joinPayload["port"] as? Int ?? (sess.joinPayload["port"] as? NSNumber)?.intValue ?? 0,
            "senderName": presenceDeviceName(),
            "kind": sess.kind,
            "items": sess.items.map { $0.wire },
            "joinText": sess.joinText,
        ]
        guard sock.sendObject(offer) else {
            sock.cancel()
            throw TransferError(502, "发送邀请失败")
        }
        guard let reply = sock.readObject(timeoutMs: 120_000) else {
            sock.cancel()
            throw TransferError(504, "等待对方确认超时")
        }
        sock.cancel()
        let type = reply["type"] as? String ?? ""
        let replyId = reply["transferId"] as? String ?? ""
        if !replyId.isEmpty && replyId != sess.transferId {
            throw TransferError(502, "确认与当前传包不符")
        }
        if type == "reject" {
            cancel("rejected")
            return ["ok": false, "accepted": false]
        }
        if type != "accept" {
            throw TransferError(502, "附近设备回复无效")
        }
        return ["ok": true, "accepted": true]
    }

    private func respondOffer(_ body: [String: Any]) throws -> [String: Any] {
        let transferId = (body["transferId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if transferId.isEmpty { throw TransferError(400, "缺少 transferId") }
        let accept: Bool
        if let b = body["accept"] as? Bool {
            accept = b
        } else if let n = body["accept"] as? NSNumber {
            accept = n.boolValue
        } else {
            throw TransferError(400, "缺少 accept")
        }

        lock.lock()
        let incoming = presence?.pendingOffers.removeValue(forKey: transferId)
        let busy = session != nil
        lock.unlock()
        guard let incoming else { throw TransferError(404, "没有这条邀请") }

        if accept && busy {
            _ = incoming.socket.sendObject([
                "type": "reject",
                "transferId": transferId,
            ])
            incoming.socket.cancel()
            throw TransferError(409, "已有传包会话，请先取消")
        }

        let reply: [String: Any] = [
            "type": accept ? "accept" : "reject",
            "transferId": transferId,
        ]
        _ = incoming.socket.sendObject(reply)
        incoming.socket.cancel()

        if !accept {
            return ["ok": true, "accepted": false]
        }
        return try joinReceive([
            "joinText": incoming.joinText,
            "joinPayload": incoming.joinPayload,
        ])
    }

    private func presenceDeviceName() -> String {
        lock.lock()
        defer { lock.unlock() }
        return presence?.deviceName ?? UIDevice.current.name
    }

    // MARK: - Pick files

    private func pickFiles(_ body: [String: Any]) throws -> [String: Any] {
        let source = (body["source"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if source != "album" && source != "files" {
            throw TransferError(400, "source 须为 album 或 files")
        }
        let items = try TransferFilePicker.pick(source: source)
        return ["items": items]
    }

    // MARK: - Status / cancel

    private func getStatus() -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        guard let sess = session else {
            return ["active": false]
        }
        return [
            "active": true,
            "transferId": sess.transferId,
            "role": sess.role == .sender ? "sender" : "receiver",
            "state": sess.state,
            "fileName": sess.fileName,
            "kind": sess.kind,
            "totalBytes": NSNumber(value: sess.totalBytes),
            "joinText": sess.joinText,
        ]
    }

    private func cancel(_ reason: String) {
        lock.lock()
        let sess = session
        session = nil
        lock.unlock()
        sess?.closeAll()
        if sess != nil {
            emit([
                "event": "transferCancelled",
                "payload": ["reason": reason],
            ])
        }
    }

    private func clearSession() {
        lock.lock()
        session?.closeAll()
        session = nil
        lock.unlock()
    }

    private func failSession(_ sess: TransferSession, _ message: String) {
        lock.lock()
        if session === sess {
            sess.closeAll()
            session = nil
        }
        lock.unlock()
        emitFail(message)
    }

    private func emitFail(_ message: String) {
        emit(["event": "transferFailed", "payload": ["message": Self.humanizeTransferError(message)]])
    }

    static func humanizeTransferError(_ raw: String) -> String {
        let msg = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if msg.isEmpty { return "连接传包会话失败" }
        let lower = msg.lowercased()
        if lower.contains("unexpected end of stream")
            || lower.contains("connection reset")
            || lower.contains("socket is not connected")
            || lower.contains("nwerror") && lower.contains("57")
        {
            return "连接中断，请让对方重新发起互传后再试"
        }
        return msg
    }

    private func emitProgress(bytes: Int64, total: Int64, role: String) {
        emit([
            "event": "transferProgress",
            "payload": [
                "bytes": NSNumber(value: bytes),
                "totalBytes": NSNumber(value: total),
                "role": role,
            ],
        ])
    }

    private func emit(_ event: [String: Any]) {
        onEvent(event)
    }

    // MARK: - Types

    private enum Role { case sender, receiver }

    private struct SendItem {
        let url: URL?
        let fileName: String
        let mime: String
        let size: Int64
        var wire: [String: Any] {
            [
                "fileName": fileName,
                "mime": mime,
                "size": NSNumber(value: size),
            ]
        }
    }

    private struct PeerInfo {
        let peerId: String
        let name: String
        let host: String
        let port: UInt16
        var wire: [String: Any] {
            [
                "peerId": peerId,
                "name": name,
                "host": host,
                "port": Int(port),
            ]
        }
    }

    private final class IncomingOffer {
        let transferId: String
        let senderName: String
        let kind: String
        let items: [[String: Any]]
        let joinText: String
        let joinPayload: [String: Any]
        let socket: ControlSocket
        init(
            transferId: String,
            senderName: String,
            kind: String,
            items: [[String: Any]],
            joinText: String,
            joinPayload: [String: Any],
            socket: ControlSocket
        ) {
            self.transferId = transferId
            self.senderName = senderName
            self.kind = kind
            self.items = items
            self.joinText = joinText
            self.joinPayload = joinPayload
            self.socket = socket
        }
    }

    private final class PresenceState {
        let deviceName: String
        let lanIp: String
        let controlPort: UInt16
        let listener: NWListener
        let browser: NWBrowser
        var ownEndpointKey = ""
        var peers: [String: PeerInfo] = [:]
        var browseKeyToPeerId: [String: String] = [:]
        var resolveConns: [NWConnection] = []
        var pendingOffers: [String: IncomingOffer] = [:]

        init(
            deviceName: String,
            lanIp: String,
            controlPort: UInt16,
            listener: NWListener,
            browser: NWBrowser
        ) {
            self.deviceName = deviceName
            self.lanIp = lanIp
            self.controlPort = controlPort
            self.listener = listener
            self.browser = browser
        }

        func closeAll() {
            browser.cancel()
            listener.cancel()
            for conn in resolveConns { conn.cancel() }
            resolveConns.removeAll()
            for offer in pendingOffers.values { offer.socket.cancel() }
            pendingOffers.removeAll()
            peers.removeAll()
            browseKeyToPeerId.removeAll()
        }
    }

    private final class TransferSession {
        let role: Role
        let transferId: String
        let token: String
        let fileName: String
        let kind: String
        let totalBytes: Int64
        let sha256: String
        let packageBytes: Data?
        let items: [SendItem]
        let joinPayload: [String: Any]
        let joinText: String
        let listener: NWListener?
        var clientTask: URLSessionWebSocketTask?
        var state: String
        private(set) var closed = false

        init(
            role: Role,
            transferId: String,
            token: String,
            fileName: String,
            kind: String,
            totalBytes: Int64,
            sha256: String,
            packageBytes: Data?,
            items: [SendItem],
            joinPayload: [String: Any],
            joinText: String,
            listener: NWListener? = nil,
            clientTask: URLSessionWebSocketTask? = nil,
            state: String
        ) {
            self.role = role
            self.transferId = transferId
            self.token = token
            self.fileName = fileName
            self.kind = kind
            self.totalBytes = totalBytes
            self.sha256 = sha256
            self.packageBytes = packageBytes
            self.items = items
            self.joinPayload = joinPayload
            self.joinText = joinText
            self.listener = listener
            self.clientTask = clientTask
            self.state = state
        }

        func closeAll() {
            if closed { return }
            closed = true
            listener?.cancel()
            clientTask?.cancel(with: .goingAway, reason: nil)
        }
    }

    private final class ReceiveJoinState {
        let kind: String
        let fileName: String
        let totalBytes: Int64
        let sha256: String
        var assembled = Data()
        var expectedSeq = 0
        var errorBox: String?
        let finished = AtomicBool()
        var urlSession: URLSession?
        var usingLegacyChunks = false
        var usingFileFrames = false
        var currentHandle: FileHandle?
        var currentURL: URL?
        var currentExpected: Int64 = 0
        var currentWritten: Int64 = 0
        var totalWritten: Int64 = 0
        var savedURLs: [URL] = []

        init(kind: String, fileName: String, totalBytes: Int64, sha256: String) {
            self.kind = kind
            self.fileName = fileName
            self.totalBytes = totalBytes
            self.sha256 = sha256
        }

        func openFile(fileName: String, mime: String, expected: Int64) throws {
            closeCurrentFile(delete: true)
            let dest = try Self.makeDestURL(fileName: fileName)
            FileManager.default.createFile(atPath: dest.path, contents: nil)
            currentHandle = try FileHandle(forWritingTo: dest)
            currentURL = dest
            currentExpected = expected
            currentWritten = 0
            _ = mime
        }

        func writeBinary(_ data: Data) -> String? {
            guard let handle = currentHandle else { return "没有打开的文件" }
            if currentExpected > 0 && currentWritten + Int64(data.count) > currentExpected {
                return "文件超出声明长度"
            }
            if totalWritten + Int64(data.count) > PackageTransferCore.maxFileBytes {
                return "超过约 2GB 上限"
            }
            do {
                try handle.write(contentsOf: data)
            } catch {
                return "写入失败"
            }
            currentWritten += Int64(data.count)
            totalWritten += Int64(data.count)
            return nil
        }

        func finishCurrentFile() -> String? {
            guard currentHandle != nil else { return "没有打开的文件" }
            if currentExpected > 0 && currentWritten != currentExpected {
                closeCurrentFile(delete: true)
                return "文件长度不符（期望 \(currentExpected)，实际 \(currentWritten)）"
            }
            try? currentHandle?.close()
            currentHandle = nil
            if let url = currentURL {
                savedURLs.append(url)
            }
            currentURL = nil
            currentWritten = 0
            currentExpected = 0
            return nil
        }

        func closeCurrentFile(delete: Bool) {
            try? currentHandle?.close()
            currentHandle = nil
            if delete, let url = currentURL {
                try? FileManager.default.removeItem(at: url)
            }
            currentURL = nil
            currentWritten = 0
            currentExpected = 0
        }

        static func makeDestURL(fileName: String) throws -> URL {
            let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
                ?? FileManager.default.temporaryDirectory
            let dir = docs.appendingPathComponent("SepzokTransfers", isDirectory: true)
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let base = PackageTransferCore.sanitizeFileName(fileName)
            var url = dir.appendingPathComponent(base)
            let stem = url.deletingPathExtension().lastPathComponent
            let ext = url.pathExtension
            var n = 2
            while FileManager.default.fileExists(atPath: url.path) {
                let name = ext.isEmpty ? "\(stem)-\(n)" : "\(stem)-\(n).\(ext)"
                url = dir.appendingPathComponent(name)
                n += 1
            }
            return url
        }

        static func isImage(fileName: String, mime: String) -> Bool {
            if mime.lowercased().hasPrefix("image/") { return true }
            let ext = (fileName as NSString).pathExtension.lowercased()
            return ["jpg", "jpeg", "png", "gif", "heic", "heif", "webp", "bmp", "tiff", "tif"].contains(ext)
        }
    }

    private final class ControlSocket {
        let connection: NWConnection
        private let queue: DispatchQueue
        private var buffer = Data()
        private let bufferLock = NSLock()
        private var started = false
        private var closed = false

        init(connection: NWConnection, queue: DispatchQueue) {
            self.connection = connection
            self.queue = queue
        }

        func start() {
            if started { return }
            started = true
            connection.start(queue: queue)
        }

        func waitReady(timeoutMs: Int) -> Bool {
            let sem = DispatchSemaphore(value: 0)
            var ready = false
            connection.stateUpdateHandler = { [weak self] state in
                switch state {
                case .ready:
                    ready = true
                    sem.signal()
                case .failed, .cancelled:
                    self?.closed = true
                    sem.signal()
                default:
                    break
                }
            }
            start()
            _ = sem.wait(timeout: .now() + .milliseconds(timeoutMs))
            return ready && !closed
        }

        func sendObject(_ obj: [String: Any]) -> Bool {
            var data = Data(PocketJSON.stringify(obj).utf8)
            data.append(0x0a)
            let sem = DispatchSemaphore(value: 0)
            var ok = false
            connection.send(content: data, completion: .contentProcessed { error in
                ok = (error == nil)
                sem.signal()
            })
            _ = sem.wait(timeout: .now() + 8)
            return ok
        }

        func readObject(timeoutMs: Int) -> [String: Any]? {
            let deadline = Date().addingTimeInterval(Double(timeoutMs) / 1000.0)
            while Date() < deadline {
                if let obj = parseBuffer() { return obj }
                if closed { return parseBuffer() }
                let remaining = max(1, Int(deadline.timeIntervalSinceNow * 1000))
                if !recvMore(timeoutMs: min(500, remaining)) {
                    return parseBuffer()
                }
            }
            return parseBuffer()
        }

        func cancel() {
            closed = true
            connection.cancel()
        }

        private func parseBuffer() -> [String: Any]? {
            bufferLock.lock()
            defer { bufferLock.unlock() }
            if let range = buffer.range(of: Data([0x0a])) {
                let line = buffer.subdata(in: buffer.startIndex..<range.lowerBound)
                buffer.removeSubrange(buffer.startIndex..<range.upperBound)
                if line.isEmpty { return nil }
                return PocketJSON.parseAny(String(data: line, encoding: .utf8) ?? "") as? [String: Any]
            }
            if buffer.count > PackageTransferCore.maxControlBytes {
                closed = true
                buffer.removeAll()
                return nil
            }
            if !buffer.isEmpty,
               let obj = PocketJSON.parseAny(String(data: buffer, encoding: .utf8) ?? "") as? [String: Any]
            {
                buffer.removeAll()
                return obj
            }
            return nil
        }

        private func recvMore(timeoutMs: Int) -> Bool {
            let sem = DispatchSemaphore(value: 0)
            var ok = false
            connection.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { [weak self] data, _, isComplete, error in
                defer { sem.signal() }
                guard let self else { return }
                if let data, !data.isEmpty {
                    self.bufferLock.lock()
                    self.buffer.append(data)
                    self.bufferLock.unlock()
                    ok = true
                }
                if isComplete || error != nil {
                    self.closed = true
                }
            }
            let wait = sem.wait(timeout: .now() + .milliseconds(max(1, timeoutMs)))
            return wait == .success && ok
        }
    }

    private final class AtomicBool {
        private let lock = NSLock()
        private var _value = false
        var value: Bool {
            lock.lock(); defer { lock.unlock() }
            return _value
        }
        func compareAndSwap(expected: Bool, desired: Bool) -> Bool {
            lock.lock(); defer { lock.unlock() }
            if _value == expected {
                _value = desired
                return true
            }
            return false
        }
    }

    fileprivate struct TransferError: Error {
        let status: Int
        let message: String
        init(_ status: Int, _ message: String) {
            self.status = status
            self.message = message
        }
    }

    // MARK: - Helpers

    static func normalizeTransferKind(_ kind: String) -> String {
        let raw = kind.trimmingCharacters(in: .whitespacesAndNewlines)
        if raw == "sepzok-app" { return "pocket-app" }
        return raw
    }

    static func isAppPackageKind(_ kind: String) -> Bool {
        normalizeTransferKind(kind) == "pocket-app"
    }

    static func encodeJoinText(_ payload: [String: Any]) -> String {
        let json = PocketJSON.stringify(payload)
        return joinPrefix + base64URLEncode(Data(json.utf8))
    }

    static func parseJoinText(_ joinText: String) throws -> [String: Any] {
        let raw = joinText.trimmingCharacters(in: .whitespacesAndNewlines)
        let matched = raw.hasPrefix(joinPrefix) ? joinPrefix : nil
        guard let prefix = matched else {
            throw TransferError(400, "无效的传包加入信息（需要 sepzok-transfer:v1:…）")
        }
        let b64 = String(raw.dropFirst(prefix.count))
        guard let bytes = base64URLDecode(b64),
              let obj = PocketJSON.parseAny(String(data: bytes, encoding: .utf8) ?? "") as? [String: Any]
        else {
            throw TransferError(400, "joinText 解码失败")
        }
        return obj
    }

    static func sha256Hex(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    static func base64URLEncode(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    static func base64URLDecode(_ string: String) -> Data? {
        var s = string
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        let pad = (4 - s.count % 4) % 4
        if pad > 0 { s += String(repeating: "=", count: pad) }
        return Data(base64Encoded: s)
    }

    private static func randomId(_ bytes: Int) -> String {
        var buf = [UInt8](repeating: 0, count: bytes)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes, &buf)
        return buf.map { String(format: "%02x", $0) }.joined()
    }

    static func int64(_ any: Any?) -> Int64 {
        if let n = any as? Int64 { return n }
        if let n = any as? Int { return Int64(n) }
        if let n = any as? NSNumber { return n.int64Value }
        if let s = any as? String, let n = Int64(s) { return n }
        if let d = any as? Double { return Int64(d) }
        return 0
    }

    static func sanitizeFileName(_ raw: String) -> String {
        var base = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if base.isEmpty { base = "file.bin" }
        base = base
            .replacingOccurrences(of: "\\", with: "_")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "..", with: "_")
        if base.count > 120 { base = String(base.prefix(120)) }
        return base.isEmpty ? "file.bin" : base
    }

    static func mimeForFileName(_ fileName: String) -> String {
        let ext = (fileName as NSString).pathExtension
        if let type = UTType(filenameExtension: ext), let mime = type.preferredMIMEType {
            return mime
        }
        return "application/octet-stream"
    }

    static func resolveFileURL(_ uri: String) throws -> URL {
        if uri.hasPrefix("file:") {
            guard let url = URL(string: uri), url.isFileURL else {
                throw TransferError(400, "无效的文件地址")
            }
            return url
        }
        if uri.hasPrefix("/") {
            return URL(fileURLWithPath: uri)
        }
        throw TransferError(400, "无效的文件地址")
    }

    static func fileSize(_ url: URL) -> Int64 {
        let accessed = url.startAccessingSecurityScopedResource()
        defer {
            if accessed { url.stopAccessingSecurityScopedResource() }
        }
        if let values = try? url.resourceValues(forKeys: [.fileSizeKey]), let size = values.fileSize {
            return Int64(size)
        }
        if let attr = try? FileManager.default.attributesOfItem(atPath: url.path),
           let n = attr[.size] as? NSNumber
        {
            return n.int64Value
        }
        return 0
    }

    static func truncateBonjourName(_ name: String) -> String {
        if name.utf8.count <= 63 { return name }
        var s = name
        while s.utf8.count > 63 { s = String(s.dropLast()) }
        return s.isEmpty ? "Sepzok" : s
    }

    static func endpointHostPort(_ endpoint: NWEndpoint) -> (String, UInt16)? {
        guard case .hostPort(let host, let port) = endpoint else { return nil }
        let hostStr: String
        switch host {
        case .ipv4(let addr):
            hostStr = "\(addr)"
        case .ipv6(let addr):
            hostStr = "\(addr)"
        case .name(let name, _):
            hostStr = name
        @unknown default:
            return nil
        }
        return (hostStr, port.rawValue)
    }

    static func peerDisplayName(_ result: NWBrowser.Result) -> String {
        if case .bonjour(let txt) = result.metadata, let name = txt["name"], !name.isEmpty {
            return name
        }
        if case .service(let name, _, _, _) = result.endpoint, !name.isEmpty {
            return name
        }
        return "Sepzok"
    }

    static func presentingViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap(\.windows).first(where: { $0.isKeyWindow }) ?? scenes.first?.windows.first
        var vc = window?.rootViewController
        while let presented = vc?.presentedViewController {
            vc = presented
        }
        return vc
    }

    static func saveImageToPhotos(_ url: URL) {
        let sem = DispatchSemaphore(value: 0)
        let run = {
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: url)
            }, completionHandler: { _, _ in
                sem.signal()
            })
        }
        if #available(iOS 14, *) {
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                if status == .authorized || status == .limited {
                    run()
                } else {
                    sem.signal()
                }
            }
        } else {
            PHPhotoLibrary.requestAuthorization { status in
                if status == .authorized {
                    run()
                } else {
                    sem.signal()
                }
            }
        }
        _ = sem.wait(timeout: .now() + 12)
    }
}

/// PHPicker / UIDocumentPicker for nearby send. Bytes stay on disk; JS only gets URIs.
private final class TransferFilePicker: NSObject, PHPickerViewControllerDelegate, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
    private var continuation: (([[String: Any]]) -> Void)?
    private var picker: UIViewController?

    static func pick(source: String) throws -> [[String: Any]] {
        let box = TransferFilePicker()
        let sem = DispatchSemaphore(value: 0)
        var items: [[String: Any]] = []
        var presentError: String?
        DispatchQueue.main.async {
            guard let presenter = PackageTransferCore.presentingViewController() else {
                presentError = "界面未就绪，无法选择文件"
                sem.signal()
                return
            }
            box.continuation = { result in
                items = result
                sem.signal()
            }
            if source == "album" {
                var config = PHPickerConfiguration(photoLibrary: .shared())
                config.selectionLimit = 20
                config.filter = .any(of: [.images, .videos])
                let vc = PHPickerViewController(configuration: config)
                vc.delegate = box
                vc.presentationController?.delegate = box
                box.attachPopover(vc, presenter: presenter)
                box.picker = vc
                presenter.present(vc, animated: true)
            } else {
                let vc = UIDocumentPickerViewController(forOpeningContentTypes: [.item], asCopy: true)
                vc.delegate = box
                vc.allowsMultipleSelection = true
                vc.presentationController?.delegate = box
                box.attachPopover(vc, presenter: presenter)
                box.picker = vc
                presenter.present(vc, animated: true)
            }
        }
        if sem.wait(timeout: .now() + 180) == .timedOut {
            DispatchQueue.main.async {
                box.picker?.dismiss(animated: false)
            }
            throw PackageTransferCore.TransferError(504, "选择文件超时")
        }
        if let presentError {
            throw PackageTransferCore.TransferError(503, presentError)
        }
        return items
    }

    private func attachPopover(_ vc: UIViewController, presenter: UIViewController) {
        if let pop = vc.popoverPresentationController {
            pop.sourceView = presenter.view
            pop.sourceRect = CGRect(
                x: presenter.view.bounds.midX,
                y: presenter.view.bounds.midY,
                width: 1,
                height: 1
            )
            pop.permittedArrowDirections = []
        }
    }

    private func finish(_ items: [[String: Any]]) {
        let done = continuation
        continuation = nil
        picker?.dismiss(animated: true)
        picker = nil
        done?(items)
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        if results.isEmpty {
            finish([])
            return
        }
        let group = DispatchGroup()
        let lock = NSLock()
        var items: [[String: Any]] = []
        for result in results {
            group.enter()
            Self.exportProvider(result.itemProvider) { item in
                if let item {
                    lock.lock()
                    items.append(item)
                    lock.unlock()
                }
                group.leave()
            }
        }
        group.notify(queue: .main) { [weak self] in
            self?.finish(items)
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        let group = DispatchGroup()
        let lock = NSLock()
        var items: [[String: Any]] = []
        for url in urls {
            group.enter()
            DispatchQueue.global(qos: .userInitiated).async {
                if let item = Self.copyPickedFile(url, suggestedName: url.lastPathComponent) {
                    lock.lock()
                    items.append(item)
                    lock.unlock()
                }
                group.leave()
            }
        }
        group.notify(queue: .main) { [weak self] in
            self?.finish(items)
        }
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finish([])
    }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        if continuation != nil {
            finish([])
        }
    }

    private static func exportProvider(_ provider: NSItemProvider, done: @escaping ([String: Any]?) -> Void) {
        let typeId = provider.registeredTypeIdentifiers.first ?? UTType.item.identifier
        let suggested = provider.suggestedName ?? "photo"
        if provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier)
            || provider.hasItemConformingToTypeIdentifier(UTType.image.identifier)
            || provider.hasItemConformingToTypeIdentifier(typeId)
        {
            let uti = provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier)
                ? UTType.movie.identifier
                : (provider.hasItemConformingToTypeIdentifier(UTType.image.identifier)
                    ? UTType.image.identifier
                    : typeId)
            provider.loadFileRepresentation(forTypeIdentifier: uti) { url, _ in
                if let url, let item = copyPickedFile(url, suggestedName: suggested) {
                    done(item)
                    return
                }
                let isMovie = provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier)
                if isMovie {
                    done(nil)
                    return
                }
                provider.loadDataRepresentation(forTypeIdentifier: uti) { data, _ in
                    guard let data, !data.isEmpty else {
                        done(nil)
                        return
                    }
                    done(writePickedBytes(data, suggestedName: suggested, uti: uti))
                }
            }
            return
        }
        done(nil)
    }

    private static func picksDirectory() throws -> URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("pocket-xfer-picks", isDirectory: true)
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private static func copyPickedFile(_ url: URL, suggestedName: String) -> [String: Any]? {
        let accessed = url.startAccessingSecurityScopedResource()
        defer {
            if accessed { url.stopAccessingSecurityScopedResource() }
        }
        do {
            let dir = try picksDirectory()
            var name = PackageTransferCore.sanitizeFileName(suggestedName.isEmpty ? url.lastPathComponent : suggestedName)
            if (name as NSString).pathExtension.isEmpty {
                let ext = url.pathExtension
                if !ext.isEmpty { name = "\(name).\(ext)" }
            }
            let dest = dir.appendingPathComponent(name)
            try FileManager.default.copyItem(at: url, to: dest)
            return itemDict(dest)
        } catch {
            return nil
        }
    }

    private static func writePickedBytes(_ data: Data, suggestedName: String, uti: String) -> [String: Any]? {
        do {
            let dir = try picksDirectory()
            var name = PackageTransferCore.sanitizeFileName(suggestedName)
            if (name as NSString).pathExtension.isEmpty {
                if let ext = UTType(uti)?.preferredFilenameExtension {
                    name = "\(name).\(ext)"
                }
            }
            let dest = dir.appendingPathComponent(name)
            try data.write(to: dest, options: .atomic)
            return itemDict(dest)
        } catch {
            return nil
        }
    }

    private static func itemDict(_ url: URL) -> [String: Any] {
        let size = PackageTransferCore.fileSize(url)
        let name = url.lastPathComponent
        return [
            "uri": url.absoluteString,
            "fileName": name,
            "mime": PackageTransferCore.mimeForFileName(name),
            "size": NSNumber(value: size),
        ]
    }
}
