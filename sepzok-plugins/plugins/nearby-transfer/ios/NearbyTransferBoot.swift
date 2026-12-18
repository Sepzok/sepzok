import UIKit

enum NearbyTransferBoot {
    static func install() {
        ShellPeerSlots.bind.append { _, root in
            let core = PackageTransferCore { [weak root] event in
                root?.pushTransferEvent(event)
            }
            ShellPeerSlots.transferRpc = { method, body in
                core.rpc(method: method, bodyJson: body)
            }
            ShellPeerSlots.shutdown.append { core.shutdown() }
        }
    }
}
