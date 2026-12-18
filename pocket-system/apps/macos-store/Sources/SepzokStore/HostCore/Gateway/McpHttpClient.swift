import Foundation

public final class McpHttpClient {
    private static let protocolVersion = "2024-11-05"
    private static let maxResponseBytes = 64 * 1024

    private let session: URLSession
    private var nextId: Int64 = 1
    private let idLock = NSLock()

    public init(session: URLSession = .shared) {
        self.session = session
    }

    func listTools(_ connection: GatewayConnection, _ credentials: [String: Credential]) throws -> [GatewayRoute] {
        try initialize(connection, credentials)
        let result = try rpc(connection, credentials, "tools/list", [:])
        let tools = result["tools"] as? [[String: Any]] ?? []
        return tools.compactMap { Self.routeFromTool($0) }
    }

    func callTool(
        _ connection: GatewayConnection,
        _ route: GatewayRoute,
        _ credentials: [String: Credential],
        _ args: [String: Any]?
    ) throws -> InvokeHttpResult {
        try initialize(connection, credentials)
        let toolArgs = Self.extractToolArguments(args)
        let params: [String: Any] = ["name": route.name, "arguments": toolArgs]
        let result = try rpc(connection, credentials, "tools/call", params)
        let encoded = PocketJSON.stringify(result).data(using: .utf8) ?? Data()
        let truncated = encoded.count > Self.maxResponseBytes
        let data: Any
        if truncated {
            let slice = encoded.prefix(Self.maxResponseBytes)
            data = PocketJSON.parseAny(String(data: Data(slice), encoding: .utf8) ?? "") ?? String(data: Data(slice), encoding: .utf8) ?? ""
        } else {
            data = result
        }
        return InvokeHttpResult(ok: true, status: 200, data: data, truncated: truncated, bytes: encoded.count)
    }

    private func initialize(_ connection: GatewayConnection, _ credentials: [String: Credential]) throws {
        _ = try rpc(connection, credentials, "initialize", [
            "protocolVersion": Self.protocolVersion,
            "capabilities": [:] as [String: Any],
            "clientInfo": ["name": "pocket-mobile-gateway", "version": "1.0.0"],
        ])
        try? postNotification(connection, credentials, "notifications/initialized", [:])
    }

    private func rpc(_ connection: GatewayConnection, _ credentials: [String: Credential], _ method: String, _ params: [String: Any]) throws -> [String: Any] {
        idLock.lock()
        let id = nextId
        nextId += 1
        idLock.unlock()

        let body: [String: Any] = [
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
            "params": params,
        ]
        let res = try post(connection, credentials, body, expectJsonRpcResponse: true)
        if let err = res["error"] as? [String: Any] {
            let code = err["code"].map { " [\($0)]" } ?? ""
            let message = err["message"] as? String ?? String(describing: err)
            throw NSError(domain: "McpHttpClient", code: 502, userInfo: [NSLocalizedDescriptionKey: "MCP JSON-RPC 错误\(code)：\(message)"])
        }
        return res["result"] as? [String: Any] ?? [:]
    }

    private func postNotification(_ connection: GatewayConnection, _ credentials: [String: Credential], _ method: String, _ params: [String: Any]) throws {
        let body: [String: Any] = ["jsonrpc": "2.0", "method": method, "params": params]
        _ = try post(connection, credentials, body, expectJsonRpcResponse: false)
    }

    private func post(_ connection: GatewayConnection, _ credentials: [String: Credential], _ body: [String: Any], expectJsonRpcResponse: Bool) throws -> [String: Any] {
        let endpoint = try Self.endpoint(connection)
        guard let url = URL(string: endpoint) else {
            throw NSError(domain: "McpHttpClient", code: 400, userInfo: [NSLocalizedDescriptionKey: "无效 MCP URL"])
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json, text/event-stream", forHTTPHeaderField: "Accept")
        request.setValue(Self.protocolVersion, forHTTPHeaderField: "MCP-Protocol-Version")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        Self.applyCredentialHeaders(&request, connection, credentials)

        var responseData = Data()
        var statusCode = 500
        var contentType = ""
        let sem = DispatchSemaphore(value: 0)
        var postError: Error?

        let task = session.dataTask(with: request) { data, response, error in
            defer { sem.signal() }
            if let error {
                postError = error
                return
            }
            statusCode = (response as? HTTPURLResponse)?.statusCode ?? 500
            contentType = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Type")?.lowercased() ?? ""
            responseData = data ?? Data()
        }
        task.resume()
        sem.wait()

        if let postError { throw postError }

        if statusCode == 401 {
            throw NSError(domain: "McpHttpClient", code: 401, userInfo: [NSLocalizedDescriptionKey: "MCP 鉴权失败（HTTP 401）"])
        }
        if contentType.contains("text/event-stream") {
            throw NSError(domain: "McpHttpClient", code: 400, userInfo: [NSLocalizedDescriptionKey: "手机端 MCP 不支持 SSE 运输；请使用 Streamable HTTP 并返回 application/json"])
        }
        if !expectJsonRpcResponse && statusCode == 202 {
            return [:]
        }
        let text = String(data: responseData, encoding: .utf8) ?? ""
        if !(200..<300).contains(statusCode) {
            let snippet = text.isEmpty ? "" : "：\(String(text.prefix(400)))"
            throw NSError(domain: "McpHttpClient", code: statusCode, userInfo: [NSLocalizedDescriptionKey: "MCP HTTP \(statusCode)\(snippet)"])
        }
        if text.isEmpty { return [:] }
        guard let obj = PocketJSON.parseAny(text) as? [String: Any] else {
            throw NSError(domain: "McpHttpClient", code: 502, userInfo: [NSLocalizedDescriptionKey: "MCP 响应不是合法 JSON"])
        }
        return obj
    }

    static func endpoint(_ connection: GatewayConnection) throws -> String {
        let url = connection.baseUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        if url.isEmpty {
            throw NSError(domain: "McpHttpClient", code: 400, userInfo: [NSLocalizedDescriptionKey: "MCP 连接 \(connection.id) 缺少 url/baseUrl"])
        }
        let lower = url.lowercased()
        if !lower.hasPrefix("http://") && !lower.hasPrefix("https://") {
            throw NSError(domain: "McpHttpClient", code: 400, userInfo: [NSLocalizedDescriptionKey: "手机端 MCP 仅支持 http(s) URL（当前：\(url)）"])
        }
        return url.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    }

    static func applyCredentialHeaders(_ request: inout URLRequest, _ connection: GatewayConnection, _ credentials: [String: Credential]) {
        let ref = connection.credentialRef
        if ref.isEmpty { return }
        guard let cred = credentials[ref] else { return }
        switch cred.type {
        case "headers":
            if let map = try? parseHeadersCredential(cred) {
                for (k, v) in map where !k.isEmpty {
                    request.setValue(v, forHTTPHeaderField: k)
                }
            }
        case "bearer":
            if let token = cred.token, !token.isEmpty {
                request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            }
        case "header":
            if let name = cred.name, !name.isEmpty {
                request.setValue(cred.value ?? "", forHTTPHeaderField: name)
            }
        default:
            break
        }
    }

    static func parseHeadersCredential(_ cred: Credential) throws -> [String: String] {
        if cred.type != "headers" { return [:] }
        let raw = cred.value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if raw.isEmpty { return [:] }
        guard let data = raw.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw NSError(domain: "McpHttpClient", code: 400, userInfo: [NSLocalizedDescriptionKey: "MCP 凭证 headers 不是合法 JSON 对象"])
        }
        var out: [String: String] = [:]
        for (k, v) in obj {
            out[k] = String(describing: v)
        }
        return out
    }

    static func isReadOnlyToolName(_ name: String) -> Bool {
        let patterns = [
            "^(list_|get_|search_|read_|find_|query_)",
            "_(list|get|search|read)$",
        ]
        for p in patterns {
            if name.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil {
                return true
            }
        }
        return false
    }

    static func routeFromTool(_ tool: [String: Any]) -> GatewayRoute? {
        let name = (tool["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if name.isEmpty { return nil }
        let readOnly = isReadOnlyToolName(name)
        let description = String((tool["description"] as? String ?? "").prefix(500))
        var schemaJson: String?
        if let schema = tool["inputSchema"] {
            schemaJson = PocketJSON.stringify(schema)
        }
        return GatewayRoute(
            name: name,
            method: "POST",
            path: "/",
            readOnly: readOnly,
            confirmRequired: !readOnly,
            invokeStyle: "mcp_tools_call",
            description: description,
            inputSchemaJson: schemaJson
        )
    }

    static func extractToolArguments(_ args: [String: Any]?) -> [String: Any] {
        guard let args else { return [:] }
        if let nested = args["arguments"] as? [String: Any] { return nested }
        if let body = args["body"] as? [String: Any] { return body }
        var out: [String: Any] = [:]
        for (k, v) in args where k != "baseUrl" && k != "query" && k != "arguments" && k != "body" {
            out[k] = v
        }
        return out
    }
}
