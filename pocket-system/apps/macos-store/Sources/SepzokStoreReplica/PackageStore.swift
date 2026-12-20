import Foundation

public struct InstalledApp: Equatable, Sendable, Identifiable {
  public var packageKey: String
  public var instanceId: String
  public var name: String
  public var packageVersion: String
  public var entry: String
  public var files: [String: String]
  /// Catalog-style icon (kind/id/color/background) when known.
  public var icon: [String: String]?
  public var recordMetadata: String? = nil
  public var updatedAt: String
  public var deletedAt: String?

  public var id: String { instanceId }
}

/// Durable packages + storage under Application Support.
public final class PackageStore: @unchecked Sendable {
  public let root: URL
  private let lock = NSLock()
  private var apps: [String: InstalledApp] = [:]
  private var storage: [String: StorageRecord] = [:]
  private var byPackage: [String: String] = [:]

  public init(root: URL) {
    self.root = root
    try? FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    load()
  }

  public static func defaultRoot() -> URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? URL(fileURLWithPath: NSTemporaryDirectory())
    return base.appendingPathComponent("SepzokStore", isDirectory: true)
  }

  public func listApps() -> [InstalledApp] {
    lock.lock()
    defer { lock.unlock() }
    return apps.values.filter { $0.deletedAt == nil }.sorted { $0.name < $1.name }
  }

  public func listStorageRecords() -> [StorageRecord] {
    lock.lock()
    defer { lock.unlock() }
    return Array(storage.values)
  }

  public func getApp(instanceId: String) -> InstalledApp? {
    lock.lock()
    defer { lock.unlock() }
    return apps[instanceId]
  }

  public func install(pack: [String: Any]) throws -> InstalledApp {
    let pk = string(pack["package_key"]).trimmingCharacters(in: .whitespacesAndNewlines)
    guard !pk.isEmpty else { throw ReplicaError.message("package_key required") }
    let files = pack["files"] as? [String: String] ?? ["index.html": "<html></html>"]
    let entry = string(pack["entry"]).nilIfEmpty ?? "index.html"
    let name = string(pack["name"]).nilIfEmpty ?? pk
    let version = string(pack["package_version"]).nilIfEmpty ?? "1.0.0"
    let icon =
      Self.parseCatalogIcon(pack["icon"])
      ?? Self.parseCatalogIcon(Self.sepzokAnnex(pack)?["iconCatalog"])
    var recordMetadata: String?
    if let annex = Self.sepzokAnnex(pack) {
      let selected = annex.filter { ["recordContractVersion","recordDeclaration","requestedCapabilities"].contains($0.key) }
      if !selected.isEmpty {
        recordMetadata = String(data: try JSONSerialization.data(withJSONObject: selected), encoding: .utf8)
      }
    }
    let ts = ISO8601DateFormatter().string(from: Date())
    lock.lock()
    defer { lock.unlock() }
    if let existingId = byPackage[pk], var row = apps[existingId] {
      row.name = name
      row.packageVersion = version
      row.files = files
      row.entry = entry
      if icon != nil { row.icon = icon }
      row.recordMetadata = recordMetadata
      row.updatedAt = ts
      row.deletedAt = nil
      apps[existingId] = row
      persistLocked()
      return row
    }
    let instanceId = "inst_" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(12)
    let row = InstalledApp(
      packageKey: pk,
      instanceId: String(instanceId),
      name: name,
      packageVersion: version,
      entry: entry,
      files: files,
      icon: icon,
      recordMetadata: recordMetadata,
      updatedAt: ts,
      deletedAt: nil
    )
    apps[row.instanceId] = row
    byPackage[pk] = row.instanceId
    persistLocked()
    return row
  }

  static func parseCatalogIcon(_ raw: Any?) -> [String: String]? {
    guard let dict = raw as? [String: Any] else { return nil }
    let id = stringStatic(dict["id"]).trimmingCharacters(in: .whitespacesAndNewlines)
    if id.isEmpty { return nil }
    var map: [String: String] = [
      "kind": stringStatic(dict["kind"]).nilIfEmpty ?? "catalog",
      "id": id,
    ]
    let color = stringStatic(dict["color"]).trimmingCharacters(in: .whitespacesAndNewlines)
    let background = stringStatic(dict["background"]).trimmingCharacters(in: .whitespacesAndNewlines)
    if !color.isEmpty { map["color"] = color }
    if !background.isEmpty { map["background"] = background }
    return map
  }

  private static func sepzokAnnex(_ pack: [String: Any]) -> [String: Any]? {
    guard let annex = pack["annex"] as? [String: Any],
          let bag = annex["sepzok.app"] as? [String: Any]
    else { return nil }
    return bag
  }

  private static func stringStatic(_ any: Any?) -> String {
    if let s = any as? String { return s }
    return ""
  }

  public func setStorage(
    packageKey: String,
    key: String,
    value: String,
    sync: StorageSync = .local
  ) {
    let ts = ISO8601DateFormatter().string(from: Date())
    let id = StorageRecord.recordId(packageKey: packageKey, key: key)
    lock.lock()
    if let prev = storage[id], prev.sync != sync {
      lock.unlock()
      return
    }
    let rec = StorageRecord(
      packageKey: packageKey,
      key: key,
      value: value,
      updatedAt: ts,
      deletedAt: nil,
      sync: sync
    )
    storage[rec.id] = rec
    persistLocked()
    lock.unlock()
  }

  public func exportPackageJson(packageKey: String, includeLinkedStorage: Bool) -> String? {
    lock.lock()
    defer { lock.unlock() }
    guard let id = byPackage[packageKey], let app = apps[id], app.deletedAt == nil else {
      return nil
    }
    let filesObj: [String: String] = app.files
    let entry: String = {
      if !app.entry.isEmpty, filesObj[app.entry] != nil { return app.entry }
      if filesObj["index.html"] != nil { return "index.html" }
      return filesObj.keys.sorted().first ?? "index.html"
    }()
    var obj: [String: Any] = [
      "protocol": "open-app",
      "version": 1,
      "package_key": app.packageKey,
      "name": app.name,
      "entry": entry,
      "package_version": app.packageVersion,
      "files": filesObj,
    ]
    var bag: [String: Any] = [:]
    if let saved = app.recordMetadata {
      guard let fields = try? JSONSerialization.jsonObject(with: Data(saved.utf8)) as? [String: Any] else { return nil }
      bag = fields
    }
    if let icon = app.icon {
      // Top-level for catalog wire; annex.iconCatalog for OAP install parse.
      obj["icon"] = icon
      bag["iconCatalog"] = icon
    }
    if !bag.isEmpty { obj["annex"] = ["sepzok.app": bag] }
    if includeLinkedStorage {
      let rows = StorageRecords.filterLinked(Array(storage.values)).filter {
        $0.packageKey == packageKey
      }
      obj["storage"] = rows.map { r -> [String: Any] in
        [
          "package_key": r.packageKey,
          "key": r.key,
          "value": r.value,
          "updated_at": r.updatedAt,
          "deleted_at": r.deletedAt as Any? ?? NSNull(),
          "sync": r.sync.rawValue,
        ]
      }
    }
    guard let data = try? JSONSerialization.data(withJSONObject: obj),
          let text = String(data: data, encoding: .utf8)
    else { return nil }
    return text
  }

  public func bag(for packageKey: String) -> [String: String] {
    lock.lock()
    defer { lock.unlock() }
    return StorageRecords.toBag(records: Array(storage.values), packageKey: packageKey)
  }

  public func importStorage(_ rows: [StorageRecord]) {
    lock.lock()
    defer { lock.unlock() }
    for rem in rows {
      let (merged, _) = StorageRecords.merge(local: storage[rem.id], remote: rem)
      storage[rem.id] = merged
    }
    persistLocked()
  }

  private func load() {
    let appsURL = root.appendingPathComponent("apps.json")
    let storageURL = root.appendingPathComponent("storage.json")
    if let data = try? Data(contentsOf: appsURL),
       let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]]
    {
      for o in arr {
        let row = InstalledApp(
          packageKey: string(o["package_key"]),
          instanceId: string(o["instance_id"]),
          name: string(o["name"]),
          packageVersion: string(o["package_version"]),
          entry: string(o["entry"]).nilIfEmpty ?? "index.html",
          files: o["files"] as? [String: String] ?? [:],
          icon: Self.parseCatalogIcon(o["icon"]),
          recordMetadata: o["recordMetadata"] as? String,
          updatedAt: string(o["updated_at"]),
          deletedAt: o["deleted_at"] is NSNull ? nil : string(o["deleted_at"]).nilIfEmpty
        )
        apps[row.instanceId] = row
        if row.deletedAt == nil { byPackage[row.packageKey] = row.instanceId }
      }
    }
    if let data = try? Data(contentsOf: storageURL),
       let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]]
    {
      for o in arr {
        let rec = StorageRecord(
          packageKey: string(o["package_key"]),
          key: string(o["key"]),
          value: string(o["value"]),
          updatedAt: string(o["updated_at"]),
          deletedAt: o["deleted_at"] is NSNull ? nil : string(o["deleted_at"]).nilIfEmpty,
          sync: StorageSync.parse(string(o["sync"]))
        )
        storage[rec.id] = rec
      }
    }
  }

  private func persistLocked() {
    let appsArr: [[String: Any]] = apps.values.map { a in
      var row: [String: Any] = [
        "package_key": a.packageKey,
        "instance_id": a.instanceId,
        "name": a.name,
        "package_version": a.packageVersion,
        "entry": a.entry,
        "files": a.files,
        "updated_at": a.updatedAt,
        "deleted_at": a.deletedAt as Any? ?? NSNull(),
      ]
      if let icon = a.icon { row["icon"] = icon }
      if let value = a.recordMetadata { row["recordMetadata"] = value }
      return row
    }
    let storageArr: [[String: Any]] = storage.values.map { r in
      [
        "package_key": r.packageKey,
        "key": r.key,
        "value": r.value,
        "updated_at": r.updatedAt,
        "deleted_at": r.deletedAt as Any? ?? NSNull(),
        "sync": r.sync.rawValue,
      ]
    }
    if let d = try? JSONSerialization.data(withJSONObject: appsArr, options: [.prettyPrinted]) {
      try? d.write(to: root.appendingPathComponent("apps.json"))
    }
    if let d = try? JSONSerialization.data(withJSONObject: storageArr, options: [.prettyPrinted]) {
      try? d.write(to: root.appendingPathComponent("storage.json"))
    }
  }

  private func string(_ any: Any?) -> String {
    if let s = any as? String { return s }
    return ""
  }
}

private extension String {
  var nilIfEmpty: String? {
    let t = trimmingCharacters(in: .whitespacesAndNewlines)
    return t.isEmpty ? nil : t
  }
}
