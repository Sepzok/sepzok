import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import { officialNetworkAllowed } from '../../../src/lib/cloud/officialNetworkGate.ts'
import { capabilityOn } from '../../../src/lib/capability/query.ts'

const ORDER = 12

/** Settings root row: manage official quota and subscription when the channel ships points-quota. */
export function pointsManageRootNavContribution(
  pluginId: string,
): HostContribution {
  return {
    point: 'settings.nav',
    id: 'points-manage',
    pluginId,
    order: ORDER,
    when: () => officialNetworkAllowed() && capabilityOn('points.quota'),
    settingsNav: {
      parent: 'root',
      targetPage: 'points-manage',
      titleKey: 'settings.nav.pointsManage',
      previewKey: 'settings.nav.pointsManage.preview',
    },
  }
}