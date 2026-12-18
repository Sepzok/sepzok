import Foundation
import CryptoKit

public final class GatewayPolicy {
    private struct PendingToken {
        let token: String
        let expiresAt: TimeInterval
        var used: Bool = false
    }

    private var pendingTokens: [String: PendingToken] = [:]
    private let lock = NSLock()

    private static let confirmTtlMs: TimeInterval = 60_000

    func hashArgs(_ args: Any?) -> String {
        let payload: String
        switch args {
        case let s as String: payload = s
        case let d as [String: Any]: payload = PocketJSON.stringify(d)
        case let a as [Any]: payload = PocketJSON.stringify(a)
        case .none: payload = "{}"
        default: payload = String(describing: args!)
        }
        let digest = SHA256.hash(data: Data(payload.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    func confirmKey(_ principal: String, _ connectionId: String, _ name: String, _ argsHash: String) -> String {
        let raw = "\(principal)|\(connectionId)|\(name)|\(argsHash)"
        let digest = SHA256.hash(data: Data(raw.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    func issueConfirmToken(_ principal: String, _ connectionId: String, _ name: String, _ argsHash: String) -> (String, Int) {
        let token = GatewayStore.randomHex(24)
        let key = confirmKey(principal, connectionId, name, argsHash)
        lock.lock()
        pendingTokens[key] = PendingToken(token: token, expiresAt: Date().timeIntervalSince1970 * 1000 + Self.confirmTtlMs)
        lock.unlock()
        return (token, Int(Self.confirmTtlMs / 1000))
    }

    func consumeConfirmToken(_ principal: String, _ connectionId: String, _ name: String, _ argsHash: String, _ confirmToken: String) -> Bool {
        let key = confirmKey(principal, connectionId, name, argsHash)
        lock.lock()
        defer { lock.unlock() }
        guard let entry = pendingTokens[key] else { return false }
        if entry.used { return false }
        let now = Date().timeIntervalSince1970 * 1000
        if now > entry.expiresAt {
            pendingTokens.removeValue(forKey: key)
            return false
        }
        if entry.token != confirmToken { return false }
        pendingTokens.removeValue(forKey: key)
        return true
    }

    func cleanupExpiredTokens() {
        let now = Date().timeIntervalSince1970 * 1000
        lock.lock()
        pendingTokens = pendingTokens.filter { now <= $0.value.expiresAt }
        lock.unlock()
    }

    func findConnection(_ config: GatewayConfig, _ connectionId: String) -> GatewayConnection? {
        config.connections.first { $0.id == connectionId }
    }

    func findRoute(_ connection: GatewayConnection, _ name: String) -> GatewayRoute? {
        connection.routes.first { $0.name == name }
    }

    func findGrant(_ config: GatewayConfig, _ principal: String, _ connectionId: String, _ capabilityName: String) -> GatewayGrant? {
        config.grants.first {
            $0.principal == principal &&
            $0.connectionId == connectionId &&
            $0.enabled &&
            $0.capabilities.contains(capabilityName)
        }
    }

    func listCapabilitiesForPrincipal(_ config: GatewayConfig, _ principal: String) -> [[String: Any]] {
        var out: [[String: Any]] = []
        for grant in config.grants {
            if grant.principal != principal || !grant.enabled { continue }
            guard let conn = findConnection(config, grant.connectionId), conn.enabled else { continue }
            for capName in grant.capabilities {
                guard let route = findRoute(conn, capName) else { continue }
                var cap: [String: Any] = [
                    "connectionId": conn.id,
                    "connectionLabel": conn.label,
                    "name": route.name,
                    "type": conn.type,
                    "provider": conn.provider,
                    "method": route.method,
                    "path": route.path,
                    "readOnly": route.readOnly,
                    "confirmRequired": route.confirmRequired,
                    "description": route.description,
                ]
                if let schemaJson = route.inputSchemaJson, !schemaJson.isEmpty,
                   let data = schemaJson.data(using: .utf8),
                   let schema = try? JSONSerialization.jsonObject(with: data) {
                    cap["inputSchema"] = schema
                }
                out.append(cap)
            }
        }
        return out
    }

    struct PolicyResult {
        let ok: Bool
        let code: Int
        var error: String?
        var confirmRequired: Bool = false
        var connection: GatewayConnection?
        var route: GatewayRoute?
    }

    func checkInvokePolicy(
        _ config: GatewayConfig,
        _ principal: String,
        _ connectionId: String,
        _ name: String,
        _ argsHash: String,
        _ confirmToken: String?,
        _ args: [String: Any]? = nil
    ) -> PolicyResult {
        guard let conn = findConnection(config, connectionId) else {
            return PolicyResult(ok: false, code: 404, error: "未知连接：\(connectionId)")
        }
        if !conn.enabled {
            return PolicyResult(ok: false, code: 403, error: "连接已禁用：\(connectionId)")
        }
        guard let route = findRoute(conn, name) else {
            return PolicyResult(ok: false, code: 404, error: "未知能力：\(name)")
        }
        guard findGrant(config, principal, connectionId, name) != nil ||
            Self.hostSettingsReadOnlyBypass(principal, connectionId, route)
        else {
            return PolicyResult(ok: false, code: 403, error: "未授权：\(principal) → \(connectionId).\(name)")
        }

        var forceConfirm = route.confirmRequired ||
            (!route.readOnly && route.method != "GET" && route.method != "HEAD")

        if forceConfirm && (confirmToken ?? "").isEmpty {
            return PolicyResult(ok: false, code: 428, error: "此操作需要用户确认", confirmRequired: true)
        }
        if forceConfirm, let confirmToken, !confirmToken.isEmpty {
            if !consumeConfirmToken(principal, connectionId, name, argsHash, confirmToken) {
                return PolicyResult(ok: false, code: 403, error: "确认令牌无效或已过期")
            }
        }
        return PolicyResult(ok: true, code: 200, connection: conn, route: route)
    }

    func upsertGrant(_ config: inout GatewayConfig, _ grant: GatewayGrant) {
        if let idx = config.grants.firstIndex(where: { $0.principal == grant.principal && $0.connectionId == grant.connectionId }) {
            config.grants[idx] = grant
        } else {
            config.grants.append(grant)
        }
    }

    func hasConnectionGrant(_ config: GatewayConfig, _ principal: String, _ connectionId: String) -> Bool {
        config.grants.contains { $0.principal == principal && $0.connectionId == connectionId && $0.enabled }
    }

    @discardableResult
    func expandGrantCapabilities(_ config: inout GatewayConfig, _ principal: String, _ connectionId: String, _ names: [String]) -> Bool {
        guard let idx = config.grants.firstIndex(where: { $0.principal == principal && $0.connectionId == connectionId && $0.enabled }) else {
            return false
        }
        var grant = config.grants[idx]
        var set = Set(grant.capabilities)
        for name in names where !name.isEmpty { set.insert(name) }
        grant.capabilities = Array(set)
        config.grants[idx] = grant
        return true
    }

    func revokePrincipalGrants(_ config: inout GatewayConfig, _ principal: String) -> Int {
        let before = config.grants.count
        config.grants.removeAll { $0.principal == principal }
        return before - config.grants.count
    }

    func setConnectionEnabled(_ config: inout GatewayConfig, _ connectionId: String, _ enabled: Bool) throws {
        guard let conn = findConnection(config, connectionId) else {
            throw NSError(domain: "GatewayPolicy", code: 404, userInfo: [NSLocalizedDescriptionKey: "未知连接：\(connectionId)"])
        }
        if let idx = config.connections.firstIndex(where: { $0.id == connectionId }) {
            config.connections[idx].enabled = enabled
        }
        _ = conn
    }

    func upsertConnection(_ config: inout GatewayConfig, _ raw: [String: Any]) throws -> GatewayConnection {
        let id = (raw["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !id.isEmpty, id.range(of: "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$", options: .regularExpression) != nil else {
            throw NSError(domain: "GatewayPolicy", code: 400, userInfo: [NSLocalizedDescriptionKey: "连接 id 非法（字母数字开头，最长 64）"])
        }
        var routes: [GatewayRoute] = []
        let hasRoutesKey = raw["routes"] != nil
        if let rs = raw["routes"] as? [[String: Any]] {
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
        }
        let type = raw["type"] as? String ?? "http"
        let provider = raw["provider"] as? String ?? "http"
        let idx = config.connections.firstIndex { $0.id == id }
        let resolvedRoutes: [GatewayRoute]
        if hasRoutesKey {
            resolvedRoutes = routes
        } else if let idx {
            resolvedRoutes = config.connections[idx].routes
        } else if type == "mcp" || provider == "mcp" {
            resolvedRoutes = []
        } else {
            resolvedRoutes = []
        }
        let next = GatewayConnection(
            id: id,
            type: type,
            enabled: raw["enabled"] as? Bool ?? true,
            label: raw["label"] as? String ?? id,
            baseUrl: raw["baseUrl"] as? String ?? "",
            credentialRef: raw["credentialRef"] as? String ?? "",
            routes: resolvedRoutes,
            provider: provider,
            defaultModel: raw["defaultModel"] as? String ?? "",
            agentIndexUrl: raw["agentIndexUrl"] as? String ?? (idx != nil ? config.connections[idx!].agentIndexUrl : ""),
            agentIndexPinned: raw["agentIndexPinned"] as? Bool ?? (idx != nil ? config.connections[idx!].agentIndexPinned : false),
            templateRoutes: {
                if let rawRoutes = raw["templateRoutes"] as? [[String: Any]] {
                    return GatewayJson.parseRouteList(rawRoutes)
                }
                if let idx, !config.connections[idx].templateRoutes.isEmpty {
                    return config.connections[idx].templateRoutes
                }
                return resolvedRoutes
            }(),
            indexCode: raw["indexCode"] as? String ?? (idx != nil ? config.connections[idx!].indexCode : ""),
            agentDocs: {
                if raw["agentDocs"] != nil {
                    return GatewayJson.parseDocList(raw["agentDocs"])
                }
                if let idx { return config.connections[idx].agentDocs }
                return []
            }()
        )
        if let idx {
            config.connections[idx] = next
        } else {
            config.connections.append(next)
        }
        return findConnection(config, id)!
    }

    func deleteConnection(_ config: inout GatewayConfig, _ connectionId: String) -> (Int, Int) {
        let before = config.connections.count
        config.connections.removeAll { $0.id == connectionId }
        let removedConn = before - config.connections.count
        let beforeGrants = config.grants.count
        config.grants.removeAll { $0.connectionId == connectionId }
        return (removedConn, beforeGrants - config.grants.count)
    }

    static func sanitizePrincipal(_ raw: String?) -> String? {
        guard let raw else { return nil }
        if raw == "agent" { return "agent" }
        if raw == "host:settings" { return "host:settings" }
        if raw.hasPrefix("app:") {
            let id = String(raw.dropFirst(4).prefix(128))
            if id.isEmpty { return nil }
            return "app:\(id)"
        }
        return nil
    }

    static func hostSettingsReadOnlyBypass(
        _ principal: String,
        _ connectionId: String,
        _ route: GatewayRoute
    ) -> Bool {
        principal == "host:settings" &&
            (connectionId == "sepzok-speech" ||
                connectionId == "sepzok-llm" ||
                connectionId == "sepzok-reply") &&
            route.readOnly
    }

    static func hostSettingsSpeechBypass(
        _ principal: String,
        _ connectionId: String,
        _ route: GatewayRoute
    ) -> Bool {
        hostSettingsReadOnlyBypass(principal, connectionId, route)
    }
}
