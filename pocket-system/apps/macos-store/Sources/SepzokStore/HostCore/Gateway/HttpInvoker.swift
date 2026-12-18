import Foundation

public final class HttpInvoker {
    private static let maxResponseBytesDefault = 64 * 1024
    private static let maxResponseBytesLLM = 512 * 1024

    private let session: URLSession

    public init(session: URLSession = .shared) {
        self.session = session
    }

    func invoke(
        _ connection: GatewayConnection,
        _ route: GatewayRoute,
        _ credentials: [String: Credential],
        _ args: [String: Any]?
    ) throws -> InvokeHttpResult {
        if connection.type != "http" {
            throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "iOS P0 仅支持 HTTP 连接（当前：\(connection.type)）"])
        }
        if args?["baseUrl"] != nil {
            throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "禁止在 invoke 参数中覆盖 baseUrl；请切换已登记的 connectionId"])
        }

        let request = try buildRequest(connection, route, credentials, args, stream: false)
        let maxBytes = (connection.provider == "openai_compat"
            || connection.provider == "anthropic"
            || connection.id == "sepzok-llm")
            ? Self.maxResponseBytesLLM : Self.maxResponseBytesDefault

        var resultBytes = Data()
        var statusCode = 500
        let sem = DispatchSemaphore(value: 0)
        var invokeError: Error?

        let task = session.dataTask(with: request) { data, response, error in
            defer { sem.signal() }
            if let error {
                invokeError = error
                return
            }
            statusCode = (response as? HTTPURLResponse)?.statusCode ?? 500
            resultBytes = data ?? Data()
        }
        task.resume()
        sem.wait()

        if let invokeError { throw invokeError }

        let truncated = resultBytes.count > maxBytes
        let slice = truncated ? resultBytes.prefix(maxBytes) : resultBytes[...]
        let text = String(data: Data(slice), encoding: .utf8) ?? ""
        var data: Any? = parseResponseBody(text)
        let ok = (200..<300).contains(statusCode)
        if ok, route.invokeStyle == "anthropic_messages", let obj = data as? [String: Any] {
            data = try AnthropicProtocol.requireToOpenAi(obj)
        }
        return InvokeHttpResult(ok: ok, status: statusCode, data: data, truncated: truncated, bytes: resultBytes.count)
    }

    func invokeStream(
        _ connection: GatewayConnection,
        _ route: GatewayRoute,
        _ credentials: [String: Credential],
        _ args: [String: Any]?,
        onDelta: @escaping (String) -> Void,
        taskHolder: ((URLSessionDataTask) -> Void)? = nil
    ) throws -> (Int, String) {
        try Self.assertStreamable(connection, route)
        if args?["baseUrl"] != nil {
            throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "禁止在 invoke 参数中覆盖 baseUrl；请切换已登记的 connectionId"])
        }

        let request = try buildRequest(connection, route, credentials, args, stream: true)
        var statusCode = 500
        var fullText = ""
        var streamError: Error?
        let sem = DispatchSemaphore(value: 0)

        let task = session.dataTask(with: request)
        taskHolder?(task)

        class StreamDelegate: NSObject, URLSessionDataDelegate {
            var onDelta: ((String) -> Void)?
            var onComplete: ((Int, String?, Error?) -> Void)?
            var buffer = ""
            var full = ""
            var statusCode = 500

            func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
                statusCode = (response as? HTTPURLResponse)?.statusCode ?? 500
                if !(200..<300).contains(statusCode) {
                    completionHandler(.cancel)
                    return
                }
                completionHandler(.allow)
            }

            func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
                guard let chunk = String(data: data, encoding: .utf8) else { return }
                buffer += chunk
                while let range = buffer.range(of: "\n") {
                    let line = String(buffer[..<range.lowerBound])
                    buffer = String(buffer[range.upperBound...])
                    let parsed = HttpInvoker.parseOpenAiSseDataLine(line)
                    if parsed.kind == "done" { continue }
                    if let text = parsed.text {
                        full += text
                        onDelta?(text)
                    }
                }
            }

            func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
                if !buffer.isEmpty {
                    let parsed = HttpInvoker.parseOpenAiSseDataLine(buffer)
                    if let text = parsed.text {
                        full += text
                        onDelta?(text)
                    }
                }
                onComplete?(statusCode, full, error)
            }
        }

        let delegate = StreamDelegate()
        delegate.onDelta = onDelta
        delegate.onComplete = { code, text, error in
            statusCode = code
            fullText = text ?? ""
            streamError = error
            sem.signal()
        }

        let streamSession = URLSession(configuration: .default, delegate: delegate, delegateQueue: nil)
        let streamTask = streamSession.dataTask(with: request)
        taskHolder?(streamTask)
        streamTask.resume()
        sem.wait()

        if let streamError { throw streamError }
        if !(200..<300).contains(statusCode) {
            throw NSError(domain: "HttpInvoker", code: statusCode, userInfo: [NSLocalizedDescriptionKey: "上游 LLM HTTP \(statusCode)"])
        }
        return (statusCode, fullText)
    }

    static func assertStreamable(_ connection: GatewayConnection, _ route: GatewayRoute) throws {
        let providerOk = connection.provider == "openai_compat" || connection.id == "sepzok-llm"
        let routeOk = route.name == "chat_completions" && route.invokeStyle == "openai_chat"
        if !providerOk || !routeOk {
            throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "流式仅支持 openai_compat / sepzok-llm 的 chat_completions；其它 route 请用普通 invoke"])
        }
        if connection.type != "http" {
            throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "流式仅支持 HTTP 连接"])
        }
    }

    static func parseOpenAiSseDataLine(_ line: String) -> (kind: String?, text: String?) {
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return (nil, nil) }
        var data = trimmed
        if data.hasPrefix("data:") {
            data = String(data.dropFirst(5)).trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if data.isEmpty { return (nil, nil) }
        if data == "[DONE]" { return ("done", nil) }
        guard let jsonData = data.data(using: .utf8),
              let json = try? JSONSerialization.jsonObject(with: jsonData) as? [String: Any],
              let choices = json["choices"] as? [[String: Any]],
              let first = choices.first,
              let delta = first["delta"] as? [String: Any],
              let content = delta["content"] as? String, !content.isEmpty else {
            return (nil, nil)
        }
        return ("delta", content)
    }

    private func buildRequest(
        _ connection: GatewayConnection,
        _ route: GatewayRoute,
        _ credentials: [String: Credential],
        _ args: [String: Any]?,
        stream: Bool
    ) throws -> URLRequest {
        let preparedBody = try prepareBody(connection, route, args, credentials, stream: stream)
        let baseUrl = connection.baseUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if baseUrl.isEmpty {
            throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "连接未配置 baseUrl"])
        }

        var path = route.path
        if let pathParams = args?["pathParams"] as? [String: Any] {
            for (key, val) in pathParams {
                let encoded = (val as? String ?? String(describing: val)).addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
                path = path.replacingOccurrences(of: "{\(key)}", with: encoded)
            }
        }

        var urlString = baseUrl + (path.hasPrefix("/") ? path : "/\(path)")

        if let query = args?["query"] as? [String: Any] {
            var parts: [String] = []
            for (k, v) in query {
                if v is NSNull { continue }
                let encK = k.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? k
                let encV = String(describing: v).addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
                parts.append("\(encK)=\(encV)")
            }
            if !parts.isEmpty {
                urlString += urlString.contains("?") ? "&" + parts.joined(separator: "&") : "?" + parts.joined(separator: "&")
            }
        }

        guard let url = URL(string: urlString) else {
            throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "无效 URL：\(urlString)"])
        }

        let method = (route.method.isEmpty ? "GET" : route.method).uppercased()
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue(stream ? "text/event-stream" : "application/json", forHTTPHeaderField: "Accept")
        request.timeoutInterval = stream ? 300 : 60

        if !connection.credentialRef.isEmpty, let cred = credentials[connection.credentialRef] {
            switch cred.type {
            case "headers":
                if let map = try? McpHttpClient.parseHeadersCredential(cred) {
                    for (k, v) in map where !k.isEmpty {
                        request.setValue(v, forHTTPHeaderField: k)
                    }
                }
            case "bearer":
                if let token = cred.token, !token.isEmpty {
                    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
                }
            case "header":
                if let name = cred.name, !name.isEmpty, let value = cred.value {
                    request.setValue(value, forHTTPHeaderField: name)
                }
            default:
                break
            }
        }

        if let preparedBody, method != "GET", method != "HEAD" {
            request.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: preparedBody)
        }

        return request
    }

    private func prepareBody(
        _ connection: GatewayConnection,
        _ route: GatewayRoute,
        _ args: [String: Any]?,
        _ credentials: [String: Credential],
        stream: Bool = false
    ) throws -> [String: Any]? {
        let style = route.invokeStyle
        let body = args?["body"] as? [String: Any]

        if style == "openai_chat" {
            var b = body ?? [:]
            if (b["model"] as? String ?? "").isEmpty, !connection.defaultModel.isEmpty {
                b["model"] = connection.defaultModel
            }
            if b["messages"] == nil {
                throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "chat_completions 需要 body.messages 数组"])
            }
            if stream { b["stream"] = true }
            return b
        }

        if style == "anthropic_messages" {
            var b = body ?? [:]
            if (b["model"] as? String ?? "").isEmpty, !connection.defaultModel.isEmpty {
                b["model"] = connection.defaultModel
            }
            if b["messages"] == nil {
                throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "chat_completions 需要 body.messages 数组"])
            }
            var converted = try AnthropicProtocol.requireToAnthropic(b)
            converted.removeValue(forKey: "stream")
            return converted
        }

        // Sepzok-web / plain JSON POST: { body: { query } } or top-level { query }.
        if style == "json_body" {
            if let body { return body }
            guard let args else { return nil }
            var lifted: [String: Any] = [:]
            for (k, v) in args {
                if k == "body" || k == "pathParams" || k == "headers" || k == "baseUrl" { continue }
                lifted[k] = v
            }
            return lifted.isEmpty ? nil : lifted
        }

        if style == "json_map" {
            if args?["baseUrl"] != nil {
                throw NSError(domain: "HttpInvoker", code: 400, userInfo: [NSLocalizedDescriptionKey: "禁止在 invoke 参数中覆盖 baseUrl"])
            }
            var src = body
            if src == nil {
                src = args?["arguments"] as? [String: Any]
            }
            if src == nil, let args {
                var lifted: [String: Any] = [:]
                for (k, v) in args {
                    if k == "body" || k == "pathParams" || k == "headers" || k == "baseUrl" || k == "arguments" { continue }
                    lifted[k] = v
                }
                src = lifted.isEmpty ? nil : lifted
            }
            guard var src else { return nil }
            var fields: [String: String] = [:]
            if let jsonMapJson = route.jsonMapJson,
               let data = jsonMapJson.data(using: .utf8),
               let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let rawFields = obj["fields"] as? [String: Any] {
                for (from, to) in rawFields {
                    if let to = to as? String { fields[from] = to }
                }
            }
            if fields.isEmpty { return src }
            var out: [String: Any] = [:]
            var mapped = Set<String>()
            for (from, to) in fields {
                if let value = src[from], !to.isEmpty {
                    out[to] = value
                    mapped.insert(from)
                }
            }
            for (k, v) in src where !mapped.contains(k) && out[k] == nil {
                out[k] = v
            }
            return out
        }

        return body
    }

    private func parseResponseBody(_ text: String) -> Any? {
        if text.isEmpty { return nil }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.hasPrefix("{") || trimmed.hasPrefix("[") {
            return PocketJSON.parseAny(text)
        }
        return text
    }
}
