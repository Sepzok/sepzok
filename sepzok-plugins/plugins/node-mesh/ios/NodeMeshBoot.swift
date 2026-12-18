import UIKit

enum NodeMeshBoot {
    static func install() {
        ShellPeerSlots.prepare.append { DeliveryCache.clear() }
        ShellPeerSlots.delivery = { id in
            guard let fileURL = DeliveryCache.resolve(id: id),
                  let data = try? Data(contentsOf: fileURL)
            else { return nil }
            return (data, DeliveryCache.contentType(id: id))
        }
    }
}
