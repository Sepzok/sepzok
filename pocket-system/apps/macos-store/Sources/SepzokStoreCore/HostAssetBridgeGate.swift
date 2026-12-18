import Foundation

/// Host-page token check shared by the macOS asset scheme handler.
public enum HostAssetBridgeGate {
  public static let tokenHeader = "X-Sepzok-Host-Token"

  public static func accepted(token: String?, expected: String) -> Bool {
    guard let token, !token.isEmpty else { return false }
    return token == expected
  }

  /// Body field wins. Header is how a GET delivery fetch presents the same token.
  public static func presentedToken(bodyToken: String?, headerToken: String?) -> String? {
    if let bodyToken, !bodyToken.isEmpty { return bodyToken }
    if let headerToken, !headerToken.isEmpty { return headerToken }
    return nil
  }
}
