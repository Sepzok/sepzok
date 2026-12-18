import Foundation
import SepzokStoreCore

extension DeliveryCache {
  public static func spill(slot: String, res: [String: Any]) -> [String: Any] {
    guard let row = CapabilityRegistry.rows.first(where: { $0.id == slot }) else { return res }
    var out = res
    guard var body = out["body"] as? [String: Any] else { return res }
    for field in row.blobFields {
      guard let raw = body[field.field] as? String, raw.count > inlineMax else { continue }
      guard let id = write(base64: raw, contentType: field.contentType) else { continue }
      body.removeValue(forKey: field.field)
      body["deliveryHandle"] = handlePrefix + id
      body["deliveryContentType"] = field.contentType
    }
    out["body"] = body
    return out
  }
}