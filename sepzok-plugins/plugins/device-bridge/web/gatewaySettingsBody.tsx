import {
  GatewaySettingsPanel,
  type GatewayNavSection,
  type GatewaySettingsSection,
} from '../../../src/components/GatewaySettingsPanel.tsx'
import type { SettingsPageBodyProps } from '../../../src/lib/settings/settingsPageBody.ts'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'
import type { ToolSettingsPageContext } from '../../../src/lib/toolSettingsPageContext.ts'

const GATEWAY_PAGE_TO_SECTION: Partial<
  Record<SettingsPage, GatewaySettingsSection>
> = {
  gateway: 'hub',
  'gateway-pair': 'pair',
  'gateway-mcp': 'mcp',
  'gateway-packages': 'packages',
  'gateway-agent': 'agent',
  'gateway-agent-mcp': 'agent-mcp',
  'gateway-agent-other': 'agent-other',
  'gateway-appGrant': 'appGrant',
  'gateway-audit': 'audit',
}

const GATEWAY_SECTION_TO_PAGE: Record<GatewayNavSection, SettingsPage> = {
  pair: 'gateway-pair',
  mcp: 'gateway-mcp',
  packages: 'gateway-packages',
  agent: 'gateway-agent',
  'agent-mcp': 'gateway-agent-mcp',
  'agent-other': 'gateway-agent-other',
  appGrant: 'gateway-appGrant',
  audit: 'gateway-audit',
}

export function renderGatewaySettingsBody({
  page,
  ctx,
}: SettingsPageBodyProps) {
  const tool = ctx as ToolSettingsPageContext
  return (
    <GatewaySettingsPanel
      section={GATEWAY_PAGE_TO_SECTION[page] ?? 'hub'}
      onNavigate={(section) =>
        tool.openSettingsPage(GATEWAY_SECTION_TO_PAGE[section])
      }
      onOpenHostPlugins={() => tool.openSettingsPage('host-plugins')}
    />
  )
}