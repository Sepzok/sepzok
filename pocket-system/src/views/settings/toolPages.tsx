import type { SettingsPage } from '../../lib/settingsNav'
import type { HostRuntimeInput } from '../../lib/capability/context.ts'
import type { ReactNode } from 'react'
import type { ToolSettingsPageContext } from '../../lib/toolSettingsPageContext.ts'
export type { ToolSettingsPageContext } from '../../lib/toolSettingsPageContext.ts'
import { AiHubPanel } from '../../components/AiHubPanel'
import { PreferOfficialCloudRow } from '../../components/online-settings/index.ts'
import {
  findSettingsPageBody,
  type OnlineSettingsBodyFields,
} from '../../lib/capability/contributions.ts'
import { DeveloperSettingsPanel } from '../../components/DeveloperSettingsPanel'
import { SessionInspectorPanel } from '../../components/SessionInspectorPanel'
import { HostPluginsSettingsPanel } from '../../components/HostPluginsSettingsPanel'
import { CapabilityModulesPanel } from '../../components/CapabilityModulesPanel'
import { HomeAppearancePanel } from '../../components/HomeAppearancePanel'
import { LocalDataSettingsPanel } from '../../components/LocalDataSettingsPanel'
import { NetworkAuditSettingsPanel } from '../../components/NetworkAuditSettingsPanel'
import { CreditsSettingsPage } from '../../components/CreditsSettingsPage'
import { LicensesSettingsPage } from '../../components/LicensesSettingsPage'
import { renderAppUpdateAutoSettingsPage } from './pages/AppUpdateAutoSettingsPage.tsx'
import { renderAppUpdateSettingsPage } from './pages/AppUpdateSettingsPage.tsx'
import { renderAppUpdateSourceSettingsPage } from './pages/AppUpdateSourceSettingsPage.tsx'
import { renderAppVersionSettingsPage } from './pages/AppVersionSettingsPage.tsx'
import { renderDeveloperHubSettingsPage } from './pages/DeveloperHubSettingsPage.tsx'
/** Pages whose body moved out of SettingsView (gateway-* handled by prefix). */
export const TOOL_SETTINGS_PAGE_IDS = [
  'ai',
  'ai-purpose',
  'ai-provider',
  'ai-provider-model',
  'modules',
  'modules-item',
  'host-plugins',
  'developer-hub',
  'developer-sessions',
  'developer-session',
  'developer',
  'home-appearance',
  'local-data',
  'network-audit',
  'credits',
  'licenses',
  'appVersion',
  'application-update',
  'application-update-source',
  'application-update-auto',
] as const satisfies readonly SettingsPage[]

export type ToolSettingsPageId = (typeof TOOL_SETTINGS_PAGE_IDS)[number]

function isToolSettingsPage(page: SettingsPage): page is ToolSettingsPageId {
  return (TOOL_SETTINGS_PAGE_IDS as readonly string[]).includes(page)
}

export function isGatewaySettingsPage(page: SettingsPage): boolean {
  return page === 'gateway' || page.startsWith('gateway-')
}

type ToolRenderer = (
  ctx: ToolSettingsPageContext,
  page: ToolSettingsPageId,
) => ReactNode

function renderAiPage(ctx: ToolSettingsPageContext, page: ToolSettingsPageId) {
  const aiSection =
    page === 'ai'
      ? 'hub'
      : page === 'ai-purpose'
        ? 'purpose'
        : page === 'ai-provider-model'
          ? 'provider-model'
          : 'provider'
  return (
    <div className="settings-stack">
      <AiHubPanel
        section={aiSection}
        providerId={ctx.aiProviderId}
        modelId={ctx.aiModelId}
        capabilityId={ctx.aiCapabilityId}
        onNavigate={ctx.openSettingsPage}
        onSaved={ctx.onSaved}
        onMessage={ctx.setMessage}
        onError={ctx.showSettingsError}
      />
      {page === 'ai' ? (
        <PreferOfficialCloudRow onNavigate={ctx.openSettingsPage} />
      ) : null}
    </div>
  )
}

function renderModulesPage(
  ctx: ToolSettingsPageContext,
  page: ToolSettingsPageId,
) {
  return (
    <CapabilityModulesPanel
      section={page === 'modules-item' ? 'item' : 'list'}
      moduleId={ctx.moduleId || ctx.speechItemId || ctx.onDeviceModelId}
      onNavigate={ctx.openSettingsPage}
      onBack={ctx.goBack}
      onMessage={ctx.setMessage}
    />
  )
}

const TOOL_PAGE_RENDERERS: Record<ToolSettingsPageId, ToolRenderer> = {
  ai: renderAiPage,
  'ai-purpose': renderAiPage,
  'ai-provider': renderAiPage,
  'ai-provider-model': renderAiPage,
  modules: renderModulesPage,
  'modules-item': renderModulesPage,
  'host-plugins': (ctx) => (
    <HostPluginsSettingsPanel
      onNavigate={ctx.openSettingsPage}
      onMessage={ctx.setMessage}
      onError={ctx.showSettingsError}
    />
  ),
  'developer-hub': (ctx) => renderDeveloperHubSettingsPage(ctx),
  'developer-sessions': (ctx) => (
    <SessionInspectorPanel
      mode="list"
      onOpenSession={(id, title) =>
        ctx.openSettingsPage('developer-session', {
          sessionId: id,
          sessionTitle: title,
        })
      }
    />
  ),
  'developer-session': (ctx) => (
    <SessionInspectorPanel
      mode="detail"
      sessionId={ctx.sessionInspectorId}
    />
  ),
  developer: (ctx) => (
    <DeveloperSettingsPanel
      onMessage={(msg) => {
        ctx.setError('')
        ctx.setMessage(msg)
      }}
    />
  ),
  'home-appearance': (ctx) => (
    <HomeAppearancePanel onHomeChanged={ctx.onHomeChanged} />
  ),
  'local-data': (ctx) => (
    <LocalDataSettingsPanel
      onMessage={ctx.setMessage}
      onError={ctx.showSettingsError}
    />
  ),
  'network-audit': (ctx) => (
    <NetworkAuditSettingsPanel
      onMessage={(msg) => {
        ctx.setError('')
        ctx.setMessage(msg)
      }}
    />
  ),
  credits: () => <CreditsSettingsPage />,
  licenses: () => <LicensesSettingsPage />,
  appVersion: (ctx) => renderAppVersionSettingsPage(ctx),
  'application-update': (ctx) => renderAppUpdateSettingsPage(ctx),
  'application-update-source': (ctx) => renderAppUpdateSourceSettingsPage(ctx),
  'application-update-auto': (ctx) => renderAppUpdateAutoSettingsPage(ctx),
}

/**
 * Renders the tool-style settings page body (AI, modules, developer, updates, ...).
 * Returns null for pages this module does not own.
 */
export function renderToolSettingsPage(
  page: SettingsPage,
  ctx: ToolSettingsPageContext & OnlineSettingsBodyFields,
  input: HostRuntimeInput,
): ReactNode | null {
  const contributed = findSettingsPageBody(page, input)
  if (contributed) {
    return contributed.render({ page, ctx })
  }
  if (!isToolSettingsPage(page)) return null
  return TOOL_PAGE_RENDERERS[page](ctx, page)
}
