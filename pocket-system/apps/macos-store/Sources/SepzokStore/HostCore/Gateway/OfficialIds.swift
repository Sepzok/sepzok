import Foundation

public enum OfficialIds {
    private static let connectionStems = [
        "llm", "reply", "web", "speech", "image", "ocr", "video", "detect", "camera",
        "media", "files", "activity", "motion", "shake", "translate",
    ]

    private static let connectionMap: [String: String] = {
        var out: [String: String] = [:]
        for stem in connectionStems {
            out["pocket-\(stem)"] = "sepzok-\(stem)"
            out["zaoget-\(stem)"] = "sepzok-\(stem)"
            out["sepzap-\(stem)"] = "sepzok-\(stem)"
            out["suyzoy-\(stem)"] = "sepzok-\(stem)"
            out["sepzod-\(stem)"] = "sepzok-\(stem)"
        }
        for leg in ["pocket", "zaoget", "sepzap", "suyzoy", "sepzod", "sepzok"] {
            out["\(leg)-slm"] = "sepzok-reply"
        }
        return out
    }()

    private static let providerMap: [String: String] = [
        "pocket_web_search": "sepzok_web_search",
        "zaoget_web_search": "sepzok_web_search",
        "sepzap_web_search": "sepzok_web_search",
        "suyzoy_web_search": "sepzok_web_search",
        "sepzod_web_search": "sepzok_web_search",
        "pocket_speech": "sepzok_speech",
        "zaoget_speech": "sepzok_speech",
        "sepzap_speech": "sepzok_speech",
        "suyzoy_speech": "sepzok_speech",
        "sepzod_speech": "sepzok_speech",
    ]

    static func connectionId(_ id: String) -> String { connectionMap[id] ?? id }

    static func providerName(_ value: String) -> String { providerMap[value] ?? value }

    static func rewriteConfig(_ config: inout GatewayConfig) {
        var seen = Set<String>()
        var next: [GatewayConnection] = []
        for c in config.connections {
            let nextId = connectionId(c.id)
            let rewritten = GatewayConnection(
                id: nextId,
                type: c.type,
                enabled: c.enabled,
                label: c.label,
                baseUrl: c.baseUrl,
                credentialRef: connectionId(c.credentialRef),
                routes: c.routes,
                provider: providerName(c.provider),
                defaultModel: c.defaultModel,
                agentIndexUrl: c.agentIndexUrl,
                agentIndexPinned: c.agentIndexPinned,
                templateRoutes: c.templateRoutes,
                indexCode: c.indexCode,
                agentDocs: c.agentDocs
            )
            if !rewritten.id.isEmpty {
                if seen.contains(rewritten.id) { continue }
                seen.insert(rewritten.id)
            }
            next.append(rewritten)
        }
        config.connections = next
        config.grants = config.grants.map { g in
            var nextGrant = g
            nextGrant.connectionId = connectionId(g.connectionId)
            return nextGrant
        }
    }
}
