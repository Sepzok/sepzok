import Foundation
import SepzokStoreCore

/// Host RPC for off-repo test session / BYOK. Release always returns disabled.
enum EmuDevSessionHost {
  static func rpc(method: String, bodyJson: String?) -> String {
    #if DEBUG
    let enabled = true
    let home = ProcessInfo.processInfo.environment["HOME"] ?? NSHomeDirectory()
    let sessionURL = EmuDevSession.sessionFileURL(home: home)
    let llmURL = EmuDevSession.llmFileURL(home: home)
    let body = ShellRpc.parseBody(bodyJson)
    switch method {
    case "get":
      return EmuDevSession.stringifyEnvelope(
        EmuDevSession.readSession(fileURL: sessionURL, enabled: enabled)
      )
    case "set":
      let sessionToken = (body["sessionToken"] as? String) ?? ""
      let refresh = body["refreshToken"] as? String
      return EmuDevSession.stringifyEnvelope(
        EmuDevSession.writeSession(
          fileURL: sessionURL,
          enabled: enabled,
          sessionToken: sessionToken,
          refreshToken: refresh
        )
      )
    case "clear":
      return EmuDevSession.stringifyEnvelope(
        EmuDevSession.clearSession(fileURL: sessionURL, enabled: enabled)
      )
    case "llm":
      return EmuDevSession.stringifyEnvelope(
        EmuDevSession.readLlm(fileURL: llmURL, enabled: enabled)
      )
    default:
      return ShellRpc.err(400, "缺少 method")
    }
    #else
    _ = method
    _ = bodyJson
    return EmuDevSession.stringifyEnvelope(EmuDevSession.disabledEnvelope())
    #endif
  }
}
