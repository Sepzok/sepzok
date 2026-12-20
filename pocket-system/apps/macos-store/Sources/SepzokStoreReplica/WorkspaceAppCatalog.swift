import Foundation

/// Light apps under Application Support/sepzok-data (same tree as create-app / SPA).
/// OAP Linked catalog + export read this tree only (same contract as Android listCatalogApps).
public enum WorkspaceAppCatalog {
  public static let anonymousWorkspaceId = "anonymous"

  public struct CatalogAppRow: Equatable {
    public var packageKey: String
    public var name: String
    public var icon: [String: Any]?
    public var actions: [String]
    public var ports: [String]

    public init(
      packageKey: String,
      name: String,
      icon: [String: Any]? = nil,
      actions: [String] = [],
      ports: [String] = []
    ) {
      self.packageKey = packageKey
      self.name = name
      self.icon = icon
      self.actions = actions
      self.ports = ports
    }

    public static func == (lhs: CatalogAppRow, rhs: CatalogAppRow) -> Bool {
      lhs.packageKey == rhs.packageKey && lhs.name == rhs.name
    }
  }

  public static func defaultRoot() -> URL {
    let base =
      FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? URL(fileURLWithPath: NSTemporaryDirectory())
    return base.appendingPathComponent("sepzok-data", isDirectory: true)
  }

  public static func appliedWorkspaceId(durableRoot: URL) -> String {
    let meta = durableRoot.appendingPathComponent("workspace.json")
    guard let data = try? Data(contentsOf: meta),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return anonymousWorkspaceId }
    let raw = string(obj["applied"]).trimmingCharacters(in: .whitespacesAndNewlines)
    return isWorkspaceId(raw) ? raw : anonymousWorkspaceId
  }

  public static func isWorkspaceId(_ id: String) -> Bool {
    if id == anonymousWorkspaceId { return true }
    guard id.hasPrefix("cloud_") else { return false }
    let rest = String(id.dropFirst("cloud_".count))
    if rest.isEmpty || rest.contains("..") { return false }
    let ok = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "._-"))
    return rest.unicodeScalars.allSatisfy { ok.contains($0) }
  }

  /// Persist missing packageKey as `sepzok.user.{appId}` (Android host-data upgrade step 3).
  @discardableResult
  public static func backfillDerivedPackageKeys(durableRoot: URL) -> Int {
    var updated = 0
    for appId in listWorkspaceAppIds(durableRoot: durableRoot) {
      let metaURL = appRoot(durableRoot: durableRoot, appId: appId)
        .appendingPathComponent("meta.json")
      guard let data = try? Data(contentsOf: metaURL),
            var meta = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      else { continue }
      let pk = string(meta["packageKey"]).trimmingCharacters(in: .whitespacesAndNewlines)
      if !pk.isEmpty { continue }
      meta["packageKey"] = "sepzok.user.\(appId)"
      if string(meta["packageVersion"]).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        meta["packageVersion"] = "1.0.0"
      }
      guard let out = try? JSONSerialization.data(withJSONObject: meta),
            (try? out.write(to: metaURL, options: .atomic)) != nil
      else { continue }
      updated += 1
    }
    return updated
  }

  public static func listCatalogApps(durableRoot: URL) -> [CatalogAppRow] {
    backfillDerivedPackageKeys(durableRoot: durableRoot)
    var out: [CatalogAppRow] = []
    for appId in listWorkspaceAppIds(durableRoot: durableRoot) {
      guard let meta = readMeta(durableRoot: durableRoot, appId: appId) else { continue }
      if !string(meta["deletedAt"]).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        continue
      }
      let pk = string(meta["packageKey"]).trimmingCharacters(in: .whitespacesAndNewlines)
      if pk.isEmpty { continue }
      let name = string(meta["name"]).trimmingCharacters(in: .whitespacesAndNewlines)
      var actions: [String] = []
      if let qa = meta["quickActions"] as? [[String: Any]] {
        for row in qa {
          let id = string(row["id"]).trimmingCharacters(in: .whitespacesAndNewlines)
          if !id.isEmpty { actions.append(id) }
        }
      }
      var ports: [String] = []
      if let arr = meta["ports"] as? [[String: Any]] {
        for row in arr {
          guard string(row["direction"]) == "input" else { continue }
          let id = string(row["id"]).trimmingCharacters(in: .whitespacesAndNewlines)
          if !id.isEmpty { ports.append(id) }
        }
      }
      out.append(
        CatalogAppRow(
          packageKey: pk,
          name: name.isEmpty ? pk : name,
          icon: meta["icon"] as? [String: Any],
          actions: actions,
          ports: ports
        )
      )
    }
    return out
  }

  public static func exportOpenAppPackageJson(
    durableRoot: URL,
    packageKey: String,
    includeLinkedStorage: Bool
  ) -> String? {
    let pk = packageKey.trimmingCharacters(in: .whitespacesAndNewlines)
    if pk.isEmpty { return nil }
    backfillDerivedPackageKeys(durableRoot: durableRoot)
    guard let appId = findAppId(durableRoot: durableRoot, packageKey: pk) else { return nil }
    guard let meta = readMeta(durableRoot: durableRoot, appId: appId) else { return nil }
    let files = readAllAppFiles(durableRoot: durableRoot, appId: appId)
    if files.isEmpty { return nil }
    let name = string(meta["name"]).trimmingCharacters(in: .whitespacesAndNewlines)
    let metaEntry = string(meta["entry"]).trimmingCharacters(in: .whitespacesAndNewlines)
    let entry: String = {
      if !metaEntry.isEmpty, files[metaEntry] != nil { return metaEntry }
      if files["index.html"] != nil { return "index.html" }
      return files.keys.sorted().first ?? "index.html"
    }()
    var obj: [String: Any] = [
      "protocol": "open-app",
      "version": 1,
      "package_key": pk,
      "name": name.isEmpty ? pk : name,
      "entry": entry,
      "files": files,
    ]
    // Top-level icon: catalog wire + older PackageStore readers.
    if let icon = meta["icon"] as? [String: Any] { obj["icon"] = icon }
    let packageVersion = string(meta["packageVersion"]).trimmingCharacters(in: .whitespacesAndNewlines)
    if !packageVersion.isEmpty { obj["package_version"] = packageVersion }
    let annexBag = buildSepzokAppAnnex(meta: meta)
    if !annexBag.isEmpty {
      obj["annex"] = ["sepzok.app": annexBag]
    }
    putEnvelopeActionsAndAccept(into: &obj, meta: meta)
    if includeLinkedStorage {
      obj["storage"] = linkedStorageRows(durableRoot: durableRoot, appId: appId, packageKey: pk)
    }
    guard let data = try? JSONSerialization.data(withJSONObject: obj),
          let text = String(data: data, encoding: .utf8)
    else { return nil }
    return text
  }

  /// Product bag for OAP annex["sepzok.app"]. Keys match
  /// src/lib/openApp/sepzokAppAnnex.ts (SEPZOK_APP_ANNEX_PRODUCT_KEYS).
  private static func buildSepzokAppAnnex(meta: [String: Any]) -> [String: Any] {
    var bag: [String: Any] = [:]
    for key in [
      "description", "role", "presetId", "themeColor", "colorScheme",
      "category", "createPrompt", "preferredOrientation",
    ] {
      let v = string(meta[key]).trimmingCharacters(in: .whitespacesAndNewlines)
      if !v.isEmpty { bag[key] = v }
    }
    if let icon = meta["icon"] as? [String: Any] { bag["iconCatalog"] = icon }
    for key in ["homeWidget", "appSpec"] {
      if let obj = meta[key] as? [String: Any] { bag[key] = obj }
    }
    if let version = meta["recordContractVersion"] { bag["recordContractVersion"] = version }
    if let source = meta["recordDeclaration"] as? String { bag["recordDeclaration"] = source }
    for key in ["ports", "requestedCapabilities", "messages"] {
      if let arr = meta[key] as? [Any] { bag[key] = arr }
    }
    if meta["acceptKeyboard"] as? Bool == true { bag["acceptKeyboard"] = true }
    return bag
  }

  private static func putEnvelopeActionsAndAccept(
    into obj: inout [String: Any],
    meta: [String: Any]
  ) {
    if let quick = meta["quickActions"] as? [[String: Any]] {
      var actions: [[String: Any]] = []
      for q in quick.prefix(8) {
        let id = string(q["id"]).trimmingCharacters(in: .whitespacesAndNewlines)
        let label = string(q["label"]).trimmingCharacters(in: .whitespacesAndNewlines)
        if id.isEmpty || label.isEmpty { continue }
        var row: [String: Any] = ["name": id, "title": label]
        let summary = string(q["description"]).trimmingCharacters(in: .whitespacesAndNewlines)
        if !summary.isEmpty { row["summary"] = summary }
        actions.append(row)
      }
      if !actions.isEmpty { obj["actions"] = actions }
    }
    var share: [String] = []
    if let mime = (meta["acceptShare"] as? [String: Any])?["mimeTypes"] as? [Any] {
      for item in mime.prefix(8) {
        let s = string(item).trimmingCharacters(in: .whitespacesAndNewlines)
        if !s.isEmpty { share.append(s) }
      }
    }
    var scan: [String] = []
    if let prefixes = (meta["acceptScan"] as? [String: Any])?["prefixes"] as? [Any] {
      for item in prefixes.prefix(8) {
        let s = string(item).trimmingCharacters(in: .whitespacesAndNewlines)
        if !s.isEmpty { scan.append(s) }
      }
    }
    if share.isEmpty && scan.isEmpty { return }
    var accept: [String: Any] = [:]
    if !share.isEmpty { accept["share"] = share }
    if !scan.isEmpty { accept["scan"] = scan }
    obj["accept"] = accept
  }

  /// Install or replace a light app from an Open App package (replica import).
  /// Same tree and meta keys as Android `importOpenAppPackageJson`, so the catalog
  /// and export read what was just pushed. Returns the local app id.
  @discardableResult
  public static func importOpenAppPackage(
    durableRoot: URL,
    pack: [String: Any]
  ) -> String? {
    let pk = string(pack["package_key"]).trimmingCharacters(in: .whitespacesAndNewlines)
    if pk.isEmpty { return nil }
    let deletedAt = string(pack["deleted_at"]).trimmingCharacters(in: .whitespacesAndNewlines)
    if !deletedAt.isEmpty {
      guard let existing = findAppId(durableRoot: durableRoot, packageKey: pk) else { return nil }
      var meta = readMeta(durableRoot: durableRoot, appId: existing) ?? [:]
      meta["deletedAt"] = deletedAt
      return writeMeta(durableRoot: durableRoot, appId: existing, meta: meta) ? existing : nil
    }
    guard let files = pack["files"] as? [String: String], !files.isEmpty else { return nil }
    for path in files.keys {
      if path.isEmpty || path.hasPrefix("/") || path.contains("..") || path.contains("\\") {
        return nil
      }
    }
    let entry = string(pack["entry"]).trimmingCharacters(in: .whitespacesAndNewlines)
    let name = string(pack["name"]).trimmingCharacters(in: .whitespacesAndNewlines)
    let version = string(pack["package_version"]).trimmingCharacters(in: .whitespacesAndNewlines)
    let appId =
      findAppId(durableRoot: durableRoot, packageKey: pk)
      ?? "peer-" + String(
        pk.unicodeScalars
          .map { ch in
            CharacterSet.alphanumerics.contains(ch) || "._-".unicodeScalars.contains(ch)
              ? Character(ch) : "_"
          }
          .prefix(48)
      )
    let root = appRoot(durableRoot: durableRoot, appId: appId)
    let filesDir = root.appendingPathComponent("files", isDirectory: true)
    let fm = FileManager.default
    try? fm.removeItem(at: filesDir)
    do {
      for (path, text) in files {
        let url = filesDir.appendingPathComponent(path)
        try fm.createDirectory(
          at: url.deletingLastPathComponent(),
          withIntermediateDirectories: true
        )
        try text.write(to: url, atomically: true, encoding: .utf8)
      }
    } catch {
      return nil
    }
    var meta = readMeta(durableRoot: durableRoot, appId: appId) ?? [:]
    meta["id"] = appId
    meta["name"] = name.isEmpty ? pk : name
    meta["packageKey"] = pk
    meta["packageVersion"] = version.isEmpty ? "1.0.0" : version
    meta["entry"] = entry.isEmpty ? "index.html" : entry
    if let icon = pack["icon"] as? [String: Any] { meta["icon"] = icon }
    meta.removeValue(forKey: "deletedAt")
    return writeMeta(durableRoot: durableRoot, appId: appId, meta: meta) ? appId : nil
  }

  private static func writeMeta(durableRoot: URL, appId: String, meta: [String: Any]) -> Bool {
    let root = appRoot(durableRoot: durableRoot, appId: appId)
    do {
      try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
      let data = try JSONSerialization.data(withJSONObject: meta)
      try data.write(to: root.appendingPathComponent("meta.json"), options: .atomic)
      return true
    } catch {
      return false
    }
  }

  // MARK: - Internals

  private static func listWorkspaceAppIds(durableRoot: URL) -> [String] {
    let workspace = appliedWorkspaceId(durableRoot: durableRoot)
    let appsDir = durableRoot
      .appendingPathComponent("workspaces", isDirectory: true)
      .appendingPathComponent(workspace, isDirectory: true)
      .appendingPathComponent("apps", isDirectory: true)
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: appsDir.path, isDirectory: &isDir),
          isDir.boolValue
    else { return [] }
    let names = (try? FileManager.default.contentsOfDirectory(atPath: appsDir.path)) ?? []
    return names
      .filter { !$0.contains("::") }
      .filter { name in
        var childIsDir: ObjCBool = false
        let child = appsDir.appendingPathComponent(name)
        return FileManager.default.fileExists(atPath: child.path, isDirectory: &childIsDir)
          && childIsDir.boolValue
      }
      .sorted()
  }

  private static func appRoot(durableRoot: URL, appId: String) -> URL {
    let workspace = appliedWorkspaceId(durableRoot: durableRoot)
    return durableRoot
      .appendingPathComponent("workspaces", isDirectory: true)
      .appendingPathComponent(workspace, isDirectory: true)
      .appendingPathComponent("apps", isDirectory: true)
      .appendingPathComponent(appId, isDirectory: true)
  }

  private static func findAppId(durableRoot: URL, packageKey: String) -> String? {
    for appId in listWorkspaceAppIds(durableRoot: durableRoot) {
      guard let meta = readMeta(durableRoot: durableRoot, appId: appId) else { continue }
      if string(meta["packageKey"]).trimmingCharacters(in: .whitespacesAndNewlines) == packageKey {
        return appId
      }
    }
    return nil
  }

  private static func readMeta(durableRoot: URL, appId: String) -> [String: Any]? {
    let metaURL = appRoot(durableRoot: durableRoot, appId: appId)
      .appendingPathComponent("meta.json")
    guard let data = try? Data(contentsOf: metaURL),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return nil }
    return obj
  }

  private static func readAllAppFiles(durableRoot: URL, appId: String) -> [String: String] {
    let filesDir = appRoot(durableRoot: durableRoot, appId: appId)
      .appendingPathComponent("files", isDirectory: true)
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: filesDir.path, isDirectory: &isDir),
          isDir.boolValue
    else { return [:] }
    var out: [String: String] = [:]
    collectTextFiles(root: filesDir, dir: filesDir, into: &out)
    return out
  }

  private static func collectTextFiles(root: URL, dir: URL, into out: inout [String: String]) {
    let children = (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []
    let rootPath = root.standardizedFileURL.path
    for name in children {
      let child = dir.appendingPathComponent(name)
      var isDir: ObjCBool = false
      guard FileManager.default.fileExists(atPath: child.path, isDirectory: &isDir) else {
        continue
      }
      if isDir.boolValue {
        collectTextFiles(root: root, dir: child, into: &out)
        continue
      }
      let childPath = child.standardizedFileURL.path
      guard childPath.hasPrefix(rootPath + "/") || childPath == rootPath else { continue }
      let rel = String(childPath.dropFirst(rootPath.count))
        .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        .replacingOccurrences(of: "\\", with: "/")
      if rel.isEmpty || rel.contains("..") { continue }
      if let text = try? String(contentsOf: child, encoding: .utf8) {
        out[rel] = text
      }
    }
  }

  private static func linkedStorageRows(
    durableRoot: URL,
    appId: String,
    packageKey: String
  ) -> [[String: Any]] {
    let recordsURL = appRoot(durableRoot: durableRoot, appId: appId)
      .appendingPathComponent("storage-records.json")
    if let data = try? Data(contentsOf: recordsURL),
       let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]]
    {
      return arr.filter { row in
        let sync = string(row["sync"]).trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return sync == "linked" || sync.isEmpty
      }
    }
    let storageURL = appRoot(durableRoot: durableRoot, appId: appId)
      .appendingPathComponent("storage.json")
    guard let data = try? Data(contentsOf: storageURL),
          let bag = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return [] }
    let ts = ISO8601DateFormatter().string(from: Date())
    return bag.compactMap { key, value -> [String: Any]? in
      guard let s = value as? String else { return nil }
      return [
        "package_key": packageKey,
        "key": key,
        "value": s,
        "updated_at": ts,
        "deleted_at": NSNull(),
        "sync": "linked",
      ]
    }
  }

  private static func string(_ any: Any?) -> String {
    if let s = any as? String { return s }
    if let n = any as? NSNumber { return n.stringValue }
    return ""
  }
}
