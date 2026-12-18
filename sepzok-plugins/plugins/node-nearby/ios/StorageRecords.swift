import Foundation

public enum StorageSync: String, Codable, Sendable {
  case local
  case linked
  case cloud

  public static func parse(_ raw: String?) -> StorageSync {
    if raw == "linked" { return .linked }
    if raw == "cloud" { return .cloud }
    return .local
  }
}

/// Open App storage row keyed by package_key (not local instance id).
public struct StorageRecord: Equatable, Sendable, Codable {
  public var packageKey: String
  public var key: String
  public var value: String
  public var updatedAt: String
  public var deletedAt: String?
  public var sync: StorageSync

  public init(
    packageKey: String,
    key: String,
    value: String,
    updatedAt: String,
    deletedAt: String? = nil,
    sync: StorageSync = .local
  ) {
    self.packageKey = packageKey
    self.key = key
    self.value = value
    self.updatedAt = updatedAt
    self.deletedAt = deletedAt
    self.sync = sync
  }

  public static func recordId(packageKey: String, key: String) -> String {
    "\(packageKey)\u{0}\(key)"
  }

  public var id: String { Self.recordId(packageKey: packageKey, key: key) }
}

public struct StorageConflict: Equatable, Sendable {
  public var packageKey: String
  public var key: String
  public var local: StorageRecord
  public var remote: StorageRecord
}

public enum StorageRecords {
  public static func filterLinked(_ records: [StorageRecord]) -> [StorageRecord] {
    records.filter { $0.sync == .linked }
  }

  /// Cloud-tier rows never leave via OAP wire.
  public static func filterCloud(_ records: [StorageRecord]) -> [StorageRecord] {
    records.filter { $0.sync == .cloud }
  }

  public static func forReplicaWire(_ records: [StorageRecord]) -> [StorageRecord] {
    filterLinked(records)
  }

  public static func merge(local: StorageRecord?, remote: StorageRecord) -> (StorageRecord, StorageConflict?) {
    guard remote.sync == .linked else {
      return (local ?? remote.withSync(.local), nil)
    }
    let remoteLinked = remote.withSync(.linked)
    guard let local else { return (remoteLinked, nil) }
    if remoteLinked.updatedAt > local.updatedAt { return (remoteLinked, nil) }
    if remoteLinked.updatedAt < local.updatedAt { return (local, nil) }
    if remoteLinked.value == local.value && remoteLinked.deletedAt == local.deletedAt && local.sync == .linked {
      return (local, nil)
    }
    return (
      local,
      StorageConflict(
        packageKey: local.packageKey,
        key: local.key,
        local: local,
        remote: remoteLinked
      )
    )
  }

  public static func fromBag(
    packageKey: String,
    bag: [String: String],
    updatedAt: String,
    syncByKey: [String: StorageSync] = [:]
  ) -> [StorageRecord] {
    let pk = packageKey.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !pk.isEmpty else { return [] }
    return bag.map { k, v in
      StorageRecord(
        packageKey: pk,
        key: k,
        value: v,
        updatedAt: updatedAt,
        deletedAt: nil,
        sync: syncByKey[k] ?? .local
      )
    }
  }

  public static func toBag(records: [StorageRecord], packageKey: String) -> [String: String] {
    var out: [String: String] = [:]
    for r in records where r.packageKey == packageKey && r.deletedAt == nil {
      out[r.key] = r.value
    }
    return out
  }
}

private extension StorageRecord {
  func withSync(_ sync: StorageSync) -> StorageRecord {
    StorageRecord(
      packageKey: packageKey,
      key: key,
      value: value,
      updatedAt: updatedAt,
      deletedAt: deletedAt,
      sync: sync
    )
  }
}
