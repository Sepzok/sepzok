import Foundation

/// Same JSON contract as Android; engine is not linked on this iOS build.
public enum OnDeviceStub {
    private static let notLinkedMessage = "这台电脑上用线上模型。"

    private static func notLinked(
        extra: [String: Any] = [:]
    ) -> String {
        var body: [String: Any] = [
            "error": notLinkedMessage,
            "code": "engine_not_linked",
            "available": false,
            "engineLinked": false,
        ]
        for (k, v) in extra {
            body[k] = v
        }
        return PocketJSON.stringify([
            "ok": false,
            "status": 501,
            "body": body,
        ])
    }

    static func llmRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "available", "recommend":
            return ShellRpc.ok([
                "available": false,
                "engineLinked": false,
                "models": [] as [Any],
                "installedModelIds": [] as [Any],
                "loadedModelId": "",
                "llmStuck": false,
                "llmBusy": false,
            ])
        default:
            return notLinked()
        }
    }

    static func speechInferRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "engine", "available":
            return ShellRpc.ok([
                "available": false,
                "linked": false,
                "installed": false,
                "packs": [] as [Any],
                "loadedAsrPackId": "",
                "loadedTtsPackId": "",
                "asrStuck": false,
                "ttsStuck": false,
                "asrBusy": false,
                "ttsBusy": false,
            ])
        case "packs":
            return ShellRpc.ok(["packs": [] as [Any]])
        default:
            return notLinked(extra: ["linked": false])
        }
    }

    static func memoryRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "status", "syncPolicy":
            return ShellRpc.ok([
                "available": false,
                "engineLinked": false,
                "lazyLoadLlm": true,
                "autoUnloadBackground": true,
            ])
        case "recentLogs":
            return ShellRpc.ok(["logs": [] as [Any]])
        case "clearLogs":
            return ShellRpc.ok(["cleared": true])
        case "release":
            return ShellRpc.ok(["released": true])
        default:
            return ShellRpc.err(400, "未知内存管理方法：\(method)")
        }
    }

    static func imageRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "available":
            return ShellRpc.ok([
                "available": false,
                "packs": [] as [Any],
                "abi": "arm64",
                "totalRamMb": 0,
                "availMb": 0,
                "engineLinked": false,
                "engineInstalled": false,
                "loadedPackId": "",
                "imageBusy": false,
            ])
        case "engine":
            return ShellRpc.ok([
                "available": false,
                "engineLinked": false,
                "engineInstalled": false,
                "packId": "",
            ])
        default:
            return notLinked()
        }
    }

    static func ocrRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "available":
            return ShellRpc.ok([
                "available": false,
                "packs": [] as [Any],
                "abi": "arm64",
                "engineLinked": false,
                "engineInstalled": false,
                "loadedPackId": "",
            ])
        case "engine":
            return ShellRpc.ok([
                "available": false,
                "engineLinked": false,
                "engineInstalled": false,
                "packId": "",
            ])
        default:
            return notLinked()
        }
    }

    static func videoRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "available":
            return ShellRpc.ok([
                "available": false,
                "reason": "engine_not_linked",
            ])
        default:
            return PocketJSON.stringify([
                "ok": false,
                "status": 501,
                "body": [
                    "error": "当前安装包不能剪辑视频",
                    "code": "engine_not_linked",
                    "available": false,
                ],
            ])
        }
    }

    static func detectRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "available":
            return ShellRpc.ok([
                "available": false,
                "packs": [] as [Any],
                "abi": "arm64",
                "engineInstalled": false,
                "engineLinked": false,
            ])
        default:
            return notLinked()
        }
    }

    static func decisionRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "available":
            return ShellRpc.ok([
                "available": false,
                "packs": [] as [Any],
                "abi": "arm64",
                "engineLinked": false,
                "loadedPackId": "",
            ])
        default:
            return notLinked()
        }
    }

    static func assetKitRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "available":
            return ShellRpc.ok([
                "available": false,
                "installed": false,
                "downloading": false,
                "packId": "",
                "bytes": 0,
            ])
        default:
            return notLinked(extra: ["installed": false])
        }
    }

    /// Settings storage occupancy; no on-device packs on this build → empty list.
    static func onDeviceStorageRpc(method: String, bodyJson: String?) -> String {
        switch method {
        case "inventory":
            return ShellRpc.ok(["items": [] as [Any]])
        default:
            return ShellRpc.err(400, "未知存储方法：\(method)")
        }
    }
}
