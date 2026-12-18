import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { pointsManageRootNavContribution } from '../pointsManageNavContribution.ts'
import { renderPointsManageSettingsBody } from '../pointsManageSettingsBody.tsx'

const POINTS_MANAGE_PAGE_ORDER = 12

const settingsContributions = [
  pointsManageRootNavContribution('points-quota'),
  {
    point: 'settings.page',
    id: 'settings-page:points-manage',
    pluginId: 'points-quota',
    order: POINTS_MANAGE_PAGE_ORDER,
    settingsPage: {
      pageId: 'points-manage',
      titleKey: 'settings.nav.pointsManage',
      render: renderPointsManageSettingsBody,
    },
  },
] satisfies HostContribution[]

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'points-quota',
  kind: 'capability',
  space: 'points.quota',
  provides: ['points.quota'],
  requires: [],
  layer: 'L0',
  titleKey: 'studio.points.title',
  summaryKey: 'studio.points.title',
  catalogVisible: () => false,
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  contributions: settingsContributions,
}