import UIKit

enum LanRoomsBoot {
    static func install() {
        ShellPeerSlots.bind.append { _, root in
            let core = LanCore { [weak root] event in
                root?.pushLanEvent(event)
            }
            ShellPeerSlots.lanRpc = { method, body in
                core.rpc(method: method, bodyJson: body)
            }
            ShellPeerSlots.shutdown.append { core.shutdown() }
        }
    }
}
