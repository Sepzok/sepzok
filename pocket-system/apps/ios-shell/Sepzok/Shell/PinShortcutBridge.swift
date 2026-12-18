import UIKit

/// iOS cannot pin home-screen shortcuts like Android; guide via 快捷指令 + deep link.
final class PinShortcutBridge {
    var presentingProvider: (() -> UIViewController?)?

    func canPinShortcut() -> Bool { true }

    func pinShortcut(appId: String, label: String, iconBase64: String?) -> String {
        let trimmedId = appId.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedId.isEmpty {
            return ShellRpc.err(400, "缺少 appId")
        }
        let trimmedLabel = label.trimmingCharacters(in: .whitespacesAndNewlines)
        let deepLink = "sepzokapp://open?id=\(trimmedId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? trimmedId)"
        let displayName = trimmedLabel.isEmpty ? trimmedId : trimmedLabel

        final class PresentOutcome {
            var missingPresenter = false
            var presented = false
        }
        let outcome = PresentOutcome()
        let sem = DispatchSemaphore(value: 0)
        DispatchQueue.main.async { [weak self] in
            defer { sem.signal() }
            guard let self, let presenter = self.presentingProvider?() else {
                outcome.missingPresenter = true
                return
            }

            UIPasteboard.general.string = deepLink

            let message = """
            已复制打开链接到剪贴板：

            \(deepLink)

            添加步骤：
            1. 打开「快捷指令」App
            2. 新建快捷指令 → 添加「打开 URL」动作
            3. 粘贴上方链接
            4. 点分享 → 「添加到主屏幕」，名称可用「\(displayName)」
            """

            let alert = UIAlertController(
                title: "添加到主屏幕",
                message: message,
                preferredStyle: .alert
            )
            alert.addAction(UIAlertAction(title: "分享链接", style: .default) { _ in
                let activity = UIActivityViewController(activityItems: [deepLink], applicationActivities: nil)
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
                presenter.present(activity, animated: true)
            })
            alert.addAction(UIAlertAction(title: "好的", style: .cancel))
            presenter.present(alert, animated: true)
            outcome.presented = true
            _ = iconBase64 // reserved for future custom icon guidance
        }
        _ = sem.wait(timeout: .now() + 5)
        if outcome.missingPresenter || !outcome.presented {
            return ShellRpc.err(503, "界面未就绪，无法展示添加到主屏幕引导")
        }
        return ShellRpc.ok([
            "pinned": false,
            "guided": true,
            "deepLink": deepLink,
            "appId": trimmedId,
            "message": "已复制打开链接。请按提示用「快捷指令」添加到主屏幕（「\(displayName)」）。",
        ])
    }
}
