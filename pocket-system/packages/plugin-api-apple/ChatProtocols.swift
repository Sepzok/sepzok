import Foundation

/// Chat wire hooks. A protocol plugin installs them. A channel that does not
/// list the plugin leaves them unset, and the gateway refuses that call.
public enum OpenAiProtocol {
    public static var path: (() -> String)?
    public static var url: ((String) -> String)?
    public static var headers: ((String) -> [String: String])?

    public static func requirePath() throws -> String {
        guard let path else { throw WireMissing.openAi }
        return path()
    }

    public static func requireUrl(_ baseUrl: String) throws -> String {
        guard let url else { throw WireMissing.openAi }
        return url(baseUrl)
    }

    public static func requireHeaders(_ apiKey: String) throws -> [String: String] {
        guard let headers else { throw WireMissing.openAi }
        return headers(apiKey)
    }

    public static func resetForTests() {
        path = nil
        url = nil
        headers = nil
    }
}

public enum AnthropicProtocol {
    public static var toAnthropic: (([String: Any]) -> [String: Any])?
    public static var toOpenAi: (([String: Any]) -> [String: Any])?

    public static func requireToAnthropic(_ body: [String: Any]) throws -> [String: Any] {
        guard let toAnthropic else { throw WireMissing.anthropic }
        return toAnthropic(body)
    }

    public static func requireToOpenAi(_ raw: [String: Any]) throws -> [String: Any] {
        guard let toOpenAi else { throw WireMissing.anthropic }
        return toOpenAi(raw)
    }

    public static func resetForTests() {
        toAnthropic = nil
        toOpenAi = nil
    }
}

public enum GatewayPreset {
    public static var baseUrl: (() -> String)?
    public static var defaultModel: (() -> String)?

    public static func resetForTests() {
        baseUrl = nil
        defaultModel = nil
    }
}

public enum WireMissing {
    public static var openAi: NSError {
        NSError(domain: "ChatProtocols", code: 501, userInfo: [
            NSLocalizedDescriptionKey: "OpenAI 线协议未接入",
        ])
    }

    public static var anthropic: NSError {
        NSError(domain: "ChatProtocols", code: 501, userInfo: [
            NSLocalizedDescriptionKey: "Anthropic 线协议未接入",
        ])
    }
}
