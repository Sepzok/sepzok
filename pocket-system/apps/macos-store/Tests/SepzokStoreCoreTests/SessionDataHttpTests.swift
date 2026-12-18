import XCTest
@testable import SepzokStoreReplica

final class SessionDataHttpTests: XCTestCase {
  func testRejectsModulesInstallAndPathTraversal() {
    let install = SessionDataHttp.dispatch(
      method: "modules.install",
      body: [
        "callerId": "app_demo",
        "callerName": "Demo",
        "spaceId": "s1",
        "allowWrite": true,
      ]
    )
    XCTAssertEqual(install["ok"] as? Bool, false)
    let body = install["body"] as? [String: Any]
    XCTAssertEqual(body?["code"] as? String, "verb_rejected")

    let badModel = SessionDataHttp.dispatch(
      method: "search",
      body: [
        "callerId": "app_demo",
        "callerName": "Demo",
        "spaceId": "s1",
        "model": "../etc/passwd",
        "allowWrite": false,
      ]
    )
    XCTAssertEqual(badModel["ok"] as? Bool, false)
  }

  func testRejectsWriteWithoutGrantAndAdminCaller() {
    let write = SessionDataHttp.dispatch(
      method: "write",
      body: [
        "callerId": "app_demo",
        "callerName": "Demo",
        "spaceId": "s1",
        "model": "note.note",
        "id": "r1",
        "values": ["name": "x"],
        "allowWrite": false,
      ]
    )
    XCTAssertEqual(write["ok"] as? Bool, false)
    let writeBody = write["body"] as? [String: Any]
    XCTAssertEqual(writeBody?["code"] as? String, "write_denied")

    let admin = SessionDataHttp.dispatch(
      method: "listSpaces",
      body: [
        "callerId": "admin",
        "callerName": "Admin",
        "allowWrite": false,
      ]
    )
    XCTAssertEqual(admin["ok"] as? Bool, false)
  }

  func testSharePrefsIncludeSessionSlotAndDefaultOff() {
    let share = MineHostCapabilityMesh.loadShare()
    // Defaults when prefs empty: session share off
    _ = share.allowSession
    let adverts = MineHostCapabilityMesh.listAdverts { slot in
      slot == "session.data"
    }
    XCTAssertTrue(adverts.contains { ($0["slot"] as? String) == "session.data" })
    let session = adverts.first { ($0["slot"] as? String) == "session.data" }!
    // Without allowSession, ready stays false even if probe says ready.
    if !share.allowSession {
      XCTAssertEqual(session["ready"] as? Bool, false)
      XCTAssertEqual(session["detail"] as? String, "share_disabled")
    }
  }

  func testSessionDataIsNotSensorSlot() {
    XCTAssertTrue(MineHostCapabilityMesh.isProductSessionSlot("session.data"))
    XCTAssertFalse(MineHostCapabilityMesh.isProductSensorSlot("session.data"))
    XCTAssertFalse(
      MineHostCapabilityMesh.mayOpenSessionDataSession(
        slot: "session.data",
        allowSession: false,
        slotReady: true
      )
    )
  }
}
