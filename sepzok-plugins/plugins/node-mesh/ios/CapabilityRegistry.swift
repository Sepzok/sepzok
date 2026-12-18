import Foundation

/// Generated from registry-v2.json. Do not edit.
public struct CapabilityBlobField: Sendable, Equatable {
  public let field: String
  public let contentType: String
  public init(field: String, contentType: String) {
    self.field = field
    self.contentType = contentType
  }
}

public struct CapabilityRegistryRow: Sendable, Equatable {
  public let id: String
  public let shareClass: String
  public let consent: String
  public let sessionFreeMethods: [String]
  public let delivery: String
  public let transport: String
  public let route: String
  public let blobFields: [CapabilityBlobField]
  public init(
    id: String,
    shareClass: String,
    consent: String,
    sessionFreeMethods: [String],
    delivery: String,
    transport: String,
    route: String,
    blobFields: [CapabilityBlobField]
  ) {
    self.id = id
    self.shareClass = shareClass
    self.consent = consent
    self.sessionFreeMethods = sessionFreeMethods
    self.delivery = delivery
    self.transport = transport
    self.route = route
    self.blobFields = blobFields
  }
}

public enum CapabilityRegistry {
  public static let rows: [CapabilityRegistryRow] = [
    CapabilityRegistryRow(
      id: "chat.reply",
      shareClass: "compute",
      consent: "none",
      sessionFreeMethods: [],
      delivery: "initiator",
      transport: "rpc",
      route: "localFirst",
      blobFields: []
    ),
    CapabilityRegistryRow(
      id: "vision.ocr",
      shareClass: "compute",
      consent: "none",
      sessionFreeMethods: [],
      delivery: "initiator",
      transport: "rpc",
      route: "localFirst",
      blobFields: []
    ),
    CapabilityRegistryRow(
      id: "image.generate",
      shareClass: "compute",
      consent: "none",
      sessionFreeMethods: [],
      delivery: "initiator",
      transport: "rpc",
      route: "localFirst",
      blobFields: [CapabilityBlobField(field: "pngBase64", contentType: "image/png")]
    ),
    CapabilityRegistryRow(
      id: "speech.asr",
      shareClass: "compute",
      consent: "none",
      sessionFreeMethods: [],
      delivery: "initiator",
      transport: "rpc",
      route: "localFirst",
      blobFields: []
    ),
    CapabilityRegistryRow(
      id: "speech.tts",
      shareClass: "compute",
      consent: "none",
      sessionFreeMethods: [],
      delivery: "initiator",
      transport: "rpc",
      route: "localFirst",
      blobFields: [CapabilityBlobField(field: "audioBase64", contentType: "audio/mpeg")]
    ),
    CapabilityRegistryRow(
      id: "speech.mic",
      shareClass: "sensor",
      consent: "gesture",
      sessionFreeMethods: ["available", "status"],
      delivery: "initiator",
      transport: "session",
      route: "localDefaultSwitchable",
      blobFields: [CapabilityBlobField(field: "audioBase64", contentType: "audio/wav")]
    ),
    CapabilityRegistryRow(
      id: "device.camera",
      shareClass: "sensor",
      consent: "gesture",
      sessionFreeMethods: ["available", "status"],
      delivery: "initiator",
      transport: "session",
      route: "localDefaultSwitchable",
      blobFields: [CapabilityBlobField(field: "imageBase64", contentType: "image/jpeg")]
    ),
    CapabilityRegistryRow(
      id: "session.data",
      shareClass: "session",
      consent: "confirm",
      sessionFreeMethods: [],
      delivery: "chosen",
      transport: "rpc",
      route: "includeLocalInPick",
      blobFields: []
    )
  ]

  public static func row(id: String) -> CapabilityRegistryRow? {
    rows.first { $0.id == id }
  }

  public static func ids(shareClass: String) -> [String] {
    rows.filter { $0.shareClass == shareClass }.map { $0.id }
  }
}
