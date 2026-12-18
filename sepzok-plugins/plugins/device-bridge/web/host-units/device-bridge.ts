import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { SettingsPage } from '../../../../src/lib/settingsNav.ts'
import { renderGatewaySettingsBody } from '../gatewaySettingsBody.tsx'

const GATEWAY_PAGE_IDS = [
  'gateway',
  'gateway-pair',
  'gateway-mcp',
  'gateway-packages',
  'gateway-agent',
  'gateway-agent-mcp',
  'gateway-agent-other',
  'gateway-appGrant',
  'gateway-audit',
] as const satisfies readonly SettingsPage[]

const GATEWAY_PAGE_TITLE_KEYS = {
  gateway: 'settings.page.gateway',
  'gateway-pair': 'settings.page.gateway.pair',
  'gateway-mcp': 'settings.page.gateway.mcp',
  'gateway-packages': 'settings.page.gateway.packages',
  'gateway-agent': 'settings.page.gateway.agent',
  'gateway-agent-mcp': 'settings.gateway.agent.mcpTitle',
  'gateway-agent-other': 'settings.gateway.agent.otherTitle',
  'gateway-appGrant': 'settings.page.gateway.appGrant',
  'gateway-audit': 'settings.page.gateway.audit',
} as const satisfies Record<(typeof GATEWAY_PAGE_IDS)[number], string>

const settingsContributions = [
  {
    point: 'settings.nav',
    id: 'gateway',
    pluginId: 'device-bridge',
    order: 10,
    settingsNav: {
      parent: 'developer-hub',
      titleKey: 'settings.nav.gateway',
      previewKey: 'settings.nav.gateway.preview',
      targetPage: 'gateway',
      groupTag: 'local',
    },
  },
  ...GATEWAY_PAGE_IDS.map((pageId, index) => ({
    point: 'settings.page' as const,
    id: `settings-page:${pageId}`,
    pluginId: 'device-bridge',
    order: 10 + index,
    settingsPage: {
      pageId,
      titleKey: GATEWAY_PAGE_TITLE_KEYS[pageId],
      render: renderGatewaySettingsBody,
    },
  })),
] satisfies HostContribution[]

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'device-bridge',
  kind: 'capability',
  space: 'device.bridge',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.deviceBridge.title',
  summaryKey: 'settings.hostPlugin.deviceBridge.summary',
}

export const hostRegistration: HostUnitRegistration = {
  contributions: settingsContributions,
}
