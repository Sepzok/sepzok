import Foundation

/// OpenAI Chat Completions ↔ Anthropic Messages.
/// Keep aligned with plugins/ai-protocol-anthropic/web/wire.ts.
enum AnthropicWire {
    static let version = "2023-06-01"

    static func openaiChatBodyToAnthropic(_ body: [String: Any]) -> [String: Any] {
        let model = (body["model"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let maxTokens: Int = {
            if let n = body["max_tokens"] as? Int { return max(1, n) }
            if let n = body["maxTokens"] as? Int { return max(1, n) }
            return 4096
        }()
        var systemParts: [String] = []
        var messagesOut: [[String: Any]] = []
        var pendingTools: [[String: Any]] = []
        let messagesIn = body["messages"] as? [[String: Any]] ?? []

        func flattenText(_ content: Any?) -> String {
            if let s = content as? String { return s }
            if let arr = content as? [Any] {
                return arr.compactMap { part -> String? in
                    if let s = part as? String { return s }
                    if let o = part as? [String: Any], let t = o["text"] as? String { return t }
                    return nil
                }.joined()
            }
            return ""
        }

        func flushTools() {
            guard !pendingTools.isEmpty else { return }
            let blocks: [[String: Any]] = pendingTools.map { m in
                [
                    "type": "tool_result",
                    "tool_use_id": m["tool_call_id"] as? String ?? "",
                    "content": flattenText(m["content"]),
                ]
            }
            messagesOut.append(["role": "user", "content": blocks])
            pendingTools.removeAll()
        }

        for msg in messagesIn {
            let role = msg["role"] as? String ?? ""
            switch role {
            case "system":
                flushTools()
                let text = flattenText(msg["content"]).trimmingCharacters(in: .whitespacesAndNewlines)
                if !text.isEmpty { systemParts.append(text) }
            case "tool":
                pendingTools.append(msg)
            case "assistant":
                flushTools()
                if let toolCalls = msg["tool_calls"] as? [[String: Any]], !toolCalls.isEmpty {
                    var blocks: [[String: Any]] = []
                    let text = flattenText(msg["content"])
                    if !text.isEmpty { blocks.append(["type": "text", "text": text]) }
                    for (idx, tc) in toolCalls.enumerated() {
                        let fn = tc["function"] as? [String: Any] ?? [:]
                        var input: Any = [String: Any]()
                        if let args = fn["arguments"] as? String,
                           let data = args.data(using: .utf8),
                           let obj = try? JSONSerialization.jsonObject(with: data) {
                            input = obj
                        }
                        blocks.append([
                            "type": "tool_use",
                            "id": tc["id"] as? String ?? "tool_\(idx)",
                            "name": fn["name"] as? String ?? "",
                            "input": input,
                        ])
                    }
                    messagesOut.append(["role": "assistant", "content": blocks])
                } else {
                    messagesOut.append(["role": "assistant", "content": flattenText(msg["content"])])
                }
            case "user":
                flushTools()
                messagesOut.append(["role": "user", "content": flattenText(msg["content"])])
            default:
                break
            }
        }
        flushTools()

        var out: [String: Any] = [
            "model": (model?.isEmpty == false ? model! : "claude-sonnet-5-5"),
            "max_tokens": maxTokens,
            "messages": messagesOut,
        ]
        if systemParts.count == 1 { out["system"] = systemParts[0] }
        else if systemParts.count > 1 { out["system"] = systemParts.joined(separator: "\n\n") }
        if let temp = body["temperature"] as? Double { out["temperature"] = temp }
        if let tools = body["tools"] as? [[String: Any]] {
            var mapped: [[String: Any]] = []
            for tool in tools {
                let fn = (tool["type"] as? String) == "function"
                    ? (tool["function"] as? [String: Any] ?? tool)
                    : tool
                guard let name = fn["name"] as? String, !name.isEmpty else { continue }
                mapped.append([
                    "name": name,
                    "description": fn["description"] as? String ?? "",
                    "input_schema": fn["parameters"] as? [String: Any]
                        ?? ["type": "object", "properties": [:] as [String: Any]],
                ])
            }
            if !mapped.isEmpty { out["tools"] = mapped }
        }
        if let choice = body["tool_choice"] as? String {
            if choice == "required" { out["tool_choice"] = ["type": "any"] }
            else { out["tool_choice"] = choice }
        }
        return out
    }

    static func anthropicResponseToOpenAiChat(_ raw: [String: Any]) -> [String: Any] {
        let blocks = raw["content"] as? [[String: Any]] ?? []
        var textParts: [String] = []
        var toolCalls: [[String: Any]] = []
        for block in blocks {
            switch block["type"] as? String {
            case "text":
                if let t = block["text"] as? String { textParts.append(t) }
            case "tool_use":
                let input = block["input"] ?? [:]
                let argsData = (try? JSONSerialization.data(withJSONObject: input)) ?? Data("{}".utf8)
                let args = String(data: argsData, encoding: .utf8) ?? "{}"
                toolCalls.append([
                    "id": block["id"] as? String ?? "call_\(toolCalls.count + 1)",
                    "type": "function",
                    "function": [
                        "name": block["name"] as? String ?? "",
                        "arguments": args,
                    ],
                ])
            default:
                break
            }
        }
        var message: [String: Any] = [
            "role": "assistant",
            "content": textParts.isEmpty && !toolCalls.isEmpty ? NSNull() : textParts.joined(),
        ]
        if !toolCalls.isEmpty { message["tool_calls"] = toolCalls }
        let stop = raw["stop_reason"] as? String ?? ""
        let finish: String = {
            switch stop {
            case "tool_use": return "tool_calls"
            case "max_tokens": return "length"
            default: return "stop"
            }
        }()
        var out: [String: Any] = [
            "choices": [["index": 0, "message": message, "finish_reason": finish]],
        ]
        if let usage = raw["usage"] as? [String: Any] {
            let prompt = usage["input_tokens"] as? Int ?? 0
            let completion = usage["output_tokens"] as? Int ?? 0
            out["usage"] = [
                "prompt_tokens": prompt,
                "completion_tokens": completion,
                "total_tokens": prompt + completion,
            ]
        }
        return out
    }
}

enum AnthropicProtocolPlugin {
    static func install() {
        AnthropicProtocol.toAnthropic = { AnthropicWire.openaiChatBodyToAnthropic($0) }
        AnthropicProtocol.toOpenAi = { AnthropicWire.anthropicResponseToOpenAiChat($0) }
    }
}
