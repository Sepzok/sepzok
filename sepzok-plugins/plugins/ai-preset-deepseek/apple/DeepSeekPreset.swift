import Foundation

/// Default connection for a new gateway config. The catalog is the source.
enum DeepSeekPresetPlugin {
    static let baseUrl = "https://api.deepseek.com/v1"
    static let defaultModel = "deepseek-flash"

    static func install() {
        GatewayPreset.baseUrl = { baseUrl }
        GatewayPreset.defaultModel = { defaultModel }
    }
}
