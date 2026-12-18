import XCTest
@testable import SepzokStoreCore

final class EmuDevSessionTests: XCTestCase {
  private let jwt = "eyJhbGciOiJub25lIn0.e30.x"
  private var refresh: String {
    String(repeating: "R", count: EmuDevSession.durableRefreshMinLength)
  }

  func testParseSessionKeepsJwtAndOptionalRefresh() {
    let both = EmuDevSession.parseSessionFile(
      #"{"sessionToken":"\#(jwt)","refreshToken":"\#(refresh)"}"#
    )
    XCTAssertEqual(both?.sessionToken, jwt)
    XCTAssertEqual(both?.refreshToken, refresh)
    let accessOnly = EmuDevSession.parseSessionFile(#"{"sessionToken":"\#(jwt)"}"#)
    XCTAssertEqual(accessOnly?.sessionToken, jwt)
    XCTAssertNil(accessOnly?.refreshToken)
    XCTAssertNil(EmuDevSession.parseSessionFile(#"{"sessionToken":"e2e-mock-session"}"#))
  }

  func testReadSessionDisabledWhenNotEnabled() throws {
    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("emu-sess-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let file = dir.appendingPathComponent(EmuDevSession.sessionFileName)
    try #"{"sessionToken":"\#(jwt)"}"#.write(to: file, atomically: true, encoding: .utf8)
    let disabled = EmuDevSession.readSession(fileURL: file, enabled: false)
    XCTAssertEqual((disabled["body"] as? [String: Any])?["error"] as? String, "disabled")
    let ok = EmuDevSession.readSession(fileURL: file, enabled: true)
    XCTAssertEqual(ok["ok"] as? Bool, true)
    XCTAssertEqual((ok["body"] as? [String: Any])?["sessionToken"] as? String, jwt)
  }

  func testReadLlmDisabledAndParsesFile() throws {
    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("emu-llm-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let file = dir.appendingPathComponent(EmuDevSession.llmFileName)
    let raw =
      #"{"apiKey":"sk-test-key-not-real-000000","baseUrl":"https://api.deepseek.com/v1/","model":"deepseek-v4-flash"}"#
    try raw.write(to: file, atomically: true, encoding: .utf8)
    XCTAssertEqual(
      (EmuDevSession.readLlm(fileURL: file, enabled: false)["body"] as? [String: Any])?["error"]
        as? String,
      "disabled"
    )
    let ok = EmuDevSession.readLlm(fileURL: file, enabled: true)
    XCTAssertEqual(ok["ok"] as? Bool, true)
    let body = ok["body"] as? [String: Any]
    XCTAssertEqual(body?["apiKey"] as? String, "sk-test-key-not-real-000000")
    XCTAssertEqual(body?["baseUrl"] as? String, "https://api.deepseek.com/v1")
    XCTAssertNil(EmuDevSession.parseLlmFile(#"{"apiKey":"your-key-here","baseUrl":"https://x"}"#))
  }

  func testClearSessionOnlyWhenEnabled() throws {
    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("emu-clear-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let file = dir.appendingPathComponent(EmuDevSession.sessionFileName)
    _ = EmuDevSession.writeSession(
      fileURL: file,
      enabled: true,
      sessionToken: jwt,
      refreshToken: refresh
    )
    XCTAssertTrue(FileManager.default.fileExists(atPath: file.path))
    _ = EmuDevSession.clearSession(fileURL: file, enabled: false)
    XCTAssertTrue(FileManager.default.fileExists(atPath: file.path))
    _ = EmuDevSession.clearSession(fileURL: file, enabled: true)
    XCTAssertFalse(FileManager.default.fileExists(atPath: file.path))
  }
}
