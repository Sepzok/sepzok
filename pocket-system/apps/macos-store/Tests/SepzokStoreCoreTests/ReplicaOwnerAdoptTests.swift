import XCTest
@testable import SepzokStoreReplica

final class ReplicaOwnerAdoptTests: XCTestCase {
  func testProductPrefsSuiteMatchesHeadless() {
    XCTAssertEqual(ReplicaOwnerAdopt.productPrefsSuite, "sepzok.store.headless.product")
  }

  func testIdentitySnapshotKeepsControlAndToken() {
    let snap = ReplicaOwnerAdopt.identitySnapshot([
      "control": "http://127.0.0.1:5555",
      "owner_token": "mac_abc",
      "origin": "http://192.168.1.2:9",
      "anonymous_id": "anon_x",
    ])
    XCTAssertEqual(snap["control"], "http://127.0.0.1:5555")
    XCTAssertEqual(snap["owner_token"], "mac_abc")
    XCTAssertEqual(snap["origin"], "http://192.168.1.2:9")
    XCTAssertEqual(snap["anonymous_id"], "anon_x")
  }

  func testClaimLockAndDeadPidReclaim() throws {
    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("ReplicaOwnerAdopt-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    let lock = ReplicaOwnerAdopt.lockURL(dataRoot: dir)
    XCTAssertTrue(ReplicaOwnerAdopt.tryClaimOwnerLock(lock))
    XCTAssertFalse(ReplicaOwnerAdopt.tryClaimOwnerLock(lock), "same process still holds lock")
    // Dead pid: write a non-existent pid, reclaim should delete.
    try "999999\n".write(to: lock, atomically: true, encoding: .utf8)
    XCTAssertTrue(ReplicaOwnerAdopt.reclaimDeadLock(lock))
    XCTAssertFalse(FileManager.default.fileExists(atPath: lock.path))
    XCTAssertTrue(ReplicaOwnerAdopt.tryClaimOwnerLock(lock))
  }

  func testControlAliveFalseForBogusPort() {
    XCTAssertFalse(ReplicaOwnerAdopt.controlAlive("http://127.0.0.1:1"))
  }

  func testReadMetaRoundTrip() throws {
    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("ReplicaOwnerMeta-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    let meta: [String: Any] = [
      "ok": true,
      "control": "http://127.0.0.1:4242",
      "owner_token": "tok",
      "origin": "http://127.0.0.1:9",
      "anonymous_id": "anon_1",
    ]
    let data = try JSONSerialization.data(withJSONObject: meta)
    try data.write(to: ReplicaOwnerAdopt.metaURL(dataRoot: dir))
    let read = ReplicaOwnerAdopt.readMeta(dataRoot: dir)
    XCTAssertEqual(ReplicaOwnerAdopt.controlBase(from: read), "http://127.0.0.1:4242")
    let before = ReplicaOwnerAdopt.identitySnapshot(read!)
    // Simulate adoptee must not rewrite: same snapshot after "no write".
    let after = ReplicaOwnerAdopt.identitySnapshot(ReplicaOwnerAdopt.readMeta(dataRoot: dir)!)
    XCTAssertEqual(before, after)
  }
}
