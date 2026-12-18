import Foundation

/// Optional hooks for channel plugins that start peer-facing background services on Mac.
enum MacHostPeerSlots {
  /// Called after the host web bridge is ready. Return an optional teardown closure.
  static var startPeerServices: ((AssetSchemeHandler) -> (() -> Void)?)?
  static var attachCloudCap: ((AssetSchemeHandler) -> (() -> Void)?)?
  static var remindRpc: ((String, String?) -> String)?
  static var activityRpc: ((String, String?) -> String)?
}
