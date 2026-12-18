import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PocketApp } from '../types'
import { AppPickOverlay } from './AppPickOverlay'
import { Modal } from './Modal'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsSubPage } from './SettingsSubPage'
import { lastHostConnections } from '../lib/capability/input.ts'
import { isGatewayPaired } from '../lib/gateway/client.ts'
import {
  grantActionNeedsGateway,
  loadHostGrantSnapshot,
  revokeHostGrantsForPrincipal,
  upsertHostGrant,
} from '../lib/capability/hostGrants.ts'
import type { GatewayConnectionInfo, GatewayGrant } from '../lib/gateway/types.ts'
import {
  canOpenHostAppSettings,
  canUseHostPermissions,
  getHostPermissionStatus,
  HOST_PERMISSION_GROUPS,
  openHostAppSettings,
  requestHostPermission,
  type HostPermissionGroup,
  type HostPermissionStatus,
} from '../lib/hostPermissions.ts'
import { useT } from '../lib/i18n/react'
import { declaredRequestedCapabilities } from '../lib/hostCapabilityDeclaration.ts'
import {
  capabilitiesForAppConnection,
  collectAppGrantRows,
  hostLocalConnectionOn,
  hostLocalLabelKey,
  listAddableGrantRoutes,
  nextGrantAfterToggle,
  requestedHostLocalIds,
  summarizeAppGrantRows,
  type AddableGrantRoute,
  type AppGrantRow,
} from '../lib/library/permissionsHub.ts'
import { settingsPageForCapabilityRequests } from '../lib/settingsNav.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError.ts'

type GatewayConfig = {
  connections: GatewayConnectionInfo[]
  grants: GatewayGrant[]
}

interface Props {
  apps: PocketApp[]
  permissionAppId: string | null
  onOpenApp: (appId: string) => void
  onCloseApp: () => void
  onBack: () => void
  onGoSettings: (page?: SettingsPage) => void
}

export function LibraryPermissionsPage({
  apps,
  permissionAppId,
  onOpenApp,
  onCloseApp,
  onBack,
  onGoSettings,
}: Props) {
  const t = useT()
  const [config, setConfig] = useState<GatewayConfig>({
    connections: [],
    grants: [],
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pickAppOpen, setPickAppOpen] = useState(false)
  const [addForAppId, setAddForAppId] = useState<string | null>(null)
  const [pendingRevokeApp, setPendingRevokeApp] = useState(false)
  const [deviceStatus, setDeviceStatus] = useState<
    Record<HostPermissionGroup, HostPermissionStatus>
  >(() => {
    const next = {} as Record<HostPermissionGroup, HostPermissionStatus>
    for (const group of HOST_PERMISSION_GROUPS) {
      next[group] = canUseHostPermissions()
        ? getHostPermissionStatus(group)
        : 'unsupported'
    }
    return next
  })

  const refreshConfig = useCallback(async () => {
    setConfig(await loadHostGrantSnapshot())
  }, [])

  useEffect(() => {
    void refreshConfig().catch((err: unknown) => {
      setError(recordAndSoftMessage(err, { tags: ['LibraryPermissionsPage'] }))
    })
  }, [refreshConfig])

  const permissionApp =
    apps.find((app) => app.id === permissionAppId) ?? null

  const summaries = useMemo(
    () =>
      apps.map((app) => {
        const rows = collectAppGrantRows({
          appId: app.id,
          requests: declaredRequestedCapabilities(app),
          connections: config.connections,
          grants: config.grants,
        })
        return { app, ...summarizeAppGrantRows(rows) }
      }),
    [apps, config],
  )

  const grantRows: AppGrantRow[] = useMemo(() => {
    if (!permissionApp) return []
    return collectAppGrantRows({
      appId: permissionApp.id,
      requests: declaredRequestedCapabilities(permissionApp),
      connections: config.connections,
      grants: config.grants,
    })
  }, [config, permissionApp])

  const addable = useMemo(() => {
    const appId = addForAppId || permissionApp?.id
    if (!appId) return []
    return listAddableGrantRoutes({
      appId,
      connections: config.connections,
      grants: config.grants,
    })
  }, [addForAppId, config, permissionApp])

  const hostLocalIds = useMemo(
    () =>
      permissionApp
        ? requestedHostLocalIds(declaredRequestedCapabilities(permissionApp))
        : [],
    [permissionApp],
  )

  const hostConnections = lastHostConnections()

  const toggleRow = async (row: AppGrantRow, on: boolean) => {
    if (!permissionApp) return
    setBusy(true)
    setError('')
    try {
      const payload = nextGrantAfterToggle({
        appId: permissionApp.id,
        connectionId: row.connectionId,
        capability: row.capability,
        on,
        currentCapabilities: capabilitiesForAppConnection(
          config.grants,
          permissionApp.id,
          row.connectionId,
        ),
      })
      if (grantActionNeedsGateway(row.connectionId) && !isGatewayPaired()) {
        return
      }
      await upsertHostGrant(payload)
      await refreshConfig()
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['LibraryPermissionsPage'] }))
    } finally {
      setBusy(false)
    }
  }

  const addRoute = async (route: AddableGrantRoute) => {
    const appId = addForAppId || permissionApp?.id
    if (!appId) return
    setBusy(true)
    setError('')
    try {
      const payload = nextGrantAfterToggle({
        appId,
        connectionId: route.connectionId,
        capability: route.capability,
        on: true,
        currentCapabilities: capabilitiesForAppConnection(
          config.grants,
          appId,
          route.connectionId,
        ),
      })
      if (grantActionNeedsGateway(route.connectionId) && !isGatewayPaired()) {
        return
      }
      await upsertHostGrant(payload)
      await refreshConfig()
      if (!permissionAppId) onOpenApp(appId)
      setAddForAppId(null)
      setPickAppOpen(false)
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['LibraryPermissionsPage'] }))
    } finally {
      setBusy(false)
    }
  }

  const revokeAll = async () => {
    if (!permissionApp) return
    setBusy(true)
    setError('')
    try {
      await revokeHostGrantsForPrincipal(`app:${permissionApp.id}`)
      await refreshConfig()
      setPendingRevokeApp(false)
    } catch (err) {
      setError(recordAndSoftMessage(err, { tags: ['LibraryPermissionsPage'] }))
    } finally {
      setBusy(false)
    }
  }

  const requestDevice = async (group: HostPermissionGroup) => {
    if (!canUseHostPermissions()) return
    const status = deviceStatus[group]
    if (status === 'denied' && canOpenHostAppSettings()) {
      openHostAppSettings()
      return
    }
    const next = await requestHostPermission(group)
    setDeviceStatus((prev) => ({ ...prev, [group]: next }))
  }

  if (permissionApp) {
    return (
      <SettingsSubPage
        title={permissionApp.name}
        onBack={onCloseApp}
      >
        <div className="settings-stack">
          {error ? <p className="field-error">{error}</p> : null}
          <SettingsGroup
            title={t('library.permissions.group.grants')}
            footer={
              grantRows.length === 0
                ? t('library.permissions.grantsEmpty')
                : undefined
            }
          >
            <SettingsActionRow
              title={t('library.permissions.addCapability')}
              disabled={busy || !isGatewayPaired()}
              onClick={() => {
                setAddForAppId(permissionApp.id)
              }}
            />
            {grantRows.map((row) => (
              <SettingsActionRow
                key={`${row.connectionId}:${row.capability}`}
                title={row.capability}
                preview={
                  row.granted
                    ? t('library.permissions.grantedLine', {
                        connection: row.connectionLabel,
                      })
                    : t('library.permissions.pendingLine', {
                        connection: row.connectionLabel,
                      })
                }
                disabled={
                  busy ||
                  (grantActionNeedsGateway(row.connectionId) &&
                    !isGatewayPaired())
                }
                onClick={() => void toggleRow(row, !row.granted)}
              />
            ))}
          </SettingsGroup>
          <SettingsGroup
            title={t('library.permissions.group.device')}
            footer={
              !canUseHostPermissions()
                ? t('library.permissions.devicePreview')
                : undefined
            }
          >
            {HOST_PERMISSION_GROUPS.map((group) => (
              <SettingsActionRow
                key={group}
                title={t(`library.permissions.device.${group}`)}
                preview={t(`library.permissions.status.${deviceStatus[group]}`)}
                disabled={busy || !canUseHostPermissions()}
                onClick={() => void requestDevice(group)}
              />
            ))}
          </SettingsGroup>
          <SettingsGroup
            title={t('library.permissions.group.hostLocal')}
            footer={
              hostLocalIds.length === 0
                ? t('library.permissions.hostLocalEmpty')
                : undefined
            }
          >
            {hostLocalIds.map((id) => {
                const on = hostLocalConnectionOn(id, hostConnections)
                return (
                  <SettingsActionRow
                    key={id}
                    title={t(hostLocalLabelKey(id))}
                    preview={
                      on
                        ? t('library.permissions.hostLocalOn')
                        : t('library.permissions.hostLocalOff')
                    }
                    onClick={() =>
                      onGoSettings(
                        settingsPageForCapabilityRequests([{ connectionId: id }]),
                      )
                    }
                  />
                )
            })}
          </SettingsGroup>
          <SettingsGroup>
            <SettingsActionRow
              title={t('library.permissions.revokeAll')}
              danger
              disabled={busy}
              onClick={() => setPendingRevokeApp(true)}
            />
          </SettingsGroup>
        </div>
        {addForAppId ? (
          <AddRouteModal
            routes={addable}
            busy={busy}
            onPick={(route) => void addRoute(route)}
            onCancel={() => setAddForAppId(null)}
          />
        ) : null}
        {pendingRevokeApp ? (
          <Modal
            title={t('library.permissions.revokeTitle')}
            confirmLabel={t('library.permissions.revokeConfirm')}
            danger
            busy={busy}
            onConfirm={() => void revokeAll()}
            onCancel={() => setPendingRevokeApp(false)}
          >
            <p>
              {t('library.permissions.revokeBody', { name: permissionApp.name })}
            </p>
          </Modal>
        ) : null}
      </SettingsSubPage>
    )
  }

  return (
    <SettingsSubPage title={t('library.permissions.title')} onBack={onBack}>
      <div className="settings-stack">
        {error ? <p className="field-error">{error}</p> : null}
        {!isGatewayPaired() ? (
          <SettingsGroup>
            <SettingsActionRow
              title={t('library.permissions.needGateway')}
              onClick={() => onGoSettings('gateway')}
            />
          </SettingsGroup>
        ) : null}
        <SettingsGroup
          title={t('library.permissions.appsTitle')}
          footer={
            apps.length === 0 ? t('library.permissions.appsEmpty') : undefined
          }
        >
          <SettingsActionRow
            title={t('library.permissions.add')}
            disabled={busy || apps.length === 0}
            onClick={() => setPickAppOpen(true)}
          />
          {summaries.map(({ app, granted, pending }) => (
            <SettingsActionRow
              key={app.id}
              title={app.name}
              preview={t('library.permissions.appPreview', {
                granted: String(granted),
                pending: String(pending),
              })}
              onClick={() => onOpenApp(app.id)}
            />
          ))}
        </SettingsGroup>
      </div>
      {pickAppOpen ? (
        <AppPickOverlay
          title={t('library.permissions.pickApp')}
          apps={apps}
          emptyTitle={t('library.permissions.appsEmpty')}
          onPick={([app]) => {
            if (!app) return
            setPickAppOpen(false)
            setAddForAppId(app.id)
          }}
          onCancel={() => setPickAppOpen(false)}
        />
      ) : null}
      {addForAppId ? (
        <AddRouteModal
          routes={addable}
          busy={busy}
          onPick={(route) => void addRoute(route)}
          onCancel={() => setAddForAppId(null)}
        />
      ) : null}
    </SettingsSubPage>
  )
}

function AddRouteModal({
  routes,
  busy,
  onPick,
  onCancel,
}: {
  routes: AddableGrantRoute[]
  busy: boolean
  onPick: (route: AddableGrantRoute) => void
  onCancel: () => void
}) {
  const t = useT()
  return (
    <Modal
      title={t('library.permissions.addCapability')}
      busy={busy}
      lockCancelWhileBusy={false}
      cancelLabel={t('prompts.modal.cancel')}
      onCancel={onCancel}
    >
      {routes.length === 0 ? (
        <p>{t('library.permissions.addEmpty')}</p>
      ) : (
        <SettingsGroup>
          {routes.map((route) => (
            <SettingsActionRow
              key={`${route.connectionId}:${route.capability}`}
              title={route.capability}
              preview={route.connectionLabel}
              disabled={busy}
              onClick={() => onPick(route)}
            />
          ))}
        </SettingsGroup>
      )}
    </Modal>
  )
}
