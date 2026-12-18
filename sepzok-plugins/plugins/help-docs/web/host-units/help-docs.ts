import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { ComponentType } from 'react'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { registerHelpDocsOpenApi } from '../../../../src/lib/help/bridge.ts'
import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HelpDocsHubRow } from '../HelpDocsHubRow.tsx'
import { HelpDocsHost, type HelpDocsHostProps } from '../HelpDocsHost.tsx'
import * as openApi from '../lib/open.ts'

const contributions = [
  {
    point: 'settings.hubRow',
    id: 'help-docs',
    pluginId: 'help-docs',
    order: 5,
    settingsHubRow: {
      hub: 'help-feedback',
      Row: HelpDocsHubRow,
    },
  },
  {
    point: 'host.overlay',
    id: 'help-docs',
    pluginId: 'help-docs',
    order: 5,
    hostOverlay: {
      Mount: HelpDocsHost as ComponentType<HelpDocsHostProps>,
    },
  },
] satisfies HostContribution[]

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'help-docs',
  kind: 'capability',
  space: 'help.docs',
  provides: ['help.docs'],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.nav.help',
  summaryKey: 'settings.nav.help.preview',
}

export const hostRegistration: HostUnitRegistration = {
  settingsVisible: false,
  contributions,
  install() {
    registerHelpDocsOpenApi(openApi)
  },
}
