import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildHostPluginManageCatalog,
  contributionPointLabelKey,
  type HostImpactItem,
  type HostPluginCatalogSection,
  type HostPluginManageNode,
  type HostPluginManageRow,
  type HostPluginRuntimeStatus,
} from '../lib/capability/hostPluginCatalog.ts'
import { appendStableIds } from '../lib/settings/appendStableIds.ts'
import { buildLightAppCatalogRows } from '../lib/capability/lightAppCatalog.ts'
import { debugHostPluginSnapshot } from '../lib/capability/debugHostPlugins.ts'
import { collectHostRuntimeInput, lastGatewayGrants, lastHostConnections, rememberGatewayGrants } from '../lib/capability/input.ts'
import { isGatewayPaired, fetchGatewayConfig } from '../lib/gateway/client.ts'
import type { HostPluginBlockingReason } from '../lib/capability/reconcile.ts'
import { listApps } from '../lib/db'
import {
  listFibers,
  reconcileHostPluginsFromCache,
  setHostPluginUserEnabled,
  subscribeFibers,
  subscribeHostPluginPrefs,
  subscribeHostPlugins,
} from '../lib/capability/index.ts'
import { isHostPluginUserEnabled } from '../lib/capability/hostPluginPrefs.ts'
import { subscribeHostModulePreview } from '../lib/distribution/hostModulePreview.ts'
import {
  settingsPageForBlockingReason,
  type SettingsPage,
} from '../lib/settingsNav.ts'
import { useT } from '../lib/i18n/react'
import { providerIdForLlmHostPlugin } from '../lib/llm/providerTest.ts'
import { loadSettings } from '../lib/settings'
import { SettingsGroup } from './SettingsGroup'
import { SettingsToggleRow } from './SettingsToggleRow'
import { AiProviderQuickTestButton } from './AiProviderQuickTestButton.tsx'
import { SpeechQuickTestButton } from './SpeechQuickTestButton.tsx'
import { Button } from './Button'

type Props = {
  onNavigate?: (page: SettingsPage) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

function statusLabelKey(status: HostPluginRuntimeStatus): string {
  return `settings.hostPlugins.status.${status}`
}

function blockingReasonKey(
  reason: HostPluginBlockingReason,
): { key: string; params?: Record<string, string> } {
  switch (reason.kind) {
    case 'toggle_off':
      return { key: 'settings.hostPlugins.blocking.toggleOff' }
    case 'not_ready':
      return { key: 'settings.hostPlugins.blocking.notReady' }
    case 'missing_service':
      return {
        key: 'settings.hostPlugins.blocking.missingService',
        params: { space: reason.serviceId },
      }
    case 'exclusive_blocked':
      return {
        key: 'settings.hostPlugins.blocking.exclusiveBlocked',
        params: { plugin: reason.byPluginId, space: reason.space },
      }
    case 'ready_but_not_desired':
      return { key: 'settings.hostPlugins.blocking.notDesired' }
    case 'missing_grant':
      return {
        key: 'settings.hostPlugins.blocking.missingGrant',
        params: { connectionId: reason.connectionId },
      }
    case 'missing_host_plugin':
      return {
        key: 'settings.hostPlugins.blocking.missingHostPlugin',
        params: {
          plugin: reason.pluginId,
          space: reason.space ?? '',
        },
      }
    case 'runtime_inactive':
      return { key: 'settings.hostPlugins.blocking.runtimeInactive' }
    default:
      return { key: 'settings.hostPlugins.blocking.notReady' }
  }
}

function sourceLabelKey(
  source: HostPluginManageRow['source'],
): string | null {
  if (!source || source === 'official') return null
  return `settings.hostPlugins.source.${source}`
}

function HostPluginStatusChip({ status }: { status: HostPluginRuntimeStatus }) {
  const t = useT()
  return (
    <span className={`host-plugin-status host-plugin-status--${status}`}>
      {t(statusLabelKey(status))}
    </span>
  )
}

function HostImpactList({ items }: { items: HostImpactItem[] }) {
  const t = useT()
  if (!items.length) {
    return (
      <p className="settings-section-preview">{t('settings.hostPlugins.impact.none')}</p>
    )
  }
  return (
    <ul className="host-plugin-impact-list">
      {items.map((item, index) => (
        <li key={`${item.kind}-${index}`} className="settings-section-preview">
          {renderImpact(t, item)}
        </li>
      ))}
    </ul>
  )
}

function renderImpact(
  t: (key: string, params?: Record<string, string | number>) => string,
  item: HostImpactItem,
): string {
  switch (item.kind) {
    case 'shellTab':
      return t('settings.hostPlugins.impact.shellTab', {
        tab: item.appId ? `${item.tabType}:${item.appId}` : item.tabType,
      })
    case 'startupGate':
      return t('settings.hostPlugins.impact.startupGate', { id: item.gateId })
    case 'settingsNav':
      return t('settings.hostPlugins.impact.settingsNav', {
        page: t(item.titleKey),
      })
    case 'provides':
      return t('settings.hostPlugins.impact.provides', { space: item.space })
    case 'slot':
      return t('settings.hostPlugins.impact.slot', {
        slot: item.slotId,
        role: item.role,
        policy: item.policy,
      })
    case 'consumes':
      return item.optional
        ? t('settings.hostPlugins.impact.consumesOptional', { space: item.space })
        : t('settings.hostPlugins.impact.consumes', { space: item.space })
    default:
      return ''
  }
}

function HostPluginCard({
  row,
  depth,
  onNavigate,
  onToggle,
  onMessage,
  onError,
}: {
  row: HostPluginManageRow
  depth: number
  onNavigate?: (page: SettingsPage) => void
  onToggle: (id: string, enabled: boolean) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const showFiber =
    row.fiberState &&
    row.fiberState !== 'active' &&
    row.runtimeStatus !== 'applied'

  return (
    <details
      className={`host-plugin-card${
        depth > 0 ? ' host-plugin-card--nested' : ''
      }${row.tier === 'variant' ? ' host-plugin-card--variant' : ''}`}
      style={depth > 0 ? { marginInlineStart: `${depth * 12}px` } : undefined}
    >
      <summary className="host-plugin-card-summary">
        <span className="host-plugin-card-head">
          <span className="gateway-connection-main">
            <strong>{row.displayTitle ? row.displayTitle : t(row.titleKey)}</strong>
            <span className="settings-section-preview">
              {row.id}
              {` · ${t('settings.gateway.packages.layer')} ${row.layer}`}
              {row.tier === 'variant'
                ? ` · ${t('settings.hostPlugins.tier.variant')}`
                : ''}
              {showFiber
                ? ` · ${t('settings.gateway.packages.fiber')} ${row.fiberState}`
                : ''}
            </span>
            <span className="settings-section-preview">
              {row.summaryParams
                ? t(row.summaryKey, row.summaryParams)
                : t(row.summaryKey)}
            </span>
            {row.blockingReason &&
            (row.runtimeStatus === 'pending' || row.kind === 'light-app-instance') ? (
              <span className="settings-section-preview host-plugin-blocking-reason">
                {(() => {
                  const br = blockingReasonKey(row.blockingReason)
                  const fixPage = settingsPageForBlockingReason(row.blockingReason)
                  return (
                    <>
                      <span>{t(br.key, br.params)}</span>
                      {fixPage && onNavigate ? (
                        <button
                          type="button"
                          className="host-plugin-blocking-link"
                          onClick={(event) => {
                            event.preventDefault()
                            event.stopPropagation()
                            onNavigate(fixPage)
                          }}
                        >
                          {t('settings.hostPlugins.manage.openSettings')}
                        </button>
                      ) : null}
                    </>
                  )
                })()}
              </span>
            ) : null}
          </span>
          <span className="host-plugin-card-trailing">
            {row.isSelected ? (
              <span className="host-plugin-selection-badge">
                {t('settings.hostPlugins.selection.active')}
              </span>
            ) : null}
            {sourceLabelKey(row.source) ? (
              <span className="host-plugin-source-badge">
                {t(sourceLabelKey(row.source)!)}
              </span>
            ) : null}
            <HostPluginStatusChip status={row.runtimeStatus} />
            {row.manageMode === 'toggle' ? (
              <span
                className="host-plugin-card-switch"
                onClick={(e) => e.preventDefault()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <SettingsToggleRow
                  title=""
                  checked={isHostPluginUserEnabled(row.id)}
                  onChange={(checked) => onToggle(row.id, checked)}
                />
              </span>
            ) : null}
          </span>
        </span>
      </summary>
      <div className="host-plugin-card-body">
        {row.dependsOn.length ? (
          <div className="host-plugin-section">
            <h4 className="host-plugin-section-title">
              {t('settings.hostPlugins.section.dependsOn')}
            </h4>
            <p className="settings-section-preview">{row.dependsOn.join(' · ')}</p>
          </div>
        ) : null}
        {row.provides.length ? (
          <div className="host-plugin-section">
            <h4 className="host-plugin-section-title">
              {t('settings.hostPlugins.section.provides')}
            </h4>
            <p className="settings-section-preview">{row.provides.join(' · ')}</p>
          </div>
        ) : null}
        {row.injectRequired.length || row.injectOptional.length ? (
          <div className="host-plugin-section">
            <h4 className="host-plugin-section-title">
              {t('settings.hostPlugins.section.inject')}
            </h4>
            {row.injectRequired.length ? (
              <p className="settings-section-preview">
                {t('settings.hostPlugins.inject.required')}{' '}
                {row.injectRequired.join(' · ')}
              </p>
            ) : null}
            {row.injectOptional.length ? (
              <p className="settings-section-preview">
                {t('settings.hostPlugins.inject.optional')}{' '}
                {row.injectOptional.join(' · ')}
              </p>
            ) : null}
          </div>
        ) : null}
        {row.slot ? (
          <div className="host-plugin-section">
            <h4 className="host-plugin-section-title">
              {t('settings.hostPlugins.section.slot')}
            </h4>
            <p className="settings-section-preview">
              {row.slot.id} · {row.slot.role} · {row.slot.policy}
            </p>
          </div>
        ) : null}
        {row.contributions.length ? (
          <div className="host-plugin-section">
            <h4 className="host-plugin-section-title">
              {t('settings.hostPlugins.section.contributions')}
            </h4>
            <ul className="host-plugin-impact-list">
              {row.contributions.map((c) => (
                <li key={`${c.point}-${c.id}`} className="settings-section-preview">
                  {t(contributionPointLabelKey(c.point))} · {c.id}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="host-plugin-section">
          <h4 className="host-plugin-section-title">
            {t('settings.hostPlugins.section.impact')}
          </h4>
          <HostImpactList items={row.hostImpact} />
        </div>
        {row.manageMode === 'selection' && row.selectionHintKey ? (
          <p className="settings-section-preview">{t(row.selectionHintKey)}</p>
        ) : null}
        {row.manageMode === 'conditional' ? (
          <p className="settings-section-preview">
            {t('settings.hostPlugins.manage.conditional')}
          </p>
        ) : null}
        {row.manageMode === 'core' ? (
          <p className="settings-section-preview">{t('settings.hostPlugins.manage.core')}</p>
        ) : null}
        {row.settingsLink && onNavigate ? (
          <div className="settings-actions">
            {(() => {
              const providerId = providerIdForLlmHostPlugin(
                loadSettings(),
                row.id,
              )
              return providerId ? (
                <AiProviderQuickTestButton
                  providerId={providerId}
                  onMessage={onMessage}
                  onError={onError}
                />
              ) : (
                <SpeechQuickTestButton
                  pluginId={row.id}
                  onMessage={onMessage}
                  onError={onError}
                />
              )
            })()}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onNavigate(row.settingsLink!)}
            >
              {t('settings.hostPlugins.manage.openSettings')}
            </Button>
          </div>
        ) : null}
      </div>
    </details>
  )
}

function HostPluginTree({
  nodes,
  depth,
  onNavigate,
  onToggle,
  onMessage,
  onError,
}: {
  nodes: HostPluginManageNode[]
  depth: number
  onNavigate?: (page: SettingsPage) => void
  onToggle: (id: string, enabled: boolean) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  return (
    <div className="host-plugin-tree">
      {nodes.map((node) => {
        const variantChildren =
          node.children.length > 0 &&
          node.children.every((c) => c.row.tier === 'variant')
        return (
          <div key={node.row.id} className="host-plugin-tree-node">
            <HostPluginCard
              row={node.row}
              depth={depth}
              onNavigate={onNavigate}
              onToggle={onToggle}
              onMessage={onMessage}
              onError={onError}
            />
            {variantChildren ? (
              <details className="host-plugin-variants">
                <summary className="host-plugin-variants-summary">
                  <span>{t('settings.hostPlugins.variants.title')}</span>
                  <span className="settings-section-preview">
                    {t('settings.hostPlugins.variants.count', {
                      count: node.children.length,
                    })}
                  </span>
                </summary>
                <HostPluginTree
                  nodes={node.children}
                  depth={depth + 1}
                  onNavigate={onNavigate}
                  onToggle={onToggle}
                  onMessage={onMessage}
                  onError={onError}
                />
              </details>
            ) : node.children.length ? (
              <HostPluginTree
                nodes={node.children}
                depth={depth + 1}
                onNavigate={onNavigate}
                onToggle={onToggle}
                onMessage={onMessage}
                onError={onError}
              />
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

function treePreservingOrder(rows: HostPluginManageRow[]): HostPluginManageNode[] {
  const nodes = new Map<string, HostPluginManageNode>()
  for (const row of rows) nodes.set(row.id, { row, children: [] })
  const roots: HostPluginManageNode[] = []
  for (const row of rows) {
    const node = nodes.get(row.id)
    if (!node) continue
    const parentId = row.parentId
    const parent =
      parentId && parentId !== row.id ? nodes.get(parentId) : undefined
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

/** Groups stay in first-seen order. A later row appends inside its group or at the end. */
function sectionsPreservingOrder(
  rows: HostPluginManageRow[],
): HostPluginCatalogSection[] {
  const groups: HostPluginManageRow[][] = []
  const index = new Map<string, number>()
  for (const row of rows) {
    const at = index.get(row.groupId)
    if (at == null) {
      index.set(row.groupId, groups.length)
      groups.push([row])
    } else {
      groups[at]!.push(row)
    }
  }
  return groups.map((groupRows) => {
    const sample = groupRows[0]!
    return {
      groupId: sample.groupId,
      groupTitleKey: sample.groupTitleKey,
      groupOrder: sample.groupOrder,
      roots: treePreservingOrder(groupRows),
      primaryCount: groupRows.filter((row) => row.tier === 'primary').length,
      variantCount: groupRows.filter((row) => row.tier === 'variant').length,
    }
  })
}

export function HostPluginsSettingsPanel({
  onNavigate,
  onMessage,
  onError,
}: Props) {
  const t = useT()
  const [tick, setTick] = useState(0)
  const [apps, setApps] = useState<Awaited<ReturnType<typeof listApps>>>([])
  const rowOrderRef = useRef<string[]>([])
  const [gatewayTick, setGatewayTick] = useState(0)
  const bump = useCallback(() => setTick((n) => n + 1), [])

  useEffect(() => {
    if (!isGatewayPaired()) return
    void fetchGatewayConfig()
      .then((cfg) => {
        rememberGatewayGrants(cfg.grants ?? [])
        setGatewayTick((n) => n + 1)
      })
      .catch(() => {})
  }, [tick])

  useEffect(() => {
    void listApps().then(setApps)
  }, [tick])

  useEffect(() => {
    const offPlugins = subscribeHostPlugins(bump)
    const offPrefs = subscribeHostPluginPrefs(bump)
    const offFibers = subscribeFibers(bump)
    const offModules = subscribeHostModulePreview(bump)
    return () => {
      offPlugins()
      offPrefs()
      offFibers()
      offModules()
    }
  }, [bump])

  const { rows, sections, debugSnapshot } = useMemo(() => {
    void tick
    void gatewayTick
    void listFibers()
    const input = collectHostRuntimeInput()
    const gateway = isGatewayPaired()
      ? {
          connections: lastHostConnections() as import('../lib/gateway/types.ts').GatewayConnectionInfo[],
          grants: lastGatewayGrants(),
        }
      : null
    const hostRows = buildHostPluginManageCatalog(input)
    const appRows = buildLightAppCatalogRows(apps, input, gateway)
    const hostIds = new Set(hostRows.map((row) => row.id))
    const desired = [...hostRows, ...appRows.filter((row) => !hostIds.has(row.id))].filter(
      (row) => row.tier !== 'hidden',
    )
    const previous = rowOrderRef.current
    const ids = appendStableIds(
      previous,
      desired.map((row) => row.id),
    )
    rowOrderRef.current = ids
    const byId = new Map(desired.map((row) => [row.id, row]))
    const previousSet = new Set(previous)
    const placedRows: HostPluginManageRow[] = []
    const tailRows: HostPluginManageRow[] = []
    for (const id of ids) {
      const row = byId.get(id)
      if (!row) continue
      if (previous.length === 0 || previousSet.has(id)) placedRows.push(row)
      else tailRows.push(row)
    }
    const catalogRows = [...placedRows, ...tailRows]
    return {
      rows: catalogRows,
      sections: [
        ...sectionsPreservingOrder(placedRows),
        ...sectionsPreservingOrder(tailRows),
      ],
      debugSnapshot: debugHostPluginSnapshot(input),
    }
  }, [tick, gatewayTick, apps])

  const onToggle = useCallback((id: string, enabled: boolean) => {
    setHostPluginUserEnabled(id, enabled)
    reconcileHostPluginsFromCache()
  }, [])

  const appliedCount = rows.filter((r) => r.runtimeStatus === 'applied').length

  return (
    <div className="settings-stack host-plugins-panel">
      <SettingsGroup
        footer={t('settings.hostPlugins.summary', {
          total: rows.filter((r) => r.tier !== 'hidden').length,
          applied: appliedCount,
        })}
      />
      {sections.map((section, index) => (
        <SettingsGroup
          key={`${section.groupId}:${index}`}
          title={t(section.groupTitleKey)}
          footer={t('settings.hostPlugins.group.meta', {
            primary: section.primaryCount,
            variant: section.variantCount,
          })}
        >
          <HostPluginTree
            nodes={section.roots}
            depth={0}
            onNavigate={onNavigate}
            onToggle={onToggle}
            onMessage={onMessage}
            onError={onError}
          />
        </SettingsGroup>
      ))}
      {import.meta.env.DEV ? (
        <details className="host-plugin-debug">
          <summary className="host-plugin-variants-summary">
            {t('settings.hostPlugins.debug.title')}
          </summary>
          <pre className="host-plugin-debug-pre">
            {JSON.stringify(debugSnapshot, null, 2)}
          </pre>
        </details>
      ) : null}
    </div>
  )
}
