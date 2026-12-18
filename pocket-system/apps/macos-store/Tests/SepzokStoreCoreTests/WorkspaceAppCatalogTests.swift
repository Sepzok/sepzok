import XCTest

@testable import SepzokStoreReplica

final class WorkspaceAppCatalogTests: XCTestCase {
  func testListCatalogAndExportFromWorkspace() throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    try seedWorkspace(
      root: root,
      appId: "piano-1",
      meta: [
        "id": "piano-1",
        "name": "钢琴曲创作",
        "packageKey": "sepzok.user.piano-1",
        "entry": "index.html",
        "icon": ["kind": "catalog", "id": "music", "color": "#111", "background": "#eee"],
        "preferredOrientation": "landscape",
        "themeColor": "#abcdef",
        "category": "工具",
      ],
      files: ["index.html": "<p>piano</p>", "main.js": "console.log(1)"]
    )
    // Preview sibling must not appear.
    try seedWorkspace(
      root: root,
      appId: "piano-1::preview",
      meta: [
        "id": "piano-1::preview",
        "name": "预览",
        "packageKey": "sepzok.user.piano-1-preview",
      ],
      files: ["index.html": "<p>preview</p>"]
    )

    let catalog = WorkspaceAppCatalog.listCatalogApps(durableRoot: root)
    XCTAssertEqual(catalog.count, 1)
    XCTAssertEqual(catalog.first?.packageKey, "sepzok.user.piano-1")
    XCTAssertEqual(catalog.first?.name, "钢琴曲创作")
    XCTAssertEqual(catalog.first?.icon?["id"] as? String, "music")

    let raw = WorkspaceAppCatalog.exportOpenAppPackageJson(
      durableRoot: root,
      packageKey: "sepzok.user.piano-1",
      includeLinkedStorage: false
    )
    XCTAssertNotNil(raw)
    let pack = try JSONSerialization.jsonObject(with: Data(raw!.utf8)) as? [String: Any]
    XCTAssertEqual(pack?["entry"] as? String, "index.html")
    XCTAssertEqual(pack?["package_key"] as? String, "sepzok.user.piano-1")
    let files = pack?["files"] as? [String: String]
    XCTAssertEqual(files?["index.html"], "<p>piano</p>")
    XCTAssertEqual(files?["main.js"], "console.log(1)")
    let icon = pack?["icon"] as? [String: Any]
    XCTAssertEqual(icon?["id"] as? String, "music")
    let annex = (pack?["annex"] as? [String: Any])?["sepzok.app"] as? [String: Any]
    let iconCatalog = annex?["iconCatalog"] as? [String: Any]
    XCTAssertEqual(iconCatalog?["id"] as? String, "music")
    XCTAssertEqual(annex?["preferredOrientation"] as? String, "landscape")
    XCTAssertEqual(annex?["themeColor"] as? String, "#abcdef")
    XCTAssertEqual(annex?["category"] as? String, "工具")
  }

  func testImportOpenAppPackageLandsInCatalogAndExport() throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    let pack: [String: Any] = [
      "package_key": "sepzok.user.pushed-1",
      "name": "对面推来的应用",
      "entry": "index.html",
      "package_version": "2.0.0",
      "files": ["index.html": "<p>pushed</p>", "js/app.js": "1"],
      "icon": ["kind": "catalog", "id": "music"],
    ]
    let appId = WorkspaceAppCatalog.importOpenAppPackage(durableRoot: root, pack: pack)
    XCTAssertEqual(appId, "peer-sepzok.user.pushed-1")
    let catalog = WorkspaceAppCatalog.listCatalogApps(durableRoot: root)
    XCTAssertEqual(catalog.map(\.packageKey), ["sepzok.user.pushed-1"])
    XCTAssertEqual(catalog.first?.name, "对面推来的应用")
    let raw = WorkspaceAppCatalog.exportOpenAppPackageJson(
      durableRoot: root,
      packageKey: "sepzok.user.pushed-1",
      includeLinkedStorage: false
    )
    let out = try JSONSerialization.jsonObject(with: Data(raw!.utf8)) as? [String: Any]
    XCTAssertEqual((out?["files"] as? [String: String])?["js/app.js"], "1")
    XCTAssertEqual(out?["package_version"] as? String, "2.0.0")

    // Re-import replaces files on the same app id.
    var next = pack
    next["files"] = ["index.html": "<p>v2</p>"]
    XCTAssertEqual(
      WorkspaceAppCatalog.importOpenAppPackage(durableRoot: root, pack: next),
      appId
    )
    let again = WorkspaceAppCatalog.exportOpenAppPackageJson(
      durableRoot: root,
      packageKey: "sepzok.user.pushed-1",
      includeLinkedStorage: false
    )
    let files = (try JSONSerialization.jsonObject(with: Data(again!.utf8)) as? [String: Any])?["files"]
      as? [String: String]
    XCTAssertEqual(files, ["index.html": "<p>v2</p>"])

    // Tombstone drops it from the catalog.
    _ = WorkspaceAppCatalog.importOpenAppPackage(
      durableRoot: root,
      pack: ["package_key": "sepzok.user.pushed-1", "deleted_at": "2026-11-10T00:00:00Z"]
    )
    XCTAssertTrue(WorkspaceAppCatalog.listCatalogApps(durableRoot: root).isEmpty)
  }

  func testImportRejectsTraversalAndEmptyFiles() {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    XCTAssertNil(
      WorkspaceAppCatalog.importOpenAppPackage(
        durableRoot: root,
        pack: ["package_key": "x", "files": ["../evil.html": "x"]]
      )
    )
    XCTAssertNil(
      WorkspaceAppCatalog.importOpenAppPackage(
        durableRoot: root,
        pack: ["package_key": "x", "files": [String: String]()]
      )
    )
  }

  func testBackfillMissingPackageKey() throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    try seedWorkspace(
      root: root,
      appId: "old-app",
      meta: ["id": "old-app", "name": "旧应用"],
      files: ["index.html": "<p>old</p>"]
    )
    let catalog = WorkspaceAppCatalog.listCatalogApps(durableRoot: root)
    XCTAssertEqual(catalog.count, 1)
    XCTAssertEqual(catalog.first?.packageKey, "sepzok.user.old-app")
    let metaURL = root
      .appendingPathComponent("workspaces/anonymous/apps/old-app/meta.json")
    let meta = try JSONSerialization.jsonObject(with: Data(contentsOf: metaURL)) as? [String: Any]
    XCTAssertEqual(meta?["packageKey"] as? String, "sepzok.user.old-app")
  }

  func testReplicaHostCatalogIsWorkspaceOnly() throws {
    let storeDir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let workspaceDir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer {
      try? FileManager.default.removeItem(at: storeDir)
      try? FileManager.default.removeItem(at: workspaceDir)
    }
    try seedWorkspace(
      root: workspaceDir,
      appId: "ws-only",
      meta: [
        "id": "ws-only",
        "name": "工作区应用",
        "packageKey": "sepzok.user.ws-only",
        "entry": "index.html",
      ],
      files: ["index.html": "<p>ws</p>"]
    )
    let store = PackageStore(root: storeDir)
    _ = try store.install(pack: [
      "package_key": "demo.store-only",
      "name": "商店包",
      "entry": "index.html",
      "files": ["index.html": "<p>store</p>"],
    ])
    let host = ReplicaHost(
      store: store,
      workspaceRoot: workspaceDir,
      preferences: UserDefaults(suiteName: UUID().uuidString)!
    )
    try host.start(preferLan: false)
    defer { host.stop() }

    let apps = try ReplicaClient.fetchCatalog(
      peerOrigin: host.origin,
      peerOwnerToken: host.ownerToken
    )
    let keys = Set(apps.map(\.packageKey))
    XCTAssertEqual(keys, ["sepzok.user.ws-only"])
    XCTAssertFalse(keys.contains("demo.store-only"))

    let packJson = try ReplicaClient.fetchPackageJson(
      peerOrigin: host.origin,
      peerOwnerToken: host.ownerToken,
      packageKey: "sepzok.user.ws-only",
      includeLinkedStorage: false
    )
    let pack = try JSONSerialization.jsonObject(with: Data(packJson.utf8)) as? [String: Any]
    XCTAssertEqual(pack?["name"] as? String, "工作区应用")
    let files = pack?["files"] as? [String: String]
    XCTAssertEqual(files?["index.html"], "<p>ws</p>")

    XCTAssertThrowsError(
      try ReplicaClient.fetchPackageJson(
        peerOrigin: host.origin,
        peerOwnerToken: host.ownerToken,
        packageKey: "demo.store-only",
        includeLinkedStorage: false
      )
    )
  }

  private func seedWorkspace(
    root: URL,
    appId: String,
    meta: [String: Any],
    files: [String: String]
  ) throws {
    let fm = FileManager.default
    try fm.createDirectory(at: root, withIntermediateDirectories: true)
    let workspaceMeta = try JSONSerialization.data(
      withJSONObject: ["applied": "anonymous", "boundCloud": false]
    )
    try workspaceMeta.write(to: root.appendingPathComponent("workspace.json"), options: .atomic)
    let appRoot = root
      .appendingPathComponent("workspaces/anonymous/apps/\(appId)", isDirectory: true)
    let filesDir = appRoot.appendingPathComponent("files", isDirectory: true)
    try fm.createDirectory(at: filesDir, withIntermediateDirectories: true)
    let metaData = try JSONSerialization.data(withJSONObject: meta)
    try metaData.write(to: appRoot.appendingPathComponent("meta.json"), options: .atomic)
    for (path, body) in files {
      let dest = filesDir.appendingPathComponent(path)
      try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
      try Data(body.utf8).write(to: dest, options: .atomic)
    }
  }
}
