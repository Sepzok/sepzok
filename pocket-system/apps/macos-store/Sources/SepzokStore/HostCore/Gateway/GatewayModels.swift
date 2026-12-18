import Foundation

public struct GatewayRoute {
    let name: String
    var method: String = "GET"
    var path: String = "/"
    var readOnly: Bool = false
    var confirmRequired: Bool = false
    var invokeStyle: String = ""
    var description: String = ""
    var inputSchemaJson: String?
    var jsonMapJson: String?

    func toPublicJson() -> [String: Any] {
        var o: [String: Any] = [
            "name": name,
            "method": method,
            "path": path,
            "readOnly": readOnly,
            "confirmRequired": confirmRequired,
            "invokeStyle": invokeStyle,
            "description": description,
        ]
        if let inputSchemaJson, !inputSchemaJson.isEmpty,
           let data = inputSchemaJson.data(using: .utf8),
           let schema = try? JSONSerialization.jsonObject(with: data) {
            o["inputSchema"] = schema
        }
        if let jsonMapJson, !jsonMapJson.isEmpty,
           let data = jsonMapJson.data(using: .utf8),
           let map = try? JSONSerialization.jsonObject(with: data) {
            o["jsonMap"] = map
        }
        return o
    }
}

public struct GatewayConnection {
    let id: String
    var type: String
    var enabled: Bool
    var label: String
    var baseUrl: String
    var credentialRef: String
    var routes: [GatewayRoute]
    var provider: String = "http"
    var defaultModel: String = ""
    var agentIndexUrl: String = ""
    var agentIndexPinned: Bool = false
    var templateRoutes: [GatewayRoute] = []
    var indexCode: String = ""
    var agentDocs: [ProviderDoc] = []

    func toPublicJson() -> [String: Any] {
        [
            "id": id,
            "type": type,
            "provider": provider,
            "enabled": enabled,
            "label": label,
            "baseUrl": baseUrl,
            "defaultModel": defaultModel,
            "credentialRef": credentialRef,
            "agentIndexUrl": agentIndexUrl,
            "agentIndexPinned": agentIndexPinned,
            "indexCode": indexCode,
            "agentDocs": agentDocs.map { ["path": $0.path, "title": $0.title] as [String: Any] },
            "routes": routes.map { $0.toPublicJson() },
        ]
    }
}

public struct GatewayGrant {
    var principal: String
    var connectionId: String
    var capabilities: [String]
    var enabled: Bool = true

    func toJson() -> [String: Any] {
        [
            "principal": principal,
            "connectionId": connectionId,
            "capabilities": capabilities,
            "enabled": enabled,
        ]
    }
}

public struct GatewayConfig {
    var port: Int = 18402
    var connections: [GatewayConnection] = []
    var grants: [GatewayGrant] = []

    func toPublicJson() -> [String: Any] {
        [
            "port": port,
            "connections": connections.map { $0.toPublicJson() },
            "grants": grants.map { $0.toJson() },
        ]
    }
}

public struct Credential {
    var type: String
    var token: String?
    var name: String?
    var value: String?
}

public struct InvokeHttpResult {
    let ok: Bool
    let status: Int
    let data: Any?
    let truncated: Bool
    let bytes: Int
}

public enum PocketJSON {
    static func stringify(_ value: Any, pretty: Bool = false) -> String {
        let opts: JSONSerialization.WritingOptions = pretty ? [.prettyPrinted, .sortedKeys] : []
        guard JSONSerialization.isValidJSONObject(wrapForJSON(value)),
              let data = try? JSONSerialization.data(withJSONObject: wrapForJSON(value), options: opts) else {
            return "{}"
        }
        return String(data: data, encoding: .utf8) ?? "{}"
    }

    static func parseObject(_ text: String) -> [String: Any] {
        guard let data = text.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return [:]
        }
        return obj
    }

    static func parseAny(_ text: String) -> Any? {
        guard let data = text.data(using: .utf8) else { return nil }
        return try? JSONSerialization.jsonObject(with: data)
    }

    private static func wrapForJSON(_ value: Any) -> Any {
        if let dict = value as? [String: Any] { return dict }
        if let arr = value as? [Any] { return arr }
        return value
    }
}

public enum GatewayJson {
    static func defaultConfig() -> GatewayConfig {
        let llm = GatewayConnection(
            id: "sepzok-llm",
            type: "http",
            enabled: false,
            label: "宿主 LLM（OpenAI 兼容）",
            baseUrl: GatewayPreset.baseUrl?() ?? "",
            credentialRef: "sepzok-llm",
            routes: [
                GatewayRoute(
                    name: "chat_completions",
                    method: "POST",
                    path: OpenAiProtocol.path?() ?? "",
                    readOnly: true,
                    confirmRequired: false,
                    invokeStyle: "openai_chat"
                ),
            ],
            provider: "openai_compat",
            defaultModel: GatewayPreset.defaultModel?() ?? ""
        )
        let web = GatewayConnection(
            id: "sepzok-web",
            type: "http",
            enabled: false,
            label: "联网搜索（随造云 / 腾讯 WSA）",
            baseUrl: "",
            credentialRef: "sepzok-web",
            routes: [
                GatewayRoute(
                    name: "web_search",
                    method: "POST",
                    path: "/web-search",
                    readOnly: true,
                    confirmRequired: false,
                    invokeStyle: "json_body"
                ),
                GatewayRoute(
                    name: "news_headlines",
                    method: "POST",
                    path: "/web-search/news",
                    readOnly: true,
                    confirmRequired: false,
                    invokeStyle: "json_body"
                ),
            ],
            provider: "sepzok_web_search"
        )
        let demo = GatewayConnection(
            id: "demo-http",
            type: "http",
            enabled: false,
            label: "示例 HTTP API",
            baseUrl: "https://httpbin.org",
            credentialRef: "",
            routes: [
                GatewayRoute(
                    name: "get_ip",
                    method: "GET",
                    path: "/ip",
                    readOnly: true,
                    confirmRequired: false
                ),
            ],
            provider: "http"
        )
        return GatewayConfig(connections: [llm, web, demo], grants: [])
    }

    static func ensureBuiltins(_ config: inout GatewayConfig) {
        OfficialIds.rewriteConfig(&config)
        let ids = Set(config.connections.map(\.id))
        let defaults = defaultConfig().connections
        if !ids.contains("sepzok-llm") {
            config.connections.insert(defaults[0], at: 0)
        }
        if !ids.contains("sepzok-web") {
            let idx = config.connections.firstIndex { $0.id == "sepzok-llm" } ?? -1
            let web = defaults.first { $0.id == "sepzok-web" }!
            config.connections.insert(web, at: idx >= 0 ? idx + 1 : 0)
        }
        if !ids.contains("demo-http") {
            let demo = defaults.first { $0.id == "demo-http" }!
            config.connections.append(demo)
        }
    }

    static func routeToJson(_ r: GatewayRoute) -> [String: Any] {
        var routeJson: [String: Any] = [
            "name": r.name,
            "method": r.method,
            "path": r.path,
            "readOnly": r.readOnly,
            "confirmRequired": r.confirmRequired,
            "invokeStyle": r.invokeStyle,
            "description": r.description,
        ]
        if let schemaJson = r.inputSchemaJson, !schemaJson.isEmpty,
           let data = schemaJson.data(using: .utf8),
           let schema = try? JSONSerialization.jsonObject(with: data) {
            routeJson["inputSchema"] = schema
        }
        if let jsonMapJson = r.jsonMapJson, !jsonMapJson.isEmpty,
           let data = jsonMapJson.data(using: .utf8),
           let map = try? JSONSerialization.jsonObject(with: data) {
            routeJson["jsonMap"] = map
        }
        return routeJson
    }

    static func parseRouteList(_ rs: [[String: Any]]?) -> [GatewayRoute] {
        guard let rs else { return [] }
        return rs.map { r in
            var schemaJson: String?
            if let schema = r["inputSchema"] { schemaJson = PocketJSON.stringify(schema) }
            return GatewayRoute(
                name: r["name"] as? String ?? "",
                method: r["method"] as? String ?? "GET",
                path: r["path"] as? String ?? "/",
                readOnly: r["readOnly"] as? Bool ?? false,
                confirmRequired: r["confirmRequired"] as? Bool ?? false,
                invokeStyle: r["invokeStyle"] as? String ?? "",
                description: r["description"] as? String ?? "",
                inputSchemaJson: schemaJson,
                jsonMapJson: r["jsonMap"].map { PocketJSON.stringify($0) }
            )
        }
    }

    static func parseDocList(_ raw: Any?) -> [ProviderDoc] {
        guard let arr = raw as? [Any] else { return [] }
        return arr.compactMap { item in
            if let s = item as? String { return ProviderDoc(path: s) }
            if let obj = item as? [String: Any] {
                return ProviderDoc(path: obj["path"] as? String ?? "", title: obj["title"] as? String ?? "")
            }
            return nil
        }
    }

    static func parseConfig(_ raw: String) -> GatewayConfig {
        let obj = PocketJSON.parseObject(raw)
        var connections: [GatewayConnection] = []
        let conns = obj["connections"] as? [[String: Any]] ?? []
        for c in conns {
            var routes: [GatewayRoute] = []
            let rs = c["routes"] as? [[String: Any]] ?? []
            for r in rs {
                var schemaJson: String?
                if let schema = r["inputSchema"] {
                    schemaJson = PocketJSON.stringify(schema)
                }
                routes.append(GatewayRoute(
                    name: r["name"] as? String ?? "",
                    method: r["method"] as? String ?? "GET",
                    path: r["path"] as? String ?? "/",
                    readOnly: r["readOnly"] as? Bool ?? false,
                    confirmRequired: r["confirmRequired"] as? Bool ?? false,
                    invokeStyle: r["invokeStyle"] as? String ?? "",
                    description: r["description"] as? String ?? "",
                    inputSchemaJson: schemaJson,
                    jsonMapJson: r["jsonMap"].map { PocketJSON.stringify($0) }
                ))
            }
            connections.append(GatewayConnection(
                id: c["id"] as? String ?? "",
                type: c["type"] as? String ?? "http",
                enabled: c["enabled"] as? Bool ?? true,
                label: c["label"] as? String ?? (c["id"] as? String ?? ""),
                baseUrl: c["baseUrl"] as? String ?? "",
                credentialRef: c["credentialRef"] as? String ?? "",
                routes: routes,
                provider: c["provider"] as? String ?? "http",
                defaultModel: c["defaultModel"] as? String ?? "",
                agentIndexUrl: c["agentIndexUrl"] as? String ?? "",
                agentIndexPinned: c["agentIndexPinned"] as? Bool ?? false,
                templateRoutes: Self.parseRouteList(c["templateRoutes"] as? [[String: Any]]),
                indexCode: c["indexCode"] as? String ?? "",
                agentDocs: Self.parseDocList(c["agentDocs"])
            ))
        }
        var grants: [GatewayGrant] = []
        let gs = obj["grants"] as? [[String: Any]] ?? []
        for g in gs {
            grants.append(GatewayGrant(
                principal: g["principal"] as? String ?? "",
                connectionId: g["connectionId"] as? String ?? "",
                capabilities: g["capabilities"] as? [String] ?? [],
                enabled: g["enabled"] as? Bool ?? true
            ))
        }
        var config = GatewayConfig(
            port: obj["port"] as? Int ?? 18402,
            connections: connections,
            grants: grants
        )
        ensureBuiltins(&config)
        return config
    }

    static func configToStorage(_ config: GatewayConfig) -> String {
        var conns: [[String: Any]] = []
        for c in config.connections {
            var routes: [[String: Any]] = []
            for r in c.routes {
                var routeJson: [String: Any] = [
                    "name": r.name,
                    "method": r.method,
                    "path": r.path,
                    "readOnly": r.readOnly,
                    "confirmRequired": r.confirmRequired,
                    "invokeStyle": r.invokeStyle,
                    "description": r.description,
                ]
                if let schemaJson = r.inputSchemaJson, !schemaJson.isEmpty,
                   let data = schemaJson.data(using: .utf8),
                   let schema = try? JSONSerialization.jsonObject(with: data) {
                    routeJson["inputSchema"] = schema
                }
                if let jsonMapJson = r.jsonMapJson, !jsonMapJson.isEmpty,
                   let data = jsonMapJson.data(using: .utf8),
                   let map = try? JSONSerialization.jsonObject(with: data) {
                    routeJson["jsonMap"] = map
                }
                routes.append(routeJson)
            }
            conns.append([
                "id": c.id,
                "type": c.type,
                "provider": c.provider,
                "enabled": c.enabled,
                "label": c.label,
                "baseUrl": c.baseUrl,
                "defaultModel": c.defaultModel,
                "credentialRef": c.credentialRef,
                "agentIndexUrl": c.agentIndexUrl,
                "agentIndexPinned": c.agentIndexPinned,
                "indexCode": c.indexCode,
                "templateRoutes": c.templateRoutes.map { Self.routeToJson($0) },
                "agentDocs": c.agentDocs.map { ["path": $0.path, "title": $0.title] as [String: Any] },
                "routes": routes,
            ])
        }
        let grants = config.grants.map { $0.toJson() }
        return PocketJSON.stringify(["port": config.port, "connections": conns, "grants": grants], pretty: true) + "\n"
    }

    static func parseCredentials(_ raw: String) -> [String: Credential] {
        var out: [String: Credential] = [:]
        let obj = PocketJSON.parseObject(raw)
        for (ref, val) in obj {
            guard let c = val as? [String: Any] else { continue }
            var value = c["value"] as? String
            if (value ?? "").isEmpty, (c["type"] as? String) == "headers",
               let headersObj = c["headers"] {
                value = PocketJSON.stringify(headersObj)
            }
            out[ref] = Credential(
                type: c["type"] as? String ?? "bearer",
                token: c["token"] as? String,
                name: c["name"] as? String,
                value: value
            )
        }
        return out
    }

    static func credentialsToStorage(_ creds: [String: Credential]) -> String {
        var obj: [String: Any] = [:]
        for (ref, c) in creds {
            var item: [String: Any] = ["type": c.type]
            if let token = c.token { item["token"] = token }
            if let name = c.name { item["name"] = name }
            if let value = c.value { item["value"] = value }
            obj[ref] = item
        }
        return PocketJSON.stringify(obj, pretty: true) + "\n"
    }
}
