import XCTest
@testable import SepzokStoreCore

/// W1-3: device-state routes reject a missing host token before any effect,
/// and scheme responses are limited to the host page origin.
final class HostAssetBridgeGateTests: XCTestCase {
  func testMissingTokenIsRejected() {
    XCTAssertFalse(HostAssetBridgeGate.accepted(token: nil, expected: "secret"))
    XCTAssertFalse(HostAssetBridgeGate.accepted(token: "", expected: "secret"))
    XCTAssertFalse(HostAssetBridgeGate.accepted(token: "other", expected: "secret"))
    XCTAssertTrue(HostAssetBridgeGate.accepted(token: "secret", expected: "secret"))
    XCTAssertEqual(
      HostAssetBridgeGate.presentedToken(bodyToken: nil, headerToken: "secret"),
      "secret"
    )
    XCTAssertNil(HostAssetBridgeGate.presentedToken(bodyToken: "", headerToken: ""))
  }

  func testMacRoutesCheckTokenBeforeEffect() throws {
    let src = try load("macos-store/Sources/SepzokStore/AssetSchemeHandler.swift")
    assertTokenBeforeEffect(src, route: "memoryInfo", effect: "MemoryInfoCore")
    assertTokenBeforeEffect(src, route: "peekLastCrash", effect: "NativeCrashLog.peek")
    assertTokenBeforeEffect(src, route: "peekCrashRing", effect: "NativeCrashLog.peekRing")
    assertTokenBeforeEffect(src, route: "consumeLastCrash", effect: "NativeCrashLog.consume")
    assertTokenBeforeEffect(src, route: "consumeCrashRing", effect: "NativeCrashLog.consumeRing")
    assertTokenBeforeEffect(src, route: "noteJsCrash", effect: "NativeCrashLog.noteJsCrash")
    assertTokenBeforeEffect(src, route: "notifyHostFirstPaint", effect: "acked")
    assertTokenBeforeEffect(src, route: "exitApp", effect: "NSApp.terminate")
    assertFunction(src, name: "handleShareOutbound", effect: "NSPasteboard")
    assertDelivery(src, check: "HostAssetBridgeGate.accepted(", read: "DeliveryCache.resolve(")
    assertHostOrigin(src)
    let rpc = functionSlice(src, name: "func routeRpc")
    assertEveryRouteGated(
      file: src,
      region: rpc,
      pattern: #"(?m)^[ ]*case "([A-Za-z][A-Za-z0-9]*)""#
    )
  }

  func testIosRoutesCheckTokenBeforeEffect() throws {
    let src = try load("ios-shell/Sepzok/Shell/AssetSchemeHandler.swift")
    assertFunction(src, name: "handleShareOutbound", effect: "shareOutbound(json")
    assertFunction(src, name: "handleConsumeSharePayload", effect: "pendingSharePayload")
    assertIosRoute(src, path: "/__sepzok/isShortcutPinned", effect: "pinned")
    assertFunction(src, name: "handlePinShortcut", effect: "pinShortcut(appId")
    assertIosRoute(src, path: "/__sepzok/memoryInfo", effect: "MemoryInfoCore")
    assertIosRoute(src, path: "/__sepzok/peekLastCrash", effect: "NativeCrashLog.peek")
    assertIosRoute(src, path: "/__sepzok/peekCrashRing", effect: "NativeCrashLog.peekRing")
    assertIosRoute(src, path: "/__sepzok/consumeLastCrash", effect: "NativeCrashLog.consume")
    assertIosRoute(src, path: "/__sepzok/consumeCrashRing", effect: "NativeCrashLog.consumeRing")
    assertIosRoute(src, path: "/__sepzok/noteJsCrash", effect: "NativeCrashLog.noteJsCrash")
    assertIosRoute(src, path: "/__sepzok/notifyHostFirstPaint", effect: "acked")
    assertDelivery(src, check: "validHostBridgeToken(", read: "ShellPeerSlots.delivery?(id)")
    assertHostOrigin(src)
    assertEveryRouteGated(
      file: src,
      region: src,
      pattern: #"path == "/__sepzok/([A-Za-z][A-Za-z0-9]*)""#
    )
  }

  private func assertTokenBeforeEffect(_ src: String, route: String, effect: String) {
    let slice = switchCase(src, route)
    let gate = slice.range(of: "acceptHostToken(")
    let hit = slice.range(of: effect)
    XCTAssertNotNil(gate, "\(route) missing acceptHostToken")
    XCTAssertNotNil(hit, "\(route) missing \(effect)")
    if let gate, let hit {
      XCTAssertLessThan(gate.lowerBound, hit.lowerBound, "\(route) effect runs before the token check")
    }
  }

  private func assertFunction(_ src: String, name: String, effect: String) {
    guard let start = src.range(of: "func \(name)") else {
      XCTFail("\(name) missing")
      return
    }
    let rest = src[start.upperBound...]
    let end = rest.range(of: "\n    private func ")
      ?? rest.range(of: "\n  private func ")
      ?? rest.range(of: "\n    func ")
    let slice = end.map { String(rest[..<$0.lowerBound]) } ?? String(rest.prefix(900))
    let gate = slice.range(of: "acceptHostToken(")
    let hit = slice.range(of: effect)
    XCTAssertNotNil(gate, "\(name) missing acceptHostToken")
    XCTAssertNotNil(hit, "\(name) missing \(effect)")
    if let gate, let hit {
      XCTAssertLessThan(gate.lowerBound, hit.lowerBound, "\(name) effect runs before the token check")
    }
  }

  private func assertIosRoute(_ src: String, path: String, effect: String) {
    let slice = iosBranch(src, path: path)
    let gate = slice.range(of: "acceptHostToken(")
    let hit = slice.range(of: effect)
    XCTAssertNotNil(gate, "\(path) missing acceptHostToken")
    XCTAssertNotNil(hit, "\(path) missing \(effect)")
    if let gate, let hit {
      XCTAssertLessThan(gate.lowerBound, hit.lowerBound, "\(path) effect runs before the token check")
    }
  }

  private func assertDelivery(_ src: String, check: String, read: String) {
    guard let start = src.range(of: "func serveDelivery") else {
      XCTFail("serveDelivery missing")
      return
    }
    let rest = src[start.lowerBound...]
    let end = rest.range(of: "\n  func ") ?? rest.range(of: "\n    func ")
    let slice = end.map { String(rest[..<$0.lowerBound]) } ?? String(rest.prefix(800))
    guard let checkRange = slice.range(of: check),
          let denial = slice.range(of: "respondError(urlSchemeTask, status: 403"),
          let readRange = slice.range(of: read) else {
      XCTFail("delivery requires the platform token check, HTTP 403 denial, and file lookup")
      return
    }
    XCTAssertLessThan(checkRange.lowerBound, denial.lowerBound)
    XCTAssertLessThan(denial.lowerBound, readRange.lowerBound)
    if denial.upperBound < readRange.lowerBound {
      XCTAssertTrue(slice[denial.upperBound..<readRange.lowerBound].contains("return"),
                    "delivery must stop after rejecting the request")
    }
  }

  private func assertHostOrigin(_ src: String) {
    XCTAssertFalse(
      src.contains("\"Access-Control-Allow-Origin\": \"*\""),
      "scheme responses still allow every origin"
    )
    XCTAssertTrue(src.contains("hostPageOrigin"), "missing host page origin")
    XCTAssertTrue(
      src.contains("if validHostBridgeToken(token)")
        || src.contains("HostAssetBridgeGate.accepted"),
      "token helper does not compare the presented token"
    )
  }

  private func switchCase(_ src: String, _ route: String) -> String {
    guard let start = src.range(of: "case \"\(route)\":") else { return "" }
    let rest = src[start.upperBound...]
    if let next = rest.range(of: "\n    case ") {
      return String(rest[..<next.lowerBound])
    }
    return String(rest.prefix(500))
  }

  private func iosBranch(_ src: String, path: String) -> String {
    guard let start = src.range(of: "path == \"\(path)\"") else { return "" }
    let rest = src[start.upperBound...]
    if let next = rest.range(of: "\n        if method ==") {
      return String(rest[..<next.lowerBound])
    }
    return String(rest.prefix(600))
  }

  /// Routes that only report appearance or whether pinning exists.
  /// A new device-state route must check the host token or this fails.
  private let openRoutes: Set<String> = ["systemColorScheme", "canPinShortcut"]

  private func functionSlice(_ src: String, name: String) -> String {
    guard let start = src.range(of: name) else { return "" }
    let rest = src[start.upperBound...]
    let markers = ["\n  private func ", "\n    private func "]
    var end = rest.endIndex
    for marker in markers {
      if let hit = rest.range(of: marker), hit.lowerBound < end {
        end = hit.lowerBound
      }
    }
    let bounded = rest[..<end]
    if bounded.count > 6000 { return String(bounded.prefix(6000)) }
    return String(bounded)
  }

  private func routeChecksToken(file: String, slice: String) -> Bool {
    if slice.contains("acceptHostToken(")
      || slice.contains("validHostBridgeToken(")
      || slice.contains("HostAssetBridgeGate.accepted(")
      || slice.contains("handleTokenRpc(") {
      return true
    }
    guard let call = slice.range(of: "handle") else { return false }
    let tail = slice[call.lowerBound...]
    guard let paren = tail.range(of: "(") else { return false }
    let name = String(tail[..<paren.lowerBound])
    let body = functionSlice(file, name: "func \(name)")
    return body.contains("validHostBridgeToken(")
      || body.contains("acceptHostToken(")
      || body.contains("HostAssetBridgeGate.accepted(")
  }

  private func assertEveryRouteGated(file: String, region: String, pattern: String) {
    let expr = try! NSRegularExpression(pattern: pattern)
    let ns = region as NSString
    let matches = expr.matches(in: region, range: NSRange(location: 0, length: ns.length))
    let tokenRpc = functionSlice(file, name: "func handleTokenRpc")
    if !tokenRpc.isEmpty {
      XCTAssertTrue(
        tokenRpc.contains("validHostBridgeToken("),
        "handleTokenRpc no longer compares the host token"
      )
    }
    for (index, match) in matches.enumerated() {
      let name = ns.substring(with: match.range(at: 1))
      if openRoutes.contains(name) { continue }
      let start = match.range.location
      let end = index + 1 < matches.count
        ? matches[index + 1].range.location
        : min(ns.length, start + 900)
      let slice = ns.substring(with: NSRange(location: start, length: end - start))
      XCTAssertTrue(routeChecksToken(file: file, slice: slice), "\(name) does not check the host token")
    }
    XCTAssertGreaterThan(matches.count, 10, "route census did not see the dispatcher")
  }

  private func load(_ relative: String) throws -> String {
    let apps = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent()
      .deletingLastPathComponent()
      .deletingLastPathComponent()
      .deletingLastPathComponent()
    return try String(contentsOf: apps.appendingPathComponent(relative), encoding: .utf8)
  }
}
