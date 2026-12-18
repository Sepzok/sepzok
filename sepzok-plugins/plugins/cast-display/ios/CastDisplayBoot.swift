import UIKit

enum CastDisplayBoot {
    static func install() {
        ShellPeerSlots.bind.append { _, _ in
            let core = DisplayLanCore()
            ShellPeerSlots.displayRpc = { method, body in
                core.rpc(method: method, bodyJson: body)
            }
            ShellPeerSlots.shutdown.append { core.shutdown() }
        }
    }
}
