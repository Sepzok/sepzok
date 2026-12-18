import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AppPickOverlay } from './AppPickOverlay'
import { Button } from './Button'
import { Field, TextArea, TextInput } from './Field'
import { HostToast } from './HostToast'
import { Modal } from './Modal'
import { Notice } from './Notice'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsChoiceRow } from './SettingsChoiceRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsGroupItem } from './SettingsGroupItem'
import { SettingsNavRow } from './SettingsNavRow'
import { isNativeShell } from '../lib/a2hs'
import { nativeGatewayBaseUrl } from '../lib/gateway/androidBridge'
import {
  deleteGatewayConnection,
  exportGatewayAudit,
  fetchGatewayAuditTail,
  fetchGatewayConfig,
  isGatewayPaired,
  pairGatewaySession,
  probeGatewayHealth,
  refreshMcpTools,
  resetCorruptGatewayStorage,
  revokeGatewayGrants,
  toggleGatewayConnection,
  upsertGatewayConnection,
  upsertGatewayCredential,
  upsertGatewayGrant,
} from '../lib/gateway/client'
import {
  revokeHostGrantsForPrincipal,
  upsertHostGrant,
} from '../lib/capability/hostGrants.ts'
import {
  mcpDraftToConnection,
  parseMcpServersJson,
} from '../lib/gateway/mcpConfig'
import {
  loadGatewaySettings,
  saveGatewaySettings,
} from '../lib/gateway/settings'
import { syncHostLlmToGateway } from '../lib/gateway/syncLlm'
import { syncHostWebSearchToGatewayIfReady } from '../lib/gateway/syncWebSearch'
import { syncHostSpeechToGatewayIfReady } from '../lib/gateway/syncSpeech'
import type { GatewayConnectionInfo, GatewayGrant } from '../lib/gateway/types'
import { communityTemplates, officialHostPackages } from '../lib/capability/packages/catalog.ts'
import { installCapabilityTemplate } from '../lib/capability/packages/install.ts'
import { disposeConnectionFiber, listFibers, subscribeFibers } from '../lib/capability/fiber.ts'
import { adoptHostConnections, shouldAdoptConnectionSnapshot } from '../lib/capability/plugins/connections.ts'
import { subscribeHostPlugins } from '../lib/capability/context.ts'
import type { CapabilityPackage, ConnectionFiber } from '../lib/capability/types.ts'
import { listApps } from '../lib/db'
import type { PocketApp } from '../types'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { useT } from '../lib/i18n/react'

function isMcpConn(c: GatewayConnectionInfo): boolean {
  return c.type === 'mcp' || c.provider === 'mcp'
}

export type GatewaySettingsSection =
  | 'hub'
  | 'pair'
  | 'mcp'
  | 'packages'
  | 'agent'
  | 'agent-mcp'
  | 'agent-other'
  | 'appGrant'
  | 'audit'

export type GatewayNavSection = Exclude<GatewaySettingsSection, 'hub'>

interface Props {
  section?: GatewaySettingsSection
  onNavigate?: (section: GatewayNavSection) => void
  onOpenHostPlugins?: () => void
}

export function GatewaySettingsPanel({
  section = 'hub',
  onNavigate,
  onOpenHostPlugins,
}: Props) {
  const t = useT()
  const fail = (err: unknown, fallback = '') =>
    recordAndKeepMessage(err, fallback, { kind: 'host', tags: ['settings', 'gateway'] })
  const nativeShell = isNativeShell()
  const nativeBase = nativeShell ? nativeGatewayBaseUrl() : ''
  const initial = loadGatewaySettings()
  const [baseUrl, setBaseUrl] = useState(
    nativeShell ? nativeBase : initial.baseUrl,
  )
  const [paired, setPaired] = useState(isGatewayPaired())
  const [version, setVersion] = useState('')
  const [connections, setConnections] = useState<GatewayConnectionInfo[]>([])
  /** True only after fetchGatewayConfig succeeds while paired. */
  const [connectionsFetched, setConnectionsFetched] = useState(false)
  const [grants, setGrants] = useState<GatewayGrant[]>([])
  const [apps, setApps] = useState<PocketApp[]>([])
  const [selectedAppId, setSelectedAppId] = useState('')
  const [pickAppOpen, setPickAppOpen] = useState(false)
  const [grantOpen, setGrantOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingRevokeApp, setPendingRevokeApp] = useState(false)
  const [auditPreview, setAuditPreview] = useState('')
  const [configCorrupt, setConfigCorrupt] = useState(false)
  const [credentialsCorrupt, setCredentialsCorrupt] = useState(false)

  const [mcpJson, setMcpJson] = useState(
    '{\n  "mcpServers": {\n    "example": {\n      "url": "https://mcp.example.com/mcp",\n      "headers": {\n        "Authorization": "Bearer <TOKEN>"\n      }\n    }\n  }\n}',
  )
  const [fibers, setFibers] = useState<ConnectionFiber[]>(() => listFibers())
  const [pkgId, setPkgId] = useState('template-http-json')
  const [pkgConnectionId, setPkgConnectionId] = useState('')
  const [pkgLabel, setPkgLabel] = useState('')
  const [pkgBaseUrl, setPkgBaseUrl] = useState('')
  const [pkgToken, setPkgToken] = useState('')
  const [pkgMcpJson, setPkgMcpJson] = useState('')

  const refreshConfig = useCallback(async () => {
    if (!isGatewayPaired()) return
    const cfg = await fetchGatewayConfig()
    setConnections(cfg.connections)
    setGrants(cfg.grants)
    setConnectionsFetched(true)
  }, [])

  useEffect(() => {
    void listApps().then((all) => {
      setApps(all.filter((a) => a.role !== 'home'))
    })
  }, [])

  useEffect(() => subscribeFibers(() => setFibers(listFibers())), [])
  useEffect(
    () => subscribeHostPlugins(() => setFibers((rows) => [...rows])),
    [],
  )

  useEffect(() => {
    if (!paired) {
      setConnections([])
      setGrants([])
      setConnectionsFetched(false)
      adoptHostConnections([])
      return
    }
    setConnectionsFetched(false)
  }, [paired])

  useEffect(() => {
    if (
      !shouldAdoptConnectionSnapshot({
        paired,
        fetched: connectionsFetched,
      })
    ) {
      return
    }
    adoptHostConnections(connections)
  }, [connections, connectionsFetched, paired])

  useEffect(() => {
    if (!paired) return
    void refreshConfig().catch((err) => {
      setError(fail(err))
    })
    void probeGatewayHealth()
      .then((h) => {
        setConfigCorrupt(Boolean(h.configCorrupt))
        setCredentialsCorrupt(Boolean(h.credentialsCorrupt))
        if (h.version) setVersion(h.version)
      })
      .catch(() => {
        /* health optional when already paired */
      })
  }, [paired, refreshConfig])

  const saveUrl = () => {
    try {
      const nextBase = nativeShell
        ? nativeBase
        : baseUrl.trim().replace(/\/$/, '')
      saveGatewaySettings({
        baseUrl: nextBase,
        hostSessionSecret: loadGatewaySettings().hostSessionSecret,
      })
      setBaseUrl(nextBase)
      setError('')
      setMessage(nativeShell ? t('settings.gateway.msg.urlSavedAndroid') : t('settings.gateway.msg.urlSaved'))
    } catch (err) {
      setError(fail(err))
    }
  }

  const testAndPair = async () => {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      saveUrl()
      const settings = {
        ...loadGatewaySettings(),
        baseUrl: nativeShell
          ? nativeBase
          : baseUrl.trim().replace(/\/$/, ''),
      }
      const health = await probeGatewayHealth(settings)
      setVersion(health.version || '')
      setConfigCorrupt(Boolean(health.configCorrupt))
      setCredentialsCorrupt(Boolean(health.credentialsCorrupt))
      await pairGatewaySession(settings)
      setConnectionsFetched(false)
      setPaired(true)
      await refreshConfig()
      try {
        const sync = await syncHostLlmToGateway()
        const web = await syncHostWebSearchToGatewayIfReady()
        const speech = await syncHostSpeechToGatewayIfReady()
        const version = health.version
          ? t('settings.gateway.msg.versionSuffix', { version: health.version })
          : ''
        const extras = [web, speech]
          .filter((x) => x.status === 'ok')
          .map((x) => x.message)
        const syncText = extras.length
          ? `${sync.message} ${extras.join(' ')}`
          : sync.message
        setMessage(
          nativeShell
            ? t('settings.gateway.msg.paired', { version, sync: syncText })
            : t('settings.gateway.msg.pairedDesktop', { version, sync: syncText }),
        )
        const syncErrMsg = [web, speech]
          .filter((x) => x.status === 'error')
          .map((x) => x.message)
          .join(' ')
        if (syncErrMsg) {
          setError(fail(syncErrMsg))
        }
      } catch (syncErr) {
        const version = health.version
          ? t('settings.gateway.msg.versionSuffix', { version: health.version })
          : ''
        setMessage(
          nativeShell
            ? t('settings.gateway.msg.pairedShort', { version })
            : t('settings.gateway.msg.pairedDesktopShort', { version }),
        )
        const llmMsg =
          syncErr instanceof Error
            ? t('settings.gateway.err.llmSync', { message: syncErr.message })
            : String(syncErr)
        const web = await syncHostWebSearchToGatewayIfReady()
        const speech = await syncHostSpeechToGatewayIfReady()
        const extraErr = [web, speech]
          .filter((x) => x.status === 'error')
          .map((x) => x.message)
          .join(' ')
        setError(fail(extraErr ? `${llmMsg} ${extraErr}` : llmMsg))
      }
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const syncLlm = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const sync = await syncHostLlmToGateway()
      const web = await syncHostWebSearchToGatewayIfReady()
      const speech = await syncHostSpeechToGatewayIfReady()
      await refreshConfig()
      const extras = [web, speech]
        .filter((x) => x.status === 'ok')
        .map((x) => x.message)
      setMessage(
        extras.length ? `${sync.message} ${extras.join(' ')}` : sync.message,
      )
      const syncErrMsg = [web, speech]
        .filter((x) => x.status === 'error')
        .map((x) => x.message)
        .join(' ')
      if (syncErrMsg) {
        setError(fail(syncErrMsg))
      }
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const resetCorrupt = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await resetCorruptGatewayStorage()
      setConfigCorrupt(false)
      setCredentialsCorrupt(false)
      await refreshConfig()
      setMessage(
        result.reset
          ? t('settings.gateway.corrupt.resetDone')
          : t('settings.gateway.corrupt.resetNone'),
      )
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const deleteGatewayConnectionById = async (connectionId: string) => {
    setBusy(true)
    setError('')
    try {
      await deleteGatewayConnection(connectionId)
      disposeConnectionFiber(connectionId)
      await refreshConfig()
      setMessage(t('settings.gateway.msg.connectionDeleted', { id: connectionId }))
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const installMcpJson = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { drafts, errors } = parseMcpServersJson(mcpJson)
      if (errors.length) {
        throw new Error(errors.join('；'))
      }
      if (!drafts.length) throw new Error(t('settings.gateway.mcp.err.empty'))
      const names: string[] = []
      for (const draft of drafts) {
        await upsertGatewayCredential(draft.credentialRef, {
          type: 'headers',
          headers: draft.credential.headers,
          value: draft.credential.value,
        })
        await upsertGatewayConnection(mcpDraftToConnection(draft))
        try {
          await refreshMcpTools(draft.id)
        } catch (refreshErr) {
          // Connection saved; tools can be refreshed later
          console.warn('mcp refresh', refreshErr)
        }
        names.push(draft.id)
      }
      await refreshConfig()
      setMessage(
        t('settings.gateway.mcp.msg.installed', { names: names.join(', ') }),
      )
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const installPackage = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const pack = communityTemplates().find((p) => p.id === pkgId)
      if (!pack) throw new Error(t('settings.gateway.packages.err.official'))
      const result = await installCapabilityTemplate(
        {
          packageId: pack.id,
          connectionId: pkgConnectionId.trim() || undefined,
          label: pkgLabel.trim() || undefined,
          baseUrl: pkgBaseUrl.trim() || undefined,
          credential:
            pack.needsCredential && pack.connectionType !== 'mcp' && pkgToken.trim()
              ? { type: 'bearer', token: pkgToken.trim() }
              : undefined,
          mcpJson: pack.connectionType === 'mcp' ? pkgMcpJson : undefined,
        },
        connections.map((c) => c.id),
      )
      await refreshConfig()
      setPkgToken('')
      setMessage(t('settings.gateway.packages.msg.installed', { id: result.connectionId }))
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const onRefreshMcp = async (connectionId: string) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await refreshMcpTools(connectionId)
      await refreshConfig()
      const n = result.tools?.length ?? 0
      setMessage(t('settings.gateway.mcp.msg.refreshed', { id: connectionId, count: n }))
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const onToggleConnection = async (connectionId: string, enabled: boolean) => {
    setBusy(true)
    setError('')
    try {
      await toggleGatewayConnection(connectionId, enabled)
      await refreshConfig()
      setMessage(enabled ? t('settings.gateway.msg.connectionEnabled', { id: connectionId }) : t('settings.gateway.msg.connectionDisabled', { id: connectionId }))
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const agentCapabilities = (connectionId: string): string[] => {
    const g = grants.find((x) => x.principal === 'agent' && x.connectionId === connectionId)
    return g?.capabilities || []
  }

  const appCapabilities = (appId: string, connectionId: string): string[] => {
    const g = grants.find(
      (x) => x.principal === `app:${appId}` && x.connectionId === connectionId,
    )
    return g?.capabilities || []
  }

  const toggleAgentCap = async (connectionId: string, capName: string, on: boolean) => {
    const current = new Set(agentCapabilities(connectionId))
    if (on) current.add(capName)
    else current.delete(capName)
    await upsertGatewayGrant({
      principal: 'agent',
      connectionId,
      capabilities: [...current],
      enabled: current.size > 0,
    })
    await refreshConfig()
  }

  const toggleAppCap = async (appId: string, connectionId: string, capName: string, on: boolean) => {
    const current = new Set(appCapabilities(appId, connectionId))
    if (on) current.add(capName)
    else current.delete(capName)
    await upsertHostGrant({
      principal: `app:${appId}`,
      connectionId,
      capabilities: [...current],
      enabled: current.size > 0,
    })
    await refreshConfig()
  }

  const revokeApp = async (appId: string) => {
    setBusy(true)
    try {
      await revokeHostGrantsForPrincipal(`app:${appId}`)
      await refreshConfig()
      setMessage(t('settings.gateway.appGrant.msg.revoked', { id: appId }))
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const loadAudit = async () => {
    setBusy(true)
    try {
      const data = await fetchGatewayAuditTail(30)
      setAuditPreview(JSON.stringify(data.entries, null, 2))
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const downloadAudit = async () => {
    setBusy(true)
    try {
      const text = await exportGatewayAudit()
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'pocket-gateway-audit.jsonl'
      a.click()
      URL.revokeObjectURL(url)
      setMessage(t('settings.gateway.audit.msg.exported'))
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusy(false)
    }
  }

  const mcpConnections = connections.filter(isMcpConn)
  const otherConnections = connections.filter((c) => !isMcpConn(c))
  const pairPreview = paired
    ? version
      ? t('settings.gateway.nav.pair.pairedVersion', { version })
      : t('settings.gateway.nav.pair.paired')
    : t('settings.gateway.nav.pair.unpaired')

  const banners = (
    <>
      <HostToast message={message} onDismiss={() => setMessage('')} />
      <HostToast
        message={error}
        tone="error"
        onDismiss={() => setError('')}
      />
    </>
  )

  const pairBody = (
    <div className="settings-stack">
      <SettingsGroup
        footer={
          nativeShell
            ? t('settings.gateway.pair.transport.hint')
            : t('settings.gateway.serviceUrl.hint')
        }
      >
      {nativeShell ? (
        <Field label={t('settings.gateway.pair.transport')}>
          <TextInput value={nativeBase} readOnly autoComplete="off" />
        </Field>
      ) : (
        <Field
          label={t('settings.gateway.serviceUrl')}
          action={
            <Button variant="primary" size="sm" onClick={saveUrl}>
              {t('settings.gateway.saveUrl')}
            </Button>
          }
        >
          <TextInput
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="http://127.0.0.1:18402"
            autoComplete="off"
          />
        </Field>
      )}
        <SettingsActionRow
          title={t('settings.gateway.testAndPair')}
          busy={busy}
          busyLabel={t('settings.common.loading')}
          onClick={() => void testAndPair()}
        />
        <SettingsActionRow
          title={t('settings.gateway.syncLlm')}
          disabled={!paired}
          busy={busy}
          busyLabel={t('settings.common.loading')}
          onClick={() => void syncLlm()}
        />
      </SettingsGroup>
    </div>
  )

  const mcpBody = (
    <div className="settings-stack">
      <SettingsGroup footer={t('settings.gateway.mcp.hint')}>
        <Field label={t('settings.gateway.mcp.json')}>
          <TextArea
            rows={10}
            value={mcpJson}
            onChange={(e) => setMcpJson(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </Field>
        <SettingsActionRow
          title={t('settings.gateway.mcp.install')}
          disabled={busy}
          busy={busy}
          busyLabel={t('settings.common.loading')}
          onClick={() => void installMcpJson()}
        />
      </SettingsGroup>
      {mcpConnections.length ? (
        <SettingsGroup>
          {mcpConnections.map((c) => (
            <SettingsGroupItem key={c.id} className="gateway-connection-card">
              <div className="gateway-connection-head">
                <div className="gateway-connection-main">
                  <strong>{c.label || c.id}</strong>
                  <span className="settings-section-preview">
                    {c.id} · {c.baseUrl}
                    {c.routes?.length
                      ? ` · ${t('settings.gateway.mcp.toolsCount', { count: c.routes.length })}`
                      : ` · ${t('settings.gateway.mcp.noTools')}`}
                  </span>
                </div>
                <div className="gateway-connection-actions">
                  <Button
                    size="sm"
                    variant={c.enabled ? 'primary' : 'ghost'}
                    onClick={() => void onToggleConnection(c.id, !c.enabled)}
                    disabled={busy}
                  >
                    {c.enabled ? t('settings.common.enabled') : t('settings.common.disabled')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void onRefreshMcp(c.id)}
                    disabled={busy}
                  >
                    {t('settings.gateway.mcp.refreshTools')}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => void deleteGatewayConnectionById(c.id)}
                    disabled={busy}
                  >
                    {t('settings.gateway.mcp.uninstall')}
                  </Button>
                </div>
              </div>
              {c.routes?.length ? (
                <p className="settings-section-preview">{c.routes.map((r) => r.name).join(', ')}</p>
              ) : null}
            </SettingsGroupItem>
          ))}
        </SettingsGroup>
      ) : null}
    </div>
  )

  const selectedPack: CapabilityPackage | undefined = communityTemplates().find(
    (p) => p.id === pkgId,
  )

  const packagesBody = (
    <div className="settings-stack">
      {onOpenHostPlugins ? (
        <SettingsGroup
          title={t('settings.gateway.packages.sources')}
          hint={t('settings.gateway.packages.hint')}
        >
          <SettingsNavRow
            title={t('settings.nav.hostPlugins')}
            preview={t('settings.nav.hostPlugins.preview')}
            onClick={onOpenHostPlugins}
          />
        </SettingsGroup>
      ) : (
        <SettingsGroup
          title={t('settings.gateway.packages.sources')}
          hint={t('settings.gateway.packages.hint')}
        />
      )}
      <SettingsGroup title={t('settings.gateway.packages.official')}>
        {officialHostPackages().map((p) => {
          const fiber = fibers.find((f) => f.id === p.suggestedConnectionId)
          const conn = connections.find((c) => c.id === p.suggestedConnectionId)
          return (
            <SettingsGroupItem key={p.id} className="gateway-connection-card">
              <div className="gateway-connection-head">
                <div className="gateway-connection-main">
                  <strong>{p.title}</strong>
                  <span className="settings-section-preview">
                    {p.suggestedConnectionId}
                    {conn?.enabled ? ` · ${t('settings.common.enabled')}` : ''}
                    {fiber
                      ? ` · ${t('settings.gateway.packages.fiber')} ${fiber.state}`
                      : ''}
                  </span>
                  <span className="settings-section-preview">{p.summary}</span>
                </div>
              </div>
            </SettingsGroupItem>
          )
        })}
      </SettingsGroup>
      <SettingsGroup title={t('settings.gateway.packages.templates')}>
        {communityTemplates().map((p) => (
          <SettingsChoiceRow
            key={p.id}
            title={p.title}
            preview={p.summary}
            selected={pkgId === p.id}
            onClick={() => {
              setPkgId(p.id)
              setPkgBaseUrl('')
              setPkgMcpJson(p.mcpInstallExample || '')
            }}
          />
        ))}
      </SettingsGroup>
      {selectedPack ? (
        <SettingsGroup
          title={selectedPack.title}
          footer={
            selectedPack.needsCredential ? selectedPack.credentialHint : undefined
          }
        >
          {selectedPack.connectionType === 'mcp' ? (
            <Field label={t('settings.gateway.packages.mcpJson')}>
              <TextArea
                rows={8}
                value={pkgMcpJson}
                onChange={(e) => setPkgMcpJson(e.target.value)}
                spellCheck={false}
                autoComplete="off"
              />
            </Field>
          ) : (
            <>
              <Field label={t('settings.gateway.packages.connectionId')}>
                <TextInput
                  value={pkgConnectionId}
                  onChange={(e) => setPkgConnectionId(e.target.value)}
                  placeholder={selectedPack.suggestedConnectionId}
                  autoComplete="off"
                />
              </Field>
              <Field label={t('settings.gateway.packages.label')}>
                <TextInput
                  value={pkgLabel}
                  onChange={(e) => setPkgLabel(e.target.value)}
                  placeholder={selectedPack.draft.label}
                  autoComplete="off"
                />
              </Field>
              <Field label={t('settings.gateway.packages.baseUrl')}>
                <TextInput
                  value={pkgBaseUrl}
                  onChange={(e) => setPkgBaseUrl(e.target.value)}
                  placeholder={selectedPack.draft.baseUrl || ''}
                  autoComplete="off"
                />
              </Field>
              {selectedPack.needsCredential ? (
                <Field label={t('settings.gateway.packages.credential')}>
                  <TextInput
                    value={pkgToken}
                    onChange={(e) => setPkgToken(e.target.value)}
                    type="password"
                    autoComplete="off"
                  />
                </Field>
              ) : null}
            </>
          )}
          <SettingsActionRow
            title={t('settings.gateway.packages.install')}
            disabled={busy}
            busy={busy}
            busyLabel={t('settings.common.loading')}
            onClick={() => void installPackage()}
          />
        </SettingsGroup>
      ) : null}
    </div>
  )

  const agentRevokeBar = (
    <SettingsGroup>
      <SettingsActionRow
        title={t('settings.gateway.agent.revokeAll')}
        danger
        disabled={busy}
        onClick={() => void revokeGatewayGrants('agent').then(refreshConfig)}
      />
    </SettingsGroup>
  )

  const agentMcpBody = (
    <div className="settings-stack">
      {mcpConnections.length ? (
        <SettingsGroup>
          {mcpConnections.map((conn) => (
            <SettingsGroupItem key={conn.id} className="gateway-connection-card">
              <div className="gateway-connection-head">
                <div className="gateway-connection-main">
                  <strong>{conn.label || conn.id}</strong>
                  <span className="settings-section-preview">{conn.provider || conn.type}</span>
                </div>
                <div className="gateway-connection-actions">
                  <Button
                    size="sm"
                    variant={conn.enabled ? 'primary' : 'ghost'}
                    onClick={() => void onToggleConnection(conn.id, !conn.enabled)}
                    disabled={busy}
                  >
                    {conn.enabled ? t('settings.common.enabled') : t('settings.common.disabled')}
                  </Button>
                </div>
              </div>
              {conn.routes?.length ? (
                <div className="gateway-route-grants">
                  {conn.routes.map((route) => {
                    const on = agentCapabilities(conn.id).includes(route.name)
                    return (
                      <Button
                        key={route.name}
                        size="sm"
                        variant={on ? 'primary' : 'ghost'}
                        disabled={!conn.enabled || busy}
                        onClick={() => void toggleAgentCap(conn.id, route.name, !on)}
                      >
                        {route.name}
                        {on ? t('settings.gateway.agent.authorized') : ''}
                      </Button>
                    )
                  })}
                </div>
              ) : (
                <p className="settings-section-preview">{t('settings.gateway.agent.refreshFirst')}</p>
              )}
            </SettingsGroupItem>
          ))}
        </SettingsGroup>
      ) : (
        <SettingsGroup footer={t('settings.gateway.agent.refreshFirst')} />
      )}
      {agentRevokeBar}
    </div>
  )

  const agentOtherBody = (
    <div className="settings-stack">
      {otherConnections.length ? (
        <SettingsGroup>
          {otherConnections.map((conn) => (
            <SettingsGroupItem key={conn.id} className="gateway-connection-card">
              <div className="gateway-connection-head">
                <div className="gateway-connection-main">
                  <strong>{conn.label || conn.id}</strong>
                  <span className="settings-section-preview">
                    {conn.provider || conn.type}
                    {conn.baseUrl ? ` · ${conn.baseUrl}` : ''}
                    {conn.defaultModel ? ` · model=${conn.defaultModel}` : ''}
                  </span>
                </div>
                <div className="gateway-connection-actions">
                  <Button
                    size="sm"
                    variant={conn.enabled ? 'primary' : 'ghost'}
                    onClick={() => void onToggleConnection(conn.id, !conn.enabled)}
                    disabled={busy}
                  >
                    {conn.enabled ? t('settings.common.enabled') : t('settings.common.disabled')}
                  </Button>
                </div>
              </div>
              {conn.routes?.length ? (
                <div className="gateway-route-grants">
                  <p className="settings-section-preview">{t('settings.gateway.agent.capsLabel')}</p>
                  {conn.routes.map((route) => {
                    const on = agentCapabilities(conn.id).includes(route.name)
                    return (
                      <Button
                        key={route.name}
                        size="sm"
                        variant={on ? 'primary' : 'ghost'}
                        disabled={!conn.enabled || busy}
                        onClick={() => void toggleAgentCap(conn.id, route.name, !on)}
                      >
                        {route.name}
                        {on ? t('settings.gateway.agent.authorized') : ''}
                      </Button>
                    )
                  })}
                </div>
              ) : null}
            </SettingsGroupItem>
          ))}
        </SettingsGroup>
      ) : (
        <SettingsGroup footer={t('settings.gateway.nav.mcp.empty')} />
      )}
      {agentRevokeBar}
    </div>
  )

  const agentHubBody = (
    <div className="settings-stack">
      {banners}
      <SettingsGroup>
        <SettingsNavRow
          title={t('settings.gateway.agent.mcpTitle')}
          preview={
            mcpConnections.length
              ? t('settings.gateway.nav.mcp.count', {
                  count: mcpConnections.length,
                })
              : t('settings.gateway.nav.mcp.empty')
          }
          onClick={() => onNavigate?.('agent-mcp')}
        />
        <SettingsNavRow
          title={t('settings.gateway.agent.otherTitle')}
          preview={
            otherConnections.length
              ? t('settings.gateway.nav.mcp.count', {
                  count: otherConnections.length,
                })
              : t('settings.gateway.nav.mcp.empty')
          }
          onClick={() => onNavigate?.('agent-other')}
        />
      </SettingsGroup>
    </div>
  )

  const grantApp = apps.find((a) => a.id === selectedAppId)
  const appGrantBody = (
    <div className="gateway-app-grants settings-stack">
      {apps.length ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.gateway.appGrant.selectApp')}
            disabled={busy}
            onClick={() => setPickAppOpen(true)}
          />
        </SettingsGroup>
      ) : (
        <SettingsGroup footer={t('settings.gateway.appGrant.empty')} />
      )}
      {pickAppOpen ? (
        <AppPickOverlay
          title={t('settings.gateway.appGrant.selectApp')}
          apps={apps}
          emptyTitle={t('settings.gateway.appGrant.empty')}
          onPick={([app]) => {
            if (!app) return
            setSelectedAppId(app.id)
            setPickAppOpen(false)
            setGrantOpen(true)
          }}
          onCancel={() => setPickAppOpen(false)}
        />
      ) : null}
      {grantOpen && selectedAppId ? (
        <Modal
          title={t('settings.gateway.appGrant.permissionsTitle', {
            name: grantApp?.name || selectedAppId,
          })}
          busy={busy}
          lockCancelWhileBusy={false}
          cancelLabel={t('settings.gateway.appGrant.done')}
          onCancel={() => {
            setGrantOpen(false)
            setSelectedAppId('')
            setPendingRevokeApp(false)
          }}
        >
          <SettingsGroup>
            {connections
              .filter((conn) => conn.enabled && conn.routes?.length)
              .map((conn) => (
                <SettingsGroupItem
                  key={`${selectedAppId}-${conn.id}`}
                  className="gateway-connection-card"
                >
                  <div className="gateway-connection-main">
                    <strong>{conn.label || conn.id}</strong>
                    <span className="settings-section-preview">{conn.id}</span>
                  </div>
                  <div className="gateway-route-grants">
                    {conn.routes!.map((route) => {
                      const on = appCapabilities(selectedAppId, conn.id).includes(
                        route.name,
                      )
                      return (
                        <Button
                          key={route.name}
                          size="sm"
                          variant={on ? 'primary' : 'ghost'}
                          disabled={busy}
                          onClick={() =>
                            void toggleAppCap(
                              selectedAppId,
                              conn.id,
                              route.name,
                              !on,
                            )
                          }
                        >
                          {route.name}
                          {on ? t('settings.gateway.agent.authorized') : ''}
                        </Button>
                      )
                    })}
                  </div>
                </SettingsGroupItem>
              ))}
          </SettingsGroup>
          <SettingsGroup>
            <SettingsActionRow
              title={t('settings.gateway.appGrant.revokeApp')}
              danger
              disabled={busy}
              onClick={() => setPendingRevokeApp(true)}
            />
          </SettingsGroup>
        </Modal>
      ) : null}
      {pendingRevokeApp && selectedAppId ? (
        <Modal
          title={t('settings.gateway.appGrant.confirmRevokeTitle')}
          confirmLabel={t('settings.gateway.appGrant.confirmRevoke')}
          danger
          onConfirm={() => {
            const id = selectedAppId
            setPendingRevokeApp(false)
            setGrantOpen(false)
            setSelectedAppId('')
            void revokeApp(id)
          }}
          onCancel={() => setPendingRevokeApp(false)}
        >
          <p>
            {t('settings.gateway.appGrant.confirmRevokeBody', {
              name: grantApp?.name || selectedAppId,
            })}
          </p>
        </Modal>
      ) : null}
    </div>
  )

  const auditBody = (
    <div className="settings-stack">
      <SettingsGroup
        footer={auditPreview ? undefined : t('settings.gateway.audit.empty')}
      >
        <SettingsActionRow
          title={t('settings.gateway.audit.preview')}
          disabled={busy}
          busy={busy}
          busyLabel={t('settings.common.loading')}
          onClick={() => void loadAudit()}
        />
        <SettingsActionRow
          title={t('settings.gateway.audit.export')}
          disabled={busy}
          busy={busy}
          busyLabel={t('settings.common.loading')}
          onClick={() => void downloadAudit()}
        />
      </SettingsGroup>
      {auditPreview ? (
        <pre className="gateway-audit-preview">{auditPreview}</pre>
      ) : null}
    </div>
  )

  const needsPair =
    section !== 'hub' &&
    section !== 'pair' &&
    !section.startsWith('agent') &&
    !paired
  // Agent hub/leaves still require pair (agent itself needs connections).
  const needsPairForAgent =
    (section === 'agent' || section.startsWith('agent-')) && !paired

  let body: ReactNode = null
  if (section === 'hub') {
    body = (
      <div className="settings-stack gateway-settings">
        {banners}
        <SettingsGroup
          footer={!paired ? t('settings.gateway.hub.needPair') : undefined}
        >
          <SettingsNavRow
            title={t('settings.gateway.nav.pair')}
            preview={pairPreview}
            onClick={() => onNavigate?.('pair')}
          />
          {paired ? (
            <>
              <SettingsNavRow
                title={t('settings.gateway.nav.mcp')}
                preview={
                  mcpConnections.length
                    ? t('settings.gateway.nav.mcp.count', {
                        count: mcpConnections.length,
                      })
                    : t('settings.gateway.nav.mcp.empty')
                }
                onClick={() => onNavigate?.('mcp')}
              />
              <SettingsNavRow
                title={t('settings.gateway.nav.packages')}
                preview={t('settings.gateway.nav.packages.preview', {
                  official: officialHostPackages().length,
                  templates: communityTemplates().length,
                })}
                onClick={() => onNavigate?.('packages')}
              />
              <SettingsNavRow
                title={t('settings.gateway.nav.agent')}
                preview={t('settings.gateway.nav.agent.preview', {
                  count: connections.length,
                })}
                onClick={() => onNavigate?.('agent')}
              />
              <SettingsNavRow
                title={t('settings.gateway.nav.appGrant')}
                preview={
                  apps.length
                    ? t('settings.gateway.nav.appGrant.hasApps')
                    : t('settings.gateway.nav.appGrant.noApps')
                }
                onClick={() => onNavigate?.('appGrant')}
              />
              <SettingsNavRow
                title={t('settings.gateway.nav.audit')}
                preview={
                  auditPreview
                    ? t('settings.gateway.nav.audit.loaded')
                    : t('settings.gateway.nav.audit.idle')
                }
                onClick={() => onNavigate?.('audit')}
              />
            </>
          ) : null}
        </SettingsGroup>
        {configCorrupt || credentialsCorrupt ? (
          <Notice
            tone="error"
            actions={
              <Button size="sm" disabled={busy} onClick={() => void resetCorrupt()}>
                {t('settings.gateway.corrupt.reset')}
              </Button>
            }
          >
            {t('settings.gateway.corrupt.banner', {
              parts: [
                configCorrupt ? t('settings.gateway.corrupt.config') : '',
                credentialsCorrupt
                  ? t('settings.gateway.corrupt.credentials')
                  : '',
              ]
                .filter(Boolean)
                .join('/'),
            })}
          </Notice>
        ) : null}
      </div>
    )
  } else if (needsPair || needsPairForAgent) {
    body = (
      <div className="settings-stack">
        {banners}
        <SettingsGroup footer={t('settings.gateway.hub.needPairFirst')} />
      </div>
    )
  } else if (section === 'pair') {
    body = (
      <div className="settings-stack">
        {banners}
        {pairBody}
      </div>
    )
  } else if (section === 'mcp') {
    body = (
      <div className="settings-stack">
        {banners}
        {mcpBody}
      </div>
    )
  } else if (section === 'packages') {
    body = (
      <div className="settings-stack">
        {banners}
        {packagesBody}
      </div>
    )
  } else if (section === 'agent') {
    body = agentHubBody
  } else if (section === 'agent-mcp') {
    body = (
      <div className="settings-stack">
        {banners}
        {agentMcpBody}
      </div>
    )
  } else if (section === 'agent-other') {
    body = (
      <div className="settings-stack">
        {banners}
        {agentOtherBody}
      </div>
    )
  } else if (section === 'appGrant') {
    body = (
      <div className="settings-stack">
        {banners}
        {appGrantBody}
      </div>
    )
  } else {
    body = (
      <div className="settings-stack">
        {banners}
        {auditBody}
      </div>
    )
  }

  return body
}
