import AVFoundation
import Foundation
import SepzokStoreCore

/// Mic capture for sepzok.speech on macOS (16 kHz WAV + live probe / L4 stream).
public final class SpeechRecordCore {
  private let lock = NSLock()
  private var session: Session?
  private static let targetRate = 16_000
  private static let maxSeconds = 60
  private static let lengths = SpeechRecordProbeMath.lengths
  private static let barCounts = SpeechRecordProbeMath.barCounts
  private static let hopMsAllow = SpeechRecordProbeMath.hopMsAllow

  /// Push L4 stream chunks into the host SPA (`sepzok-speech-record-chunk`).
  public var onChunk: (([String: Any]) -> Void)?

  public init() {}

  public func rpc(method: String, bodyJson: String?) -> String {
    do {
      let body = ShellRpc.parseBody(bodyJson)
      switch method {
      case "available":
        return ShellRpc.ok([
          "available": true,
          "sampleRate": Self.targetRate,
          "maxSeconds": Self.maxSeconds,
        ])
      case "start":
        return ShellRpc.ok(try start())
      case "stop":
        return ShellRpc.ok(try stop(sessionId: body["sessionId"] as? String ?? ""))
      case "cancel":
        return ShellRpc.ok(cancel(sessionId: body["sessionId"] as? String ?? ""))
      case "snapshot":
        return ShellRpc.ok(
          try snapshot(
            sessionId: body["sessionId"] as? String ?? "",
            sinceByte: Self.intField(body, "sinceByte", default: -1),
            maxBytes: Self.intField(body, "maxBytes", default: 16_000)
          )
        )
      case "level":
        return ShellRpc.ok(try level(sessionId: body["sessionId"] as? String ?? ""))
      case "probe":
        return ShellRpc.ok(try probe(body))
      case "subscribe":
        return ShellRpc.ok(try subscribe(body))
      case "unsubscribe":
        return ShellRpc.ok(unsubscribe(sessionId: body["sessionId"] as? String ?? ""))
      default:
        return ShellRpc.err(400, "未知语音采集方法：\(method)", code: "unknown_method")
      }
    } catch let e as SpeechError {
      return ShellRpc.err(e.status, e.message, code: e.code)
    } catch {
      return ShellRpc.err(500, "麦克风服务异常，请稍后再试", code: "speech_record_internal_error")
    }
  }

  public func shutdown() {
    lock.lock()
    session?.release()
    session = nil
    lock.unlock()
  }

  private func start() throws -> [String: Any] {
    try ensureMicPermission()

    let engine = AVAudioEngine()
    let input = engine.inputNode
    let format = input.inputFormat(forBus: 0)
    if format.sampleRate <= 0 || format.channelCount <= 0 {
      throw SpeechError(500, "无法打开麦克风", "mic_busy")
    }

    lock.lock()
    session?.release()
    let sess = Session(sampleRate: format.sampleRate)
    session = sess
    lock.unlock()

    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak sess] buffer, _ in
      sess?.append(buffer)
    }
    do {
      try engine.start()
    } catch {
      input.removeTap(onBus: 0)
      lock.lock()
      session = nil
      lock.unlock()
      throw SpeechError(500, "无法打开麦克风", "mic_busy")
    }
    sess.engine = engine
    return [
      "sessionId": sess.id,
      "sampleRate": Self.targetRate,
      "maxSeconds": Self.maxSeconds,
    ]
  }

  private func ensureMicPermission() throws {
    switch AVCaptureDevice.authorizationStatus(for: .audio) {
    case .authorized:
      return
    case .notDetermined:
      let sem = DispatchSemaphore(value: 0)
      var granted = false
      AVCaptureDevice.requestAccess(for: .audio) { ok in
        granted = ok
        sem.signal()
      }
      _ = sem.wait(timeout: .now() + 30)
      if !granted {
        throw SpeechError(403, "需允许使用麦克风", "mic_permission")
      }
    case .denied, .restricted:
      throw SpeechError(403, "需允许使用麦克风", "mic_permission")
    @unknown default:
      throw SpeechError(403, "需允许使用麦克风", "mic_permission")
    }
  }

  private func currentSession(_ sessionId: String) throws -> Session {
    lock.lock()
    defer { lock.unlock() }
    guard let current = session,
          sessionId.isEmpty || current.id == sessionId
    else {
      throw SpeechError(400, "没有进行中的录音", "no_session")
    }
    return current
  }

  private func takeSession(_ sessionId: String) throws -> Session {
    lock.lock()
    defer { lock.unlock() }
    guard let current = session,
          sessionId.isEmpty || current.id == sessionId
    else {
      throw SpeechError(400, "没有进行中的录音", "no_session")
    }
    session = nil
    return current
  }

  private func stop(sessionId: String) throws -> [String: Any] {
    let sess = try takeSession(sessionId)
    sess.stopCapture()
    let pcm = sess.pcmCopy()
    sess.release()
    if pcm.isEmpty { throw SpeechError(400, "没有录到声音", "empty") }
    let wav = Self.wavFromPcm16(Self.resampleTo16k(pcm, from: sess.sampleRate))
    return [
      "audioBase64": wav.base64EncodedString(),
      "format": "wav",
      "sampleRate": Self.targetRate,
      "pcmBytes": wav.count - 44,
    ]
  }

  private static func intField(_ body: [String: Any], _ key: String, default fallback: Int) -> Int {
    if let n = body[key] as? Int { return n }
    if let n = body[key] as? NSNumber { return n.intValue }
    if let n = body[key] as? Double { return Int(n) }
    return fallback
  }

  private func snapshot(sessionId: String, sinceByte: Int = -1, maxBytes: Int = 16_000) throws -> [String: Any] {
    let sess = try currentSession(sessionId)
    let pcm = sess.pcmCopy()
    if sinceByte >= 0 {
      let start = min(max(0, sinceByte), pcm.count)
      let take = min(max(1, maxBytes), 16_000)
      let end = min(pcm.count, start + take)
      let slice = pcm.subdata(in: start..<end)
      return [
        "chunk": true,
        "format": "pcm_s16le",
        "pcmBase64": slice.base64EncodedString(),
        "nextByte": end,
        "sampleRate": Self.targetRate,
        "pcmBytes": slice.count,
      ]
    }
    if pcm.isEmpty {
      return [
        "audioBase64": "",
        "format": "wav",
        "sampleRate": Self.targetRate,
        "pcmBytes": 0,
      ]
    }
    let wav = Self.wavFromPcm16(Self.resampleTo16k(pcm, from: sess.sampleRate))
    return [
      "audioBase64": wav.base64EncodedString(),
      "format": "wav",
      "sampleRate": Self.targetRate,
      "pcmBytes": wav.count - 44,
    ]
  }

  private func level(sessionId: String) throws -> [String: Any] {
    let sess = try currentSession(sessionId)
    let pcm = sess.pcmCopy()
    let window = max(1, Int(sess.sampleRate * 0.08))
    return ["rms": Self.recentRms(pcm, window: window)]
  }

  private func probe(_ body: [String: Any]) throws -> [String: Any] {
    let sessionId = body["sessionId"] as? String ?? ""
    let detail = (body["detail"] as? String ?? "rms").trimmingCharacters(in: .whitespaces)
    let detailKey = detail.isEmpty ? "rms" : detail
    guard detailKey == "rms" || detailKey == "bars" || detailKey == "samples" else {
      throw SpeechError(400, "未知 probe detail：\(detailKey)", "bad_request")
    }
    let length = SpeechRecordProbeMath.clamp(Self.intParam(body, "length", 1024), Self.lengths, 1024)
    let barCount = SpeechRecordProbeMath.clamp(
      Self.intParam(body, "barCount", 32),
      Self.barCounts,
      32
    )
    let sess = try currentSession(sessionId)
    let pcm = sess.pcmCopy()
    let rate = Int(sess.sampleRate.rounded())
    switch detailKey {
    case "rms":
      let window = max(1, Int(sess.sampleRate * 0.08))
      return ["sampleRate": rate, "detail": "rms", "rms": Self.recentRms(pcm, window: window)]
    case "bars":
      let windowSamples = max(barCount * 8, Int(sess.sampleRate * 0.2))
      let bars = Self.peakBars(pcm, barCount: barCount, windowSamples: windowSamples)
      return ["sampleRate": rate, "detail": "bars", "bars": bars, "barCount": bars.count]
    default:
      let samples = Self.floatWindow(pcm, length: length)
      return ["sampleRate": rate, "detail": "samples", "samples": samples, "length": samples.count]
    }
  }

  private func subscribe(_ body: [String: Any]) throws -> [String: Any] {
    let sessionId = body["sessionId"] as? String ?? ""
    let hopMs = SpeechRecordProbeMath.clamp(
      Self.intParam(body, "hopMs", 40),
      Self.hopMsAllow,
      40
    )
    let formatRaw = (body["format"] as? String ?? "pcm_s16le_b64").trimmingCharacters(in: .whitespaces)
    let format: String
    switch formatRaw {
    case "", "pcm_s16le_b64": format = "pcm_s16le_b64"
    case "f32": format = "f32"
    default: throw SpeechError(400, "未知 stream format：\(formatRaw)", "bad_request")
    }
    lock.lock()
    defer { lock.unlock() }
    guard let current = session, sessionId.isEmpty || current.id == sessionId else {
      throw SpeechError(400, "没有进行中的录音", "no_session")
    }
    if current.streamActive {
      throw SpeechError(400, "录音流已有订阅，请先退订", "stream_busy")
    }
    current.startStream(hopMs: hopMs, format: format) { [weak self] event in
      self?.onChunk?(event)
    }
    return ["subscribed": true, "hopMs": hopMs, "format": format]
  }

  private func unsubscribe(sessionId: String) -> [String: Any] {
    lock.lock()
    defer { lock.unlock() }
    guard let current = session else { return ["unsubscribed": false] }
    if !sessionId.isEmpty && current.id != sessionId {
      return ["unsubscribed": false]
    }
    let had = current.streamActive
    current.stopStream()
    return ["unsubscribed": had]
  }

  private func cancel(sessionId: String) -> [String: Any] {
    lock.lock()
    defer { lock.unlock() }
    guard let current = session else { return ["cancelled": true] }
    if !sessionId.isEmpty && current.id != sessionId {
      return ["cancelled": false]
    }
    session = nil
    current.release()
    return ["cancelled": true]
  }

  private static func intParam(_ body: [String: Any], _ key: String, _ fallback: Int) -> Int {
    if let n = body[key] as? Int { return n }
    if let n = body[key] as? Double { return Int(n) }
    if let s = body[key] as? String, let n = Int(s) { return n }
    return fallback
  }

  private static func peakBars(_ pcm: Data, barCount: Int, windowSamples: Int) -> [Double] {
    let samples = pcm.count / 2
    var bars = Array(repeating: 0.0, count: max(1, barCount))
    if samples == 0 { return bars }
    let take = min(samples, max(1, windowSamples))
    let start = samples - take
    pcm.withUnsafeBytes { raw in
      let src = raw.bindMemory(to: Int16.self)
      let count = bars.count
      for b in 0..<count {
        let a = start + (b * take) / count
        let e = start + ((b + 1) * take) / count
        var peak = 0.0
        for i in a..<e {
          let s = abs(Double(src[i]) / 32768.0)
          if s > peak { peak = s }
        }
        bars[b] = min(1.0, peak)
      }
    }
    return bars
  }

  private static func floatWindow(_ pcm: Data, length: Int) -> [Double] {
    let samples = pcm.count / 2
    var out = Array(repeating: 0.0, count: max(0, length))
    if out.isEmpty || samples == 0 { return out }
    let take = min(length, samples)
    let start = samples - take
    pcm.withUnsafeBytes { raw in
      let src = raw.bindMemory(to: Int16.self)
      for i in 0..<take {
        out[length - take + i] = max(-1.0, min(1.0, Double(src[start + i]) / 32768.0))
      }
    }
    return out
  }

  private static func resampleTo16k(_ pcm: Data, from rate: Double) -> Data {
    if abs(rate - Double(targetRate)) < 1 { return pcm }
    let srcCount = pcm.count / 2
    if srcCount <= 1 { return pcm }
    let dstCount = max(1, Int((Double(srcCount) * Double(targetRate) / rate).rounded()))
    var out = Data(count: dstCount * 2)
    pcm.withUnsafeBytes { srcRaw in
      out.withUnsafeMutableBytes { dstRaw in
        let src = srcRaw.bindMemory(to: Int16.self)
        let dst = dstRaw.bindMemory(to: Int16.self)
        for i in 0..<dstCount {
          let srcIndex = min(srcCount - 1, Int(Double(i) * rate / Double(targetRate)))
          dst[i] = src[srcIndex]
        }
      }
    }
    return out
  }

  private static func wavFromPcm16(_ pcm: Data) -> Data {
    var header = Data()
    func put(_ s: String) { header.append(contentsOf: s.utf8) }
    func put32(_ v: UInt32) {
      var le = v.littleEndian
      header.append(Data(bytes: &le, count: 4))
    }
    func put16(_ v: UInt16) {
      var le = v.littleEndian
      header.append(Data(bytes: &le, count: 2))
    }
    put("RIFF")
    put32(UInt32(36 + pcm.count))
    put("WAVE")
    put("fmt ")
    put32(16)
    put16(1)
    put16(1)
    put32(UInt32(targetRate))
    put32(UInt32(targetRate * 2))
    put16(2)
    put16(16)
    put("data")
    put32(UInt32(pcm.count))
    var out = header
    out.append(pcm)
    return out
  }

  private static func recentRms(_ pcm: Data, window: Int) -> Double {
    let samples = pcm.count / 2
    if samples == 0 { return 0 }
    let start = max(0, samples - window)
    var sum = 0.0
    pcm.withUnsafeBytes { raw in
      let src = raw.bindMemory(to: Int16.self)
      for i in start..<samples {
        let v = Double(src[i]) / 32768.0
        sum += v * v
      }
    }
    return sqrt(sum / Double(samples - start))
  }

  private final class Session {
    let id = UUID().uuidString
    let sampleRate: Double
    var engine: AVAudioEngine?
    private let pcmLock = NSLock()
    private var pcm = Data()
    private let maxBytes: Int
    private(set) var streamActive = false
    private var streamHopMs = 40
    private var streamFormat = "pcm_s16le_b64"
    private var streamSink: (([String: Any]) -> Void)?
    private var streamSeq = 0
    private var streamDropped = 0
    private var streamPending = Data()

    init(sampleRate: Double) {
      self.sampleRate = sampleRate
      maxBytes = Int(sampleRate) * 2 * SpeechRecordCore.maxSeconds
    }

    func append(_ buffer: AVAudioPCMBuffer) {
      let count = Int(buffer.frameLength)
      guard count > 0 else { return }
      var chunk = Data(count: count * 2)
      if let channel = buffer.floatChannelData?[0] {
        chunk.withUnsafeMutableBytes { raw in
          let dst = raw.bindMemory(to: Int16.self)
          for i in 0..<count {
            let s = max(-1.0, min(1.0, Double(channel[i])))
            dst[i] = Int16(s * 32767.0)
          }
        }
      } else if let channel = buffer.int16ChannelData?[0] {
        chunk.withUnsafeMutableBytes { raw in
          let dst = raw.bindMemory(to: Int16.self)
          for i in 0..<count {
            dst[i] = channel[i]
          }
        }
      } else {
        return
      }
      pcmLock.lock()
      if pcm.count < maxBytes {
        let room = maxBytes - pcm.count
        if chunk.count > room {
          pcm.append(chunk.prefix(room))
        } else {
          pcm.append(chunk)
        }
      }
      pcmLock.unlock()
      maybeEmitStream(chunk)
    }

    func startStream(hopMs: Int, format: String, sink: @escaping ([String: Any]) -> Void) {
      pcmLock.lock()
      streamHopMs = hopMs
      streamFormat = format
      streamSink = sink
      streamSeq = 0
      streamDropped = 0
      streamPending = Data()
      streamActive = true
      pcmLock.unlock()
    }

    func stopStream() {
      pcmLock.lock()
      streamActive = false
      streamSink = nil
      streamPending = Data()
      pcmLock.unlock()
    }

    private func maybeEmitStream(_ chunk: Data) {
      pcmLock.lock()
      guard streamActive, let sink = streamSink else {
        pcmLock.unlock()
        return
      }
      let need = max(1, Int((sampleRate * Double(streamHopMs) / 1000.0).rounded())) * 2
      streamPending.append(chunk)
      while streamPending.count >= need {
        let piece = streamPending.prefix(need)
        streamPending.removeFirst(need)
        streamSeq += 1
        if streamPending.count >= need {
          streamDropped += 1
          continue
        }
        var event: [String: Any] = [
          "sessionId": id,
          "sampleRate": Int(sampleRate.rounded()),
          "hopMs": streamHopMs,
          "format": streamFormat,
          "seq": streamSeq,
          "dropped": streamDropped,
        ]
        if streamFormat == "f32" {
          event["samples"] = SpeechRecordCore.floatWindow(Data(piece), length: need / 2)
        } else {
          event["pcmBase64"] = Data(piece).base64EncodedString()
        }
        pcmLock.unlock()
        sink(event)
        pcmLock.lock()
        guard streamActive, streamSink != nil else { break }
      }
      pcmLock.unlock()
    }

    func pcmCopy() -> Data {
      pcmLock.lock()
      defer { pcmLock.unlock() }
      return pcm
    }

    func stopCapture() {
      stopStream()
      engine?.inputNode.removeTap(onBus: 0)
      engine?.stop()
    }

    func release() {
      stopCapture()
      engine = nil
    }
  }

  private struct SpeechError: Error {
    let status: Int
    let message: String
    let code: String
    init(_ status: Int, _ message: String, _ code: String) {
      self.status = status
      self.message = message
      self.code = code
    }
  }
}
