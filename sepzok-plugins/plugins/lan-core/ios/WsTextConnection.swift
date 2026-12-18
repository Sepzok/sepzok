import Foundation
import Network
import CryptoKit

/// Minimal RFC6455 text-frame connection over an accepted TCP `NWConnection`.
final class PocketWsTextConnection {
    private let connection: NWConnection
    private let queue: DispatchQueue
    private let writeLock = NSLock()
    private var buffer = Data()
    private let bufferLock = NSLock()
    private var closed = false

    private init(connection: NWConnection, queue: DispatchQueue) {
        self.connection = connection
        self.queue = queue
    }

    static func handshake(connection: NWConnection, queue: DispatchQueue, timeoutMs: Int = 15_000) -> PocketWsTextConnection? {
        let conn = PocketWsTextConnection(connection: connection, queue: queue)
        connection.start(queue: queue)
        guard let headers = conn.readUntilHTTPHeaderEnd(timeoutMs: timeoutMs) else {
            connection.cancel()
            return nil
        }
        guard let keyLine = headers.split(separator: "\n").first(where: {
            $0.lowercased().hasPrefix("sec-websocket-key:")
        }) else {
            connection.cancel()
            return nil
        }
        let key = keyLine.split(separator: ":", maxSplits: 1).dropFirst().joined(separator: ":")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let accept = Self.acceptKey(key)
        let resp =
            "HTTP/1.1 101 Switching Protocols\r\n" +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            "Sec-WebSocket-Accept: \(accept)\r\n\r\n"
        guard conn.writeRaw(Data(resp.utf8)) else {
            connection.cancel()
            return nil
        }
        return conn
    }

    func sendText(_ text: String) throws {
        try sendFrame(opcode: 0x01, payload: Data(text.utf8))
    }

    func sendBinary(_ data: Data) throws {
        try sendFrame(opcode: 0x02, payload: data)
    }

    enum InboundFrame {
        case text(String)
        case binary(Data)
        case close
    }

    /// Read the next text or binary data frame (control frames are handled internally).
    func readFrame(timeoutMs: Int, maxPayload: Int) -> InboundFrame? {
        let deadline = timeoutMs > 0
            ? Date().addingTimeInterval(Double(timeoutMs) / 1000.0)
            : Date.distantFuture
        while Date() < deadline {
            if closed { return nil }
            if let frame = tryParseFrame(maxPayload: maxPayload) {
                switch frame {
                case .text(let s): return .text(s)
                case .binary(let d): return .binary(d)
                case .close: return .close
                case .continueReading: continue
                }
            }
            let remaining = deadline.timeIntervalSinceNow
            if remaining <= 0 { return nil }
            let sliceMs = timeoutMs > 0 ? min(500, Int(remaining * 1000)) : 500
            if !readMore(timeoutMs: max(1, sliceMs)) {
                if buffer.isEmpty { return nil }
            }
        }
        return nil
    }

    private func sendFrame(opcode: UInt8, payload: Data) throws {
        let len = payload.count
        var header = Data()
        header.append(0x80 | opcode)
        if len < 126 {
            header.append(UInt8(len))
        } else if len <= 0xFFFF {
            header.append(126)
            header.append(UInt8((len >> 8) & 0xff))
            header.append(UInt8(len & 0xff))
        } else {
            header.append(127)
            var n = UInt64(len)
            var bytes = [UInt8](repeating: 0, count: 8)
            for i in (0..<8).reversed() {
                bytes[i] = UInt8(n & 0xff)
                n >>= 8
            }
            header.append(contentsOf: bytes)
        }
        writeLock.lock()
        defer { writeLock.unlock() }
        guard writeRaw(header), writeRaw(payload) else {
            throw NSError(domain: "PocketWs", code: 2, userInfo: [NSLocalizedDescriptionKey: "write failed"])
        }
    }

    /// timeoutMs 0 = wait indefinitely (capped per-read).
    func readTextFrame(timeoutMs: Int, maxPayload: Int) -> String? {
        let deadline = timeoutMs > 0
            ? Date().addingTimeInterval(Double(timeoutMs) / 1000.0)
            : Date.distantFuture
        while Date() < deadline {
            if closed { return nil }
            if let frame = tryParseFrame(maxPayload: maxPayload) {
                switch frame {
                case .text(let s): return s
                case .binary: return nil
                case .close: return nil
                case .continueReading: continue
                }
            }
            let remaining = deadline.timeIntervalSinceNow
            if remaining <= 0 { return nil }
            let sliceMs = timeoutMs > 0 ? min(500, Int(remaining * 1000)) : 500
            if !readMore(timeoutMs: max(1, sliceMs)) {
                if buffer.isEmpty { return nil }
            }
        }
        return nil
    }

    func close() {
        writeLock.lock()
        _ = writeRaw(Data([0x88, 0x00]))
        writeLock.unlock()
        closed = true
        connection.cancel()
    }

    private enum Parsed {
        case text(String)
        case binary(Data)
        case close
        case continueReading
    }

    private func tryParseFrame(maxPayload: Int) -> Parsed? {
        bufferLock.lock()
        defer { bufferLock.unlock() }
        guard buffer.count >= 2 else { return nil }
        let b0 = buffer[0]
        let b1 = buffer[1]
        let opcode = b0 & 0x0f
        let masked = (b1 & 0x80) != 0
        var payloadLen = Int(b1 & 0x7f)
        var offset = 2
        if payloadLen == 126 {
            guard buffer.count >= 4 else { return nil }
            payloadLen = (Int(buffer[2]) << 8) | Int(buffer[3])
            offset = 4
        } else if payloadLen == 127 {
            guard buffer.count >= 10 else { return nil }
            var value: UInt64 = 0
            for i in 0..<8 {
                value = (value << 8) | UInt64(buffer[2 + i])
            }
            if value > UInt64(Int.max) { return .close }
            payloadLen = Int(value)
            offset = 10
        }
        if payloadLen > maxPayload + 1024 {
            closed = true
            return .close
        }
        let maskLen = masked ? 4 : 0
        let total = offset + maskLen + payloadLen
        guard buffer.count >= total else { return nil }

        var payload = Data(buffer.subdata(in: (offset + maskLen)..<total))
        if masked {
            let mask = buffer.subdata(in: offset..<(offset + 4))
            for i in 0..<payload.count {
                payload[i] ^= mask[i % 4]
            }
        }
        buffer.removeSubrange(0..<total)

        switch opcode {
        case 0x1:
            return .text(String(data: payload, encoding: .utf8) ?? "")
        case 0x2:
            return .binary(payload)
        case 0x8:
            return .close
        case 0x9:
            // pong
            writeLock.lock()
            var hdr = Data([0x8a, UInt8(payload.count)])
            _ = writeRaw(hdr)
            _ = writeRaw(payload)
            writeLock.unlock()
            return .continueReading
        default:
            return .continueReading
        }
    }

    private func readUntilHTTPHeaderEnd(timeoutMs: Int) -> String? {
        let deadline = Date().addingTimeInterval(Double(timeoutMs) / 1000.0)
        while Date() < deadline {
            bufferLock.lock()
            if let range = buffer.range(of: Data([0x0d, 0x0a, 0x0d, 0x0a])) {
                let headerData = buffer.subdata(in: buffer.startIndex..<range.upperBound)
                buffer.removeSubrange(buffer.startIndex..<range.upperBound)
                bufferLock.unlock()
                return String(data: headerData, encoding: .utf8)
            }
            if buffer.count > 8192 {
                bufferLock.unlock()
                return nil
            }
            bufferLock.unlock()
            let remaining = deadline.timeIntervalSinceNow
            if remaining <= 0 { return nil }
            if !readMore(timeoutMs: min(500, Int(remaining * 1000))) {
                return nil
            }
        }
        return nil
    }

    private func readMore(timeoutMs: Int) -> Bool {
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

    private func writeRaw(_ data: Data) -> Bool {
        let sem = DispatchSemaphore(value: 0)
        var ok = false
        connection.send(content: data, completion: .contentProcessed { error in
            ok = (error == nil)
            sem.signal()
        })
        _ = sem.wait(timeout: .now() + 8)
        return ok
    }

    private static func acceptKey(_ key: String) -> String {
        let guid = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
        let combined = Data((key + guid).utf8)
        let digest = Insecure.SHA1.hash(data: combined)
        return Data(digest).base64EncodedString()
    }
}
