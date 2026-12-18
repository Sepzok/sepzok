import UIKit

/// Outbound share via `UIActivityViewController` (sync XHR waits on a semaphore).
final class ShareBridge {
    private static let maxShareBytes = 4 * 1024 * 1024

    /// Returns the presenting view controller (must be called / used on main).
    var presentingProvider: (() -> UIViewController?)?

    func shareOutbound(json: String) -> String {
        let obj = PocketJSON.parseObject(json.isEmpty ? "{}" : json)
        let text = (obj["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let url = (obj["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let title = (obj["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let fileObj = obj["file"] as? [String: Any]

        var textBody = [text, url].filter { !$0.isEmpty }.joined(separator: "\n")
        var items: [Any] = []
        var tempURL: URL?

        if let fileObj {
            let name = Self.sanitizeFileName(fileObj["name"] as? String ?? "share.bin")
            let b64 = fileObj["base64"] as? String ?? ""
            if b64.isEmpty {
                return Self.error("file.base64 为空")
            }
            guard let bytes = Data(base64Encoded: b64, options: [.ignoreUnknownCharacters]), !bytes.isEmpty else {
                return Self.error("file.base64 无效")
            }
            if bytes.isEmpty {
                return Self.error("文件内容为空")
            }
            if bytes.count > Self.maxShareBytes {
                return Self.error("分享文件过大（超过约 4MB）")
            }
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent("sepzap-share", isDirectory: true)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let out = dir.appendingPathComponent(name)
            do {
                try bytes.write(to: out, options: .atomic)
            } catch {
                return Self.error("写入分享文件失败")
            }
            tempURL = out
            items.append(out)
            if !textBody.isEmpty {
                items.insert(textBody, at: 0)
            }
        } else if textBody.isEmpty {
            return Self.error("分享内容为空")
        } else {
            items.append(textBody)
        }

        var result = Self.error("系统分享失败")
        let sem = DispatchSemaphore(value: 0)

        DispatchQueue.main.async { [weak self] in
            guard let self else {
                result = Self.error("分享桥未就绪")
                sem.signal()
                return
            }
            guard let presenter = self.presentingProvider?() else {
                result = Self.error("无可用分享目标")
                sem.signal()
                return
            }
            let activity = UIActivityViewController(activityItems: items, applicationActivities: nil)
            if !title.isEmpty {
                activity.setValue(title, forKey: "subject")
            }
            if let pop = activity.popoverPresentationController {
                pop.sourceView = presenter.view
                pop.sourceRect = CGRect(
                    x: presenter.view.bounds.midX,
                    y: presenter.view.bounds.midY,
                    width: 1,
                    height: 1
                )
                pop.permittedArrowDirections = []
            }
            activity.completionWithItemsHandler = { _, _, _, error in
                if let tempURL {
                    try? FileManager.default.removeItem(at: tempURL)
                }
                if let error {
                    result = Self.error(error.localizedDescription)
                } else {
                    result = PocketJSON.stringify(["ok": true])
                }
                sem.signal()
            }
            presenter.present(activity, animated: true) {
                // If presentation fails silently, still wait for completion handler.
            }
        }

        if sem.wait(timeout: .now() + 120) == .timedOut {
            return Self.error("启动系统分享超时")
        }
        return result
    }

    private static func error(_ message: String) -> String {
        PocketJSON.stringify(["ok": false, "error": message])
    }

    private static func sanitizeFileName(_ raw: String) -> String {
        var base = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if base.isEmpty { base = "share.bin" }
        base = base
            .replacingOccurrences(of: "\\", with: "_")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "..", with: "_")
        if base.count > 120 {
            base = String(base.prefix(120))
        }
        return base.isEmpty ? "share.bin" : base
    }
}
