import Foundation

/// OpenAI Chat Completions path. Keep the path string in this file only.
enum OpenAiWire {
    static let chatCompletions = "/chat/completions"

    static func chatCompletionsUrl(_ baseUrl: String) -> String {
        var base = baseUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        while base.hasSuffix("/") { base.removeLast() }
        if base.hasSuffix(chatCompletions) { return base }
        return base + chatCompletions
    }

    static func chatHeaders(_ apiKey: String) -> [String: String] {
        [
            "Content-Type": "application/json",
            "Authorization": "Bearer \(apiKey)",
        ]
    }
}

enum OpenAiProtocolPlugin {
    static func install() {
        OpenAiProtocol.path = { OpenAiWire.chatCompletions }
        OpenAiProtocol.url = { OpenAiWire.chatCompletionsUrl($0) }
        OpenAiProtocol.headers = { OpenAiWire.chatHeaders($0) }
    }
}
