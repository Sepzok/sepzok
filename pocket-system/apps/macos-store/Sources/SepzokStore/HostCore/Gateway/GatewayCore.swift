import Foundation

public final class GatewayCore {
    public static let version = "1.0.0-macos"
    public static let nativeBaseUrl = "native://mac-gateway"

    private let store: GatewayStore
    private let policy = GatewayPolicy()
    private let rateLimit = GatewayRateLimit()
    private let invoker = HttpInvoker()
    private let mcpClient = McpHttpClient()
    private let audit: GatewayAudit
    private let onStreamEvent: (([String: Any]) -> Void)?
    private var activeStreams: [String: URLSessionDataTask] = [:]
    private let streamLock = NSLock()
    private let streamQueue = DispatchQueue(label: "app.sepzok.runtime.mac.gateway.stream", attributes: .concurrent)

    public init(onStreamEvent: (([String: Any]) -> Void)? = nil) {
        self.store = GatewayStore()
        self.audit = GatewayAudit(store)
        self.onStreamEvent = onStreamEvent
    }

    var versionString: String { Self.version }

    func hostSessionSecret() -> String { store.hostSessionSecret }

    public func rpc(secret: String?, principal: String?, method: String, bodyJson: String?) -> String {
        var body = bodyJson.flatMap { $0.isEmpty ? nil : PocketJSON.parseObject($0) } ?? [:]
        if method != "grants.upsert" && method != "grants.revoke" {
            body.removeValue(forKey: "principal")
        }
        switch method {
        case "health":
            return ok(200, healthBody())
        case "pair":
            return handlePair(secret)
        default:
            if !authorize(secret) {
                return err(401, "未授权：需要 host session secret")
            }
            return dispatchAuthed(method, principal, body)
        }
    }

    private func dispatchAuthed(_ method: String, _ principalParam: String?, _ body: [String: Any]) -> String {
        switch method {
        case "config.get":
            return ok(200, store.config.toPublicJson())
        case "connections.toggle":
            do {
                let connectionId = body["connectionId"] as? String ?? ""
                let enabled = body["enabled"] as? Bool ?? false
                try store.mutateConfig { config in
                    try policy.setConnectionEnabled(&config, connectionId, enabled)
                }
                audit.append(["action": "connection.toggle", "connectionId": connectionId, "enabled": enabled])
                return ok(200, ["ok": true])
            } catch {
                return err(400, error.localizedDescription)
            }
        case "connections.upsert":
            do {
                let connBody = body["connection"] as? [String: Any] ?? body
                var saved: GatewayConnection!
                try store.mutateConfig { config in
                    saved = try policy.upsertConnection(&config, connBody)
                }
                audit.append(["action": "connection.upsert", "connectionId": saved.id])
                return ok(200, ["ok": true, "connection": saved.toPublicJson()])
            } catch {
                return err(400, error.localizedDescription)
            }
        case "connections.delete":
            let connectionId = (body["connectionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if connectionId.isEmpty { return err(400, "需要 connectionId") }
            if connectionId == "sepzok-llm" { return err(400, "不能删除内置 sepzok-llm 连接") }
            var removedConn = 0
            var removedGrants = 0
            do {
                try store.mutateConfig { config in
                    (removedConn, removedGrants) = policy.deleteConnection(&config, connectionId)
                }
            } catch {
                return err(500, error.localizedDescription)
            }
            audit.append([
                "action": "connection.delete",
                "connectionId": connectionId,
                "removedConnections": removedConn,
                "removedGrants": removedGrants,
            ])
            return ok(200, ["ok": true, "removedConnections": removedConn, "removedGrants": removedGrants])
        case "connections.probe":
            return probeConnection(body)
        case "grants.upsert":
            let grantPrincipal = (body["principal"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let connectionId = (body["connectionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if grantPrincipal.isEmpty { return err(400, "grants.upsert 需要 body.principal（授权主体，如 app:{id}）") }
            if connectionId.isEmpty { return err(400, "grants.upsert 需要 body.connectionId") }
            if GatewayPolicy.sanitizePrincipal(grantPrincipal) == nil {
                return err(400, "无效的 principal：\(grantPrincipal)")
            }
            let caps = body["capabilities"] as? [String] ?? []
            do {
                try store.mutateConfig { config in
                    policy.upsertGrant(&config, GatewayGrant(
                        principal: grantPrincipal,
                        connectionId: connectionId,
                        capabilities: caps,
                        enabled: body["enabled"] as? Bool ?? true
                    ))
                }
            } catch {
                return err(500, error.localizedDescription)
            }
            audit.append([
                "action": "grant.upsert",
                "principal": grantPrincipal,
                "connectionId": connectionId,
                "capabilities": caps,
            ])
            return ok(200, ["ok": true])
        case "grants.revoke":
            let principal = (body["principal"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if principal.isEmpty { return err(400, "grants.revoke 需要 body.principal") }
            var removed = 0
            do {
                try store.mutateConfig { config in
                    removed = policy.revokePrincipalGrants(&config, principal)
                }
            } catch {
                return err(500, error.localizedDescription)
            }
            audit.append(["action": "grant.revoke", "principal": principal, "removed": removed])
            return ok(200, ["ok": true, "removed": removed])
        case "credentials.upsert":
            let ref = body["ref"] as? String ?? ""
            guard let credObj = body["credential"] as? [String: Any], !ref.isEmpty else {
                return err(400, "需要 ref 与 credential")
            }
            var value = credObj["value"] as? String
            if (value ?? "").isEmpty, (credObj["type"] as? String) == "headers",
               let headersObj = credObj["headers"] {
                value = PocketJSON.stringify(headersObj)
            }
            let credential = Credential(
                type: credObj["type"] as? String ?? "bearer",
                token: credObj["token"] as? String,
                name: credObj["name"] as? String,
                value: value
            )
            do {
                try store.upsertCredential(ref, credential: credential)
            } catch {
                return err(500, error.localizedDescription)
            }
            audit.append(["action": "credential.upsert", "ref": ref])
            return ok(200, ["ok": true])
        case "http.indexRefresh":
            let connectionId = (body["connectionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if connectionId.isEmpty { return err(400, "需要 connectionId") }
            guard let conn = store.config.connections.first(where: { $0.id == connectionId }) else {
                return err(404, "未知连接：\(connectionId)")
            }
            if conn.type == "mcp" { return err(400, "仅 HTTP 连接可刷新索引") }
            let result = ProviderIndex.refresh(conn) { url in try ProviderIndex.httpGet(url) }
            do {
                try store.mutateConfig { config in
                    if let idx = config.connections.firstIndex(where: { $0.id == connectionId }) {
                        config.connections[idx] = result.connection
                    }
                }
            } catch {
                return err(500, error.localizedDescription)
            }
            audit.append([
                "action": "http.indexRefresh",
                "connectionId": connectionId,
                "code": result.code,
                "ok": result.ok,
            ])
            return ok(200, [
                "ok": result.ok,
                "code": result.code,
                "connection": result.connection.toPublicJson(),
            ])
        case "http.readDocs":
            guard let principal = GatewayPolicy.sanitizePrincipal(principalParam) else {
                return err(400, "缺少或无效的 principal")
            }
            let connectionId = (body["connectionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if connectionId.isEmpty { return err(400, "需要 connectionId") }
            guard let conn = store.config.connections.first(where: { $0.id == connectionId }) else {
                return err(404, "未知连接：\(connectionId)")
            }
            if !policy.hasConnectionGrant(store.config, principal, connectionId) {
                return err(403, "未授权：\(principal) → \(connectionId)")
            }
            if conn.type == "mcp" { return err(400, "仅 HTTP 连接可读取提供方说明书") }
            let result = ProviderIndex.readDocs(conn) { url in try ProviderIndex.httpGet(url) }
            return ok(200, [
                "ok": result.ok,
                "empty": result.empty,
                "code": result.code,
                "message": result.message,
                "docs": result.docs,
            ])
        case "http.registerRoutes":
            guard let principal = GatewayPolicy.sanitizePrincipal(principalParam) else {
                return err(400, "缺少或无效的 principal")
            }
            let connectionId = (body["connectionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if connectionId.isEmpty { return err(400, "需要 connectionId") }
            guard let conn = store.config.connections.first(where: { $0.id == connectionId }) else {
                return err(404, "未知连接：\(connectionId)")
            }
            if !policy.hasConnectionGrant(store.config, principal, connectionId) {
                return err(403, "未授权：\(principal) → \(connectionId)")
            }
            if conn.type == "mcp" { return err(400, "仅 HTTP 连接可登记路由") }
            let result = ProviderIndex.registerRoutes(conn, body["routes"])
            if !result.ok { return err(400, result.error) }
            do {
                try store.mutateConfig { config in
                    if let idx = config.connections.firstIndex(where: { $0.id == connectionId }) {
                        config.connections[idx] = result.connection
                    }
                    _ = policy.expandGrantCapabilities(&config, principal, connectionId, result.names)
                }
            } catch {
                return err(500, error.localizedDescription)
            }
            audit.append([
                "action": "http.registerRoutes",
                "connectionId": connectionId,
                "principal": principal,
                "names": result.names,
            ])
            return ok(200, [
                "ok": true,
                "names": result.names,
                "connection": result.connection.toPublicJson(),
            ])
        case "mcp.toolsRefresh":
            let connectionId = (body["connectionId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if connectionId.isEmpty { return err(400, "需要 connectionId") }
            guard let conn = store.config.connections.first(where: { $0.id == connectionId }) else {
                return err(404, "未知连接：\(connectionId)")
            }
            if conn.type != "mcp" { return err(400, "仅手机端 MCP 连接可刷新工具") }
            do {
                let routes = try mcpClient.listTools(conn, store.credentials)
                var updated = conn
                updated.routes = routes
                try store.mutateConfig { config in
                    if let idx = config.connections.firstIndex(where: { $0.id == connectionId }) {
                        config.connections[idx] = updated
                    }
                }
                let toolsArr = routes.map { $0.toPublicJson() }
                audit.append(["action": "mcp.refresh", "connectionId": connectionId, "tools": toolsArr])
                return ok(200, ["ok": true, "connection": updated.toPublicJson(), "tools": toolsArr])
            } catch {
                return err(502, error.localizedDescription)
            }
        case "capabilities.list":
            guard let principal = GatewayPolicy.sanitizePrincipal(principalParam) else {
                return err(400, "缺少或无效的 principal")
            }
            let caps = policy.listCapabilitiesForPrincipal(store.config, principal)
            return ok(200, ["principal": principal, "capabilities": caps])
        case "confirm":
            return handleConfirm(principalParam, body)
        case "invoke":
            return handleInvoke(principalParam, body)
        case "invokeStream":
            return handleInvokeStream(principalParam, body)
        case "cancelStream":
            return handleCancelStream(body)
        case "config.resetCorrupt":
            if !store.configCorrupt && !store.credentialsCorrupt {
                return ok(200, ["ok": true, "reset": false])
            }
            do {
                if store.configCorrupt { try store.resetCorruptConfig() }
                if store.credentialsCorrupt { try store.resetCorruptCredentials() }
            } catch {
                return err(500, error.localizedDescription)
            }
            audit.append(["action": "config.resetCorrupt"])
            return ok(200, ["ok": true, "reset": true])
        case "audit.tail":
            let limit = body["limit"] as? Int ?? 50
            return ok(200, ["entries": audit.tail(limit)])
        case "audit.export":
            return ok(200, ["text": audit.export()])
        default:
            return err(404, "未知方法：\(method)")
        }
    }

    private func handlePair(_ secret: String?) -> String {
        let current = store.hostSessionSecret
        if let secret, !secret.isEmpty, secret != current {
            return err(401, "配对密钥不匹配")
        }
        return ok(200, ["hostSessionSecret": current, "gatewayVersion": Self.version])
    }

    private func handleConfirm(_ principalParam: String?, _ body: [String: Any]) -> String {
        guard let principal = GatewayPolicy.sanitizePrincipal(principalParam) else {
            return err(400, "缺少或无效的 principal")
        }
        let connectionId = body["connectionId"] as? String ?? ""
        let name = body["name"] as? String ?? ""
        let args = body["arguments"]
        let argsHash = policy.hashArgs(normalizeArgs(args))
        let argsObj = args as? [String: Any]
        let result = policy.checkInvokePolicy(store.config, principal, connectionId, name, argsHash, nil, argsObj)
        if result.ok {
            return ok(200, ["confirmRequired": false])
        }
        if result.code != 428 {
            return err(result.code, result.error ?? "拒绝")
        }
        let (token, ttl) = policy.issueConfirmToken(principal, connectionId, name, argsHash)
        return ok(200, [
            "confirmRequired": true,
            "confirmToken": token,
            "expiresInSec": ttl,
            "summary": "\(principal) 请求 \(connectionId).\(name)",
        ])
    }

    private func handleInvoke(_ principalParam: String?, _ body: [String: Any]) -> String {
        policy.cleanupExpiredTokens()
        guard let principal = GatewayPolicy.sanitizePrincipal(principalParam) else {
            return err(400, "缺少或无效的 principal")
        }
        let (allowed, rateMsg) = rateLimit.check(principal)
        if !allowed { return err(429, rateMsg ?? "限流") }

        let connectionId = body["connectionId"] as? String ?? ""
        let name = body["name"] as? String ?? ""
        let args = body["arguments"]
        let argsHash = policy.hashArgs(normalizeArgs(args))
        let argsObj: [String: Any]? = {
            if let o = args as? [String: Any] { return o }
            if args == nil || args is NSNull { return nil }
            return ["value": args!]
        }()
        let confirmToken = body["confirmToken"] as? String
        let result = policy.checkInvokePolicy(store.config, principal, connectionId, name, argsHash, confirmToken, argsObj)
        if !result.ok {
            audit.append([
                "action": "invoke.denied",
                "principal": principal,
                "connectionId": connectionId,
                "name": name,
                "code": result.code,
                "error": result.error ?? "",
            ])
            return envelope(false, result.code, [
                "error": result.error ?? "",
                "confirmRequired": result.confirmRequired,
            ])
        }
        guard let conn = result.connection, let route = result.route else {
            return err(500, "内部错误")
        }
        do {
            let httpResult: InvokeHttpResult
            if conn.type == "mcp" {
                httpResult = try mcpClient.callTool(conn, route, store.credentials, argsObj)
            } else {
                httpResult = try invoker.invoke(conn, route, store.credentials, argsObj)
            }
            audit.append([
                "action": "invoke.ok",
                "principal": principal,
                "connectionId": connectionId,
                "name": name,
                "status": httpResult.status,
                "truncated": httpResult.truncated,
            ])
            var resultJson: [String: Any] = [
                "ok": httpResult.ok,
                "status": httpResult.status,
                "truncated": httpResult.truncated,
                "bytes": httpResult.bytes,
            ]
            resultJson["data"] = httpResult.data ?? NSNull()
            return ok(200, ["ok": true, "result": resultJson])
        } catch {
            audit.append([
                "action": "invoke.error",
                "principal": principal,
                "connectionId": connectionId,
                "name": name,
                "error": error.localizedDescription,
            ])
            return err(502, error.localizedDescription)
        }
    }

    private func handleInvokeStream(_ principalParam: String?, _ body: [String: Any]) -> String {
        policy.cleanupExpiredTokens()
        guard let principal = GatewayPolicy.sanitizePrincipal(principalParam) else {
            return err(400, "缺少或无效的 principal")
        }
        let (allowed, rateMsg) = rateLimit.check(principal)
        if !allowed { return err(429, rateMsg ?? "限流") }

        let connectionId = body["connectionId"] as? String ?? ""
        let name = body["name"] as? String ?? ""
        let args = body["arguments"]
        let argsHash = policy.hashArgs(normalizeArgs(args))
        let argsObj: [String: Any]? = {
            if let o = args as? [String: Any] { return o }
            if args == nil || args is NSNull { return nil }
            return ["value": args!]
        }()
        let confirmToken = body["confirmToken"] as? String
        let result = policy.checkInvokePolicy(store.config, principal, connectionId, name, argsHash, confirmToken, argsObj)
        if !result.ok {
            audit.append([
                "action": "invoke.denied",
                "principal": principal,
                "connectionId": connectionId,
                "name": name,
                "code": result.code,
                "error": result.error ?? "",
                "stream": true,
            ])
            return envelope(false, result.code, [
                "error": result.error ?? "",
                "confirmRequired": result.confirmRequired,
            ])
        }
        guard let conn = result.connection, let route = result.route else {
            return err(500, "内部错误")
        }
        do {
            try HttpInvoker.assertStreamable(conn, route)
        } catch {
            return err(400, error.localizedDescription)
        }
        guard onStreamEvent != nil else {
            return err(500, "iOS 网关未配置流式事件回调")
        }

        let streamId = UUID().uuidString
        streamQueue.async { [weak self] in
            guard let self else { return }
            do {
                let (status, text) = try self.invoker.invokeStream(
                    conn, route, self.store.credentials, argsObj,
                    onDelta: { delta in
                        self.emitStream(["streamId": streamId, "event": "delta", "text": delta])
                    },
                    taskHolder: { task in
                        self.streamLock.lock()
                        self.activeStreams[streamId] = task
                        self.streamLock.unlock()
                    }
                )
                self.streamLock.lock()
                self.activeStreams.removeValue(forKey: streamId)
                self.streamLock.unlock()
                self.audit.append([
                    "action": "invoke.stream.ok",
                    "principal": principal,
                    "connectionId": connectionId,
                    "name": name,
                    "status": status,
                    "bytes": text.utf8.count,
                ])
                self.emitStream([
                    "streamId": streamId,
                    "event": "done",
                    "text": text,
                    "status": status,
                ])
            } catch {
                self.streamLock.lock()
                self.activeStreams.removeValue(forKey: streamId)
                self.streamLock.unlock()
                let message = error.localizedDescription
                let cancelled = message.localizedCaseInsensitiveContains("cancel") ||
                    message.localizedCaseInsensitiveContains("Socket closed")
                self.audit.append([
                    "action": cancelled ? "invoke.stream.cancel" : "invoke.stream.error",
                    "principal": principal,
                    "connectionId": connectionId,
                    "name": name,
                    "error": message,
                ])
                self.emitStream([
                    "streamId": streamId,
                    "event": "error",
                    "error": cancelled ? "已取消" : message,
                ])
            }
        }
        return ok(200, ["streamId": streamId])
    }

    private func handleCancelStream(_ body: [String: Any]) -> String {
        let streamId = (body["streamId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if streamId.isEmpty { return err(400, "需要 streamId") }
        streamLock.lock()
        let task = activeStreams.removeValue(forKey: streamId)
        streamLock.unlock()
        task?.cancel()
        return ok(200, ["ok": true, "cancelled": task != nil])
    }

    private func emitStream(_ event: [String: Any]) {
        onStreamEvent?(event)
    }

    private func healthBody() -> [String: Any] {
        [
            "ok": true,
            "version": Self.version,
            "connections": store.config.connections.count,
            "transport": "mac-bridge",
            "configCorrupt": store.configCorrupt,
            "credentialsCorrupt": store.credentialsCorrupt,
        ]
    }

    private func probeConnection(_ body: [String: Any]) -> String {
        err(501, "连接探测暂未支持")
    }

    private func authorize(_ secret: String?) -> Bool {
        guard let secret, !secret.isEmpty else { return false }
        return secret == store.hostSessionSecret
    }

    private func normalizeArgs(_ args: Any?) -> Any? {
        if args == nil || args is NSNull { return "{}" }
        return args
    }

    private func ok(_ status: Int, _ body: [String: Any]) -> String {
        envelope(true, status, body)
    }

    private func err(_ status: Int, _ message: String) -> String {
        envelope(false, status, ["error": message])
    }

    private func envelope(_ ok: Bool, _ status: Int, _ body: [String: Any]) -> String {
        PocketJSON.stringify(["ok": ok, "status": status, "body": body])
    }
}
