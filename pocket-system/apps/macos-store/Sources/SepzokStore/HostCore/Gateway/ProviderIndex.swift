import Foundation

public struct ProviderDoc {
    var path: String
    var title: String = ""
}

public enum ProviderIndex {
    static let absent = "index_absent"
    static let invalid = "index_invalid"
    static let crossOrigin = "index_cross_origin"
    static let fetchFailed = "index_fetch_failed"
    private static let httpStyles: Set<String> = ["json_body", "json_map", "openai_chat", "anthropic_messages"]
    private static let writeMethods: Set<String> = ["POST", "PUT", "PATCH", "DELETE"]

    struct Table {
        var routes: [GatewayRoute]
        var docs: [ProviderDoc]
    }

    struct Refresh {
        var ok: Bool
        var code: String
        var connection: GatewayConnection
    }

    static func originOf(_ url: String) -> String {
        guard let uri = URL(string: url), let scheme = uri.scheme, let host = uri.host else { return "" }
        if let port = uri.port { return "\(scheme)://\(host):\(port)" }
        return "\(scheme)://\(host)"
    }

    static func isSameOrigin(_ a: String, _ b: String) -> Bool {
        let oa = originOf(a)
        let ob = originOf(b)
        return !oa.isEmpty && oa == ob
    }

    static func resolveIndexUrl(baseUrl: String, agentIndexUrl: String = "", pinned: Bool = false) throws -> String {
        let explicit = agentIndexUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        if !explicit.isEmpty {
            if originOf(explicit).isEmpty {
                throw NSError(domain: "ProviderIndex", code: 1, userInfo: [
                    NSLocalizedDescriptionKey: "agentIndexUrl 不是合法 URL",
                    "code": invalid,
                ])
            }
            if !pinned && !baseUrl.isEmpty && !isSameOrigin(explicit, baseUrl) {
                throw NSError(domain: "ProviderIndex", code: 2, userInfo: [
                    NSLocalizedDescriptionKey: "未钉死的跨源索引 URL",
                    "code": crossOrigin,
                ])
            }
            return explicit
        }
        let origin = originOf(baseUrl)
        if origin.isEmpty {
            throw NSError(domain: "ProviderIndex", code: 3, userInfo: [
                NSLocalizedDescriptionKey: "无索引 URL",
                "code": absent,
            ])
        }
        return "\(origin)/.well-known/agent-capabilities.json"
    }

    static func parseTable(_ text: String) throws -> Table {
        guard let obj = PocketJSON.parseAny(text) as? [String: Any] else {
            throw indexError(invalid, "索引不是 JSON")
        }
        if looksLikeMcp(obj) { throw indexError(invalid, "拒绝 MCP tools/call 信封") }
        guard let routesRaw = obj["routes"] as? [[String: Any]] else {
            throw indexError(invalid, "缺少 routes[]")
        }
        let routes = try routesRaw.map { try parseRoute($0) }
        return Table(routes: routes, docs: try parseDocs(obj["docs"]))
    }

    static func refresh(_ connection: GatewayConnection, get: (String) throws -> (Int, String)) -> Refresh {
        if connection.type == "mcp" {
            return Refresh(ok: false, code: invalid, connection: connection)
        }
        let template = connection.templateRoutes.isEmpty ? connection.routes : connection.templateRoutes
        let keep = connection.routes.isEmpty ? template : connection.routes
        let url: String
        do {
            url = try resolveIndexUrl(
                baseUrl: connection.baseUrl,
                agentIndexUrl: connection.agentIndexUrl,
                pinned: connection.agentIndexPinned
            )
        } catch {
            let code = (error as NSError).userInfo["code"] as? String ?? invalid
            var next = connection
            next.templateRoutes = template
            next.routes = code == absent ? template : keep
            next.indexCode = code
            next.agentDocs = []
            return Refresh(ok: false, code: code, connection: next)
        }
        let pair: (Int, String)
        do {
            pair = try get(url)
        } catch {
            var next = connection
            next.templateRoutes = template
            next.routes = keep
            next.indexCode = fetchFailed
            return Refresh(ok: false, code: fetchFailed, connection: next)
        }
        if pair.0 == 404 {
            var next = connection
            next.templateRoutes = template
            next.routes = template
            next.indexCode = absent
            next.agentDocs = []
            return Refresh(ok: false, code: absent, connection: next)
        }
        if pair.0 < 200 || pair.0 > 299 {
            var next = connection
            next.templateRoutes = template
            next.routes = keep
            next.indexCode = invalid
            return Refresh(ok: false, code: invalid, connection: next)
        }
        do {
            let table = try parseTable(pair.1)
            var next = connection
            next.templateRoutes = template
            next.routes = table.routes
            next.indexCode = ""
            next.agentDocs = table.docs
            return Refresh(ok: true, code: "", connection: next)
        } catch {
            let code = (error as NSError).userInfo["code"] as? String ?? invalid
            var next = connection
            next.templateRoutes = template
            next.routes = keep
            next.indexCode = code
            return Refresh(ok: false, code: code, connection: next)
        }
    }

    static func httpGet(_ urlString: String) throws -> (Int, String) {
        guard let url = URL(string: urlString) else {
            throw indexError(invalid, "agentIndexUrl 不是合法 URL")
        }
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.timeoutInterval = 8
        let sem = DispatchSemaphore(value: 0)
        var status = 500
        var body = Data()
        var err: Error?
        URLSession.shared.dataTask(with: request) { data, response, error in
            defer { sem.signal() }
            if let error { err = error; return }
            status = (response as? HTTPURLResponse)?.statusCode ?? 500
            body = data ?? Data()
        }.resume()
        sem.wait()
        if let err { throw err }
        let slice = body.count > 64 * 1024 ? body.prefix(64 * 1024) : body[...]
        return (status, String(data: Data(slice), encoding: .utf8) ?? "")
    }

    private static func indexError(_ code: String, _ message: String) -> NSError {
        NSError(domain: "ProviderIndex", code: 1, userInfo: [
            NSLocalizedDescriptionKey: message,
            "code": code,
        ])
    }

    private static func looksLikeMcp(_ obj: [String: Any]) -> Bool {
        if obj["jsonrpc"] != nil { return true }
        let method = obj["method"] as? String ?? ""
        if method == "tools/call" || method == "tools/list" { return true }
        if let params = obj["params"] as? [String: Any], params["name"] != nil, obj["routes"] == nil {
            return true
        }
        return obj["tools"] != nil && obj["routes"] == nil
    }

    private static func relativePath(_ raw: String, _ field: String) throws -> String {
        let path = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if path.isEmpty { throw indexError(invalid, "缺少 \(field)") }
        if path.contains("://") || path.hasPrefix("//") {
            throw indexError(invalid, "\(field) 必须是相对路径")
        }
        if !path.hasPrefix("/") { throw indexError(invalid, "\(field) 须以 / 开头") }
        return path
    }

    private static func parseRoute(_ row: [String: Any]) throws -> GatewayRoute {
        try assertNoUrlParam(row)
        let name = (row["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if name.isEmpty { throw indexError(invalid, "缺少 name") }
        let invokeStyle = (row["invokeStyle"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if invokeStyle.isEmpty || invokeStyle == "mcp_tools_call" || !httpStyles.contains(invokeStyle) {
            throw indexError(invalid, "未知 invokeStyle：\(invokeStyle)")
        }
        var method = (row["method"] as? String ?? "GET").trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        if method.isEmpty { method = "GET" }
        let path = try relativePath(row["path"] as? String ?? "", "path")
        let readOnly = row["readOnly"] as? Bool ?? false
        var confirm = row["confirmRequired"] as? Bool ?? false
        if writeMethods.contains(method) && row["confirmRequired"] == nil && !readOnly {
            confirm = true
        }
        var schemaJson: String?
        if let schema = row["inputSchema"] { schemaJson = PocketJSON.stringify(schema) }
        var mapJson: String?
        if let map = row["jsonMap"] { mapJson = PocketJSON.stringify(map) }
        return GatewayRoute(
            name: name,
            method: method,
            path: path,
            readOnly: readOnly,
            confirmRequired: confirm,
            invokeStyle: invokeStyle,
            description: row["description"] as? String ?? "",
            inputSchemaJson: schemaJson,
            jsonMapJson: mapJson
        )
    }

    private static func parseDocs(_ raw: Any?) throws -> [ProviderDoc] {
        guard let raw else { return [] }
        guard let arr = raw as? [Any] else { throw indexError(invalid, "docs 必须是数组") }
        return try arr.enumerated().map { i, item in
            if let s = item as? String {
                return ProviderDoc(path: try relativePath(s, "docs[\(i)]"))
            }
            if let obj = item as? [String: Any] {
                return ProviderDoc(
                    path: try relativePath(obj["path"] as? String ?? "", "docs[\(i)].path"),
                    title: obj["title"] as? String ?? ""
                )
            }
            throw indexError(invalid, "docs[\(i)] 非法")
        }
    }

    private static func hasUrlKey(_ obj: Any?) -> Bool {
        guard let obj = obj as? [String: Any] else { return false }
        return obj["url"] != nil
    }

    static func assertNoUrlParam(_ row: [String: Any]) throws {
        if row["url"] != nil { throw indexError(invalid, "禁止参数 url") }
        if let schema = row["inputSchema"] as? [String: Any], hasUrlKey(schema["properties"]) {
            throw indexError(invalid, "禁止参数 url")
        }
        if hasUrlKey(row["jsonMap"]) { throw indexError(invalid, "禁止参数 url") }
    }

    static func registerPath(_ pathRaw: String, baseUrl: String) throws -> String {
        let origin = originOf(baseUrl)
        if origin.isEmpty { throw indexError(invalid, "连接缺少 baseUrl") }
        let raw = pathRaw.trimmingCharacters(in: .whitespacesAndNewlines)
        if raw.isEmpty { throw indexError(invalid, "缺少 path") }
        if raw.contains("://") || raw.hasPrefix("//") {
            if !isSameOrigin(raw, baseUrl) {
                throw indexError(crossOrigin, "path 必须与连接同源")
            }
            guard let uri = URL(string: raw) else { throw indexError(invalid, "path 不是合法 URL") }
            let path = uri.path.isEmpty ? "/" : uri.path
            if let query = uri.query, !query.isEmpty { return "\(path)?\(query)" }
            return path
        }
        return try relativePath(raw, "path")
    }

    static func parseRegisterRoute(_ row: [String: Any], baseUrl: String) throws -> GatewayRoute {
        try assertNoUrlParam(row)
        var copy = row
        copy["path"] = try registerPath(row["path"] as? String ?? "", baseUrl: baseUrl)
        return try parseRoute(copy)
    }

    struct Register {
        var ok: Bool
        var code: String
        var error: String
        var names: [String]
        var connection: GatewayConnection
    }

    struct Docs {
        var ok: Bool
        var empty: Bool
        var code: String
        var message: String
        var docs: [[String: Any]]
    }

    static func registerRoutes(_ connection: GatewayConnection, _ routesRaw: Any?) -> Register {
        if connection.type == "mcp" {
            return Register(ok: false, code: invalid, error: "仅 HTTP 连接可登记路由", names: [], connection: connection)
        }
        guard let rows = routesRaw as? [[String: Any]], !rows.isEmpty else {
            return Register(ok: false, code: invalid, error: "需要 routes[]", names: [], connection: connection)
        }
        var parsed: [GatewayRoute] = []
        do {
            parsed = try rows.map { try parseRegisterRoute($0, baseUrl: connection.baseUrl) }
        } catch {
            let ns = error as NSError
            return Register(
                ok: false,
                code: ns.userInfo["code"] as? String ?? invalid,
                error: ns.localizedDescription,
                names: [],
                connection: connection
            )
        }
        var byName: [String: GatewayRoute] = [:]
        for route in connection.routes { byName[route.name] = route }
        for route in parsed { byName[route.name] = route }
        var next = connection
        if next.type.isEmpty { next.type = "http" }
        next.routes = Array(byName.values)
        return Register(ok: true, code: "", error: "", names: parsed.map(\.name), connection: next)
    }

    static func docsOrigin(_ connection: GatewayConnection) -> String {
        let explicit = connection.agentIndexUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        if !explicit.isEmpty {
            let origin = originOf(explicit)
            if !origin.isEmpty { return origin }
        }
        return originOf(connection.baseUrl)
    }

    static func readDocs(_ connection: GatewayConnection, get: (String) throws -> (Int, String)) -> Docs {
        if connection.type == "mcp" {
            return Docs(ok: false, empty: true, code: invalid, message: "仅 HTTP 连接可读取提供方说明书", docs: [])
        }
        if connection.agentDocs.isEmpty {
            return Docs(
                ok: true,
                empty: true,
                code: "docs_none",
                message: "无提供方说明书。请用 list_capabilities 里该连接的 schema 调用；不要因此判断连接失败。",
                docs: []
            )
        }
        let origin = docsOrigin(connection)
        if origin.isEmpty {
            return Docs(ok: false, empty: true, code: invalid, message: "连接缺少可解析的说明书源", docs: [])
        }
        var out: [[String: Any]] = []
        for doc in connection.agentDocs {
            let rel: String
            do {
                rel = try relativePath(doc.path, "docs.path")
            } catch {
                return Docs(ok: false, empty: false, code: invalid, message: error.localizedDescription, docs: [])
            }
            let pair: (Int, String)
            do {
                pair = try get("\(origin)\(rel)")
            } catch {
                return Docs(ok: false, empty: false, code: "docs_fetch_failed", message: "无法读取说明书 \(rel)", docs: [])
            }
            if pair.0 == 404 { continue }
            if pair.0 < 200 || pair.0 >= 300 {
                return Docs(ok: false, empty: false, code: "docs_fetch_failed", message: "说明书 \(rel) 返回 HTTP \(pair.0)", docs: [])
            }
            out.append([
                "path": rel,
                "title": doc.title,
                "text": pair.1,
                "truncated": pair.1.utf8.count >= 32 * 1024,
            ])
        }
        if out.isEmpty {
            return Docs(
                ok: true,
                empty: true,
                code: "docs_none",
                message: "无提供方说明书。请用 list_capabilities 里该连接的 schema 调用；不要因此判断连接失败。",
                docs: []
            )
        }
        return Docs(ok: true, empty: false, code: "", message: "", docs: out)
    }
}
