import XCTest
@testable import SepzokStoreCore
import SepzokStoreReplica

final class DeliveryCacheTests: XCTestCase {
  override func setUp() {
    super.setUp()
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    DeliveryCache.rootOverride = dir
  }

  override func tearDown() {
    if let dir = DeliveryCache.rootOverride {
      try? FileManager.default.removeItem(at: dir)
    }
    DeliveryCache.rootOverride = nil
    super.tearDown()
  }

  func testOversizedCameraFieldLeavesTheBridgeJson() {
    let raw = String(repeating: "AAAA", count: 13_000)
    let res: [String: Any] = ["body": ["imageBase64": raw, "mime": "image/jpeg"]]
    let out = DeliveryCache.spill(slot: "device.camera", res: res)
    let body = out["body"] as? [String: Any] ?? [:]
    XCTAssertNil(body["imageBase64"])
    let encoded = String(data: (try? JSONSerialization.data(withJSONObject: out)) ?? Data(), encoding: .utf8) ?? ""
    XCTAssertFalse(encoded.contains(raw))
    let handle = body["deliveryHandle"] as? String ?? ""
    XCTAssertTrue(handle.hasPrefix(DeliveryCache.handlePrefix))
    let id = String(handle.dropFirst(DeliveryCache.handlePrefix.count))
    XCTAssertNotNil(DeliveryCache.resolve(id: id))
  }

  func testRejectsPathEscape() {
    XCTAssertNil(DeliveryCache.resolve(id: "../secret"))
    XCTAssertNil(DeliveryCache.resolve(id: "a/../../etc"))
    XCTAssertNil(DeliveryCache.resolve(id: "missing"))
  }

  func testEvictsOldestPastTheFileCap() throws {
    var ids: [String] = []
    for i in 0..<DeliveryCache.maxFiles {
      let id = try XCTUnwrap(DeliveryCache.write(base64: "QQ==", contentType: "image/jpeg"))
      ids.append(id)
      let url = try XCTUnwrap(DeliveryCache.resolve(id: id))
      try FileManager.default.setAttributes(
        [.modificationDate: Date(timeIntervalSince1970: 1_700_000_000 + Double(i))],
        ofItemAtPath: url.path
      )
    }
    for _ in 0..<2 {
      let id = try XCTUnwrap(DeliveryCache.write(base64: "QQ==", contentType: "image/jpeg"))
      ids.append(id)
    }
    XCTAssertNil(DeliveryCache.resolve(id: ids[0]))
    XCTAssertNotNil(DeliveryCache.resolve(id: ids.last!))
  }
}
