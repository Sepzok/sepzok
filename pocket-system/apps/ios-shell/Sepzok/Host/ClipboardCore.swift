import Foundation
import UIKit

/// System clipboard for pocket.clipboard.
final class ClipboardCore {
    private let lock = NSLock()
    private var cachedText = ""
    private var lastChangeCount = UIPasteboard.general.changeCount
    private var changeObserver: NSObjectProtocol?
    private var foregroundObserver: NSObjectProtocol?

    init() {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            // Reading the string at launch raises the system paste prompt and
            // blocks first paint. changeCount does not. Contents load on read.
            self.lock.lock()
            self.lastChangeCount = UIPasteboard.general.changeCount
            self.lock.unlock()
            self.changeObserver = NotificationCenter.default.addObserver(
                forName: UIPasteboard.changedNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.refreshFromBoardIfChanged()
            }
            self.foregroundObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.willEnterForegroundNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.refreshFromBoardIfChanged()
            }
        }
    }

    deinit {
        if let changeObserver {
            NotificationCenter.default.removeObserver(changeObserver)
        }
        if let foregroundObserver {
            NotificationCenter.default.removeObserver(foregroundObserver)
        }
    }

    func rpc(method: String, bodyJson: String?) -> String {
        let body = ShellRpc.parseBody(bodyJson)
        switch method {
        case "write":
            return ShellRpc.ok(write(body))
        case "read":
            return ShellRpc.ok(read())
        case "available":
            return ShellRpc.ok(["write": true, "read": true])
        default:
            return ShellRpc.err(400, "未知剪贴板方法：\(method)")
        }
    }

    private func refreshFromBoard() {
        let count = UIPasteboard.general.changeCount
        let text = UIPasteboard.general.string ?? ""
        lock.lock()
        lastChangeCount = count
        cachedText = text
        lock.unlock()
    }

    private func refreshFromBoardIfChanged() {
        let count = UIPasteboard.general.changeCount
        lock.lock()
        let same = count == lastChangeCount
        lock.unlock()
        if same { return }
        refreshFromBoard()
    }

    private func write(_ body: [String: Any]) -> [String: Any] {
        let text = body["text"] as? String ?? ""
        lock.lock()
        cachedText = text
        lock.unlock()
        DispatchQueue.main.async { [weak self] in
            UIPasteboard.general.string = text
            guard let self else { return }
            let count = UIPasteboard.general.changeCount
            self.lock.lock()
            self.lastChangeCount = count
            self.lock.unlock()
        }
        return ["ok": true]
    }

    private func read() -> [String: Any] {
        if Thread.isMainThread {
            refreshFromBoard()
        } else {
            // Scheme-handler thread. Hop to main without main.sync so a
            // synchronous clipboard XHR cannot deadlock WebKit.
            let sem = DispatchSemaphore(value: 0)
            DispatchQueue.main.async { [weak self] in
                self?.refreshFromBoard()
                sem.signal()
            }
            sem.wait()
        }
        lock.lock()
        let text = cachedText
        lock.unlock()
        return ["text": text]
    }
}
