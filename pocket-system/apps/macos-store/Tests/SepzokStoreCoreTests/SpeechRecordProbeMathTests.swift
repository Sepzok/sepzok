import XCTest
@testable import SepzokStoreCore

final class SpeechRecordProbeMathTests: XCTestCase {
  func testClampToAllowlist() {
    XCTAssertEqual(
      SpeechRecordProbeMath.clamp(1000, SpeechRecordProbeMath.lengths, 1024),
      1024
    )
    XCTAssertEqual(
      SpeechRecordProbeMath.clamp(300, SpeechRecordProbeMath.lengths, 1024),
      256
    )
    XCTAssertEqual(
      SpeechRecordProbeMath.clamp(50, SpeechRecordProbeMath.barCounts, 32),
      64
    )
    XCTAssertEqual(
      SpeechRecordProbeMath.clamp(25, SpeechRecordProbeMath.hopMsAllow, 40),
      20
    )
  }

  func testSamplesPerHop() {
    XCTAssertEqual(SpeechRecordProbeMath.samplesPerHop(sampleRate: 16_000, hopMs: 40), 640)
    XCTAssertEqual(SpeechRecordProbeMath.samplesPerHop(sampleRate: 16_000, hopMs: 20), 320)
  }

  func testBackpressureDropsIntermediateHops() {
    let hop = SpeechRecordProbeMath.samplesPerHop(sampleRate: 16_000, hopMs: 40)
    let row = SpeechRecordProbeMath.drainStreamHops(pendingSamples: hop * 3, hopSamples: hop)
    XCTAssertEqual(row.emitted, 1)
    XCTAssertEqual(row.dropped, 2)
    XCTAssertEqual(row.remaining, 0)
  }
}
