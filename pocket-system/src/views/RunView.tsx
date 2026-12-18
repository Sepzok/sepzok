import { PERSONAL_WEB } from '../lib/personalWeb.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActionMenu } from '../components/ActionMenu'
import { Button } from '../components/Button'
import { MoreDotsIcon } from '../components/icons'
import { PageBackButton } from '../components/PageBackButton'
import { Notice } from '../components/Notice'
import { CapabilityGrantPrompt } from '../components/CapabilityGrantPrompt'
import {
  declaredRequestsForAutoCapabilityGrant,
  shouldAutoShowCapabilityGrant,
} from '../lib/capability/grantAutoPrompt.ts'
import { bindGrantWaitOpener, unbindGrantWaitOpener, resolveGrantWait } from '../lib/capability/grantWait.ts'
import { PortPicker } from '../components/PortPicker'
import { RunnerFrame } from '../components/RunnerFrame'
import {
  commitHostOrientationSafe,
  effectiveRunOrientation,
  resolveRunOrientationCleanup,
  resolveRunOrientationCommand,
} from '../lib/preferredOrientation'
import { normalizePreferredOrientation } from '../lib/exportImport'
import { requestOpenAppReport } from '../lib/diagnostics/appReport.ts'
import { reportShellDebug } from '../lib/diagnostics/shellDebug'
import { markHostPagePerf } from '../lib/diagnostics/hostPagePerf'
import {
  applyAppStatusBarTheme,
  clearAppStatusBarTheme,
  statusBarThemeFromApp,
} from '../lib/statusBarTheme'
import { getApp, reloadAppFiles } from '../lib/db'
import { migrateHostCapabilityRequestsOnce } from '../lib/migrateHostCapabilityRequests'
import {
  ensureNativeGatewayPaired,
  fetchGatewayConfig,
  isGatewayPaired,
} from '../lib/gateway/client'
import {
  areRequestedCapabilitiesGranted,
  isLightAppOnlyCapabilityRequests,
} from '../lib/gateway/grantsCovered'
import { grantableNow } from '../lib/capability/hostGrants.ts'
import { grantAppRequestedCapabilities } from '../lib/gateway/grantAppRequested'
import { playerGrantableRequests } from '../lib/player/capabilityFit.ts'
import { syncRequestedHostConnections } from '../lib/gateway/syncRequestedHost'
import {
  settingsPageForCapabilityRequests,
  type SettingsPage,
} from '../lib/settingsNav'
import { completePortPicker } from '../lib/scene/router'
import type { PortCandidate } from '../lib/scene/types'
import type { AppPresentation } from '../lib/appSurface'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import {
  freshRuntimeErrorPayloads,
  recordPreviewRuntimeErrors,
} from '../lib/diagnostics/issueJournal'
import {
  clearLightAppInstancePlugin,
  syncLightAppInstancePlugin,
} from '../lib/capability/lightAppInstance.ts'
import { useT } from '../lib/i18n/react'
import { isMacShell, isNativeShell } from '../lib/a2hs'
import { isDesktopGridEnabled } from '../desktop/desktopSlots.ts'
import { changedRunDocument, subscribeCompletedRun } from '../lib/studio/completedRunFiles.ts'
import { isPlayerBuild } from '../lib/player/mode.ts'
import { peekPlayerBundledApp } from '../lib/player/boot.ts'
import { PLAYER_BUNDLED_APP_ID } from '../lib/player/ids.ts'
import type { PocketApp } from '../types'

function initialRunApp(appId: string): Awaited<ReturnType<typeof getApp>> {
  if (isPlayerBuild() && appId === PLAYER_BUNDLED_APP_ID) {
    return peekPlayerBundledApp()
  }
  return null
}

interface Props {
  appId: string
  onBack: () => void
  onGoSettings: (page?: SettingsPage) => void
  /** workbench: keep bottom nav; standalone: immersive, no host chrome */
  presentation?: AppPresentation
  /** Bump to reload iframe (from workbench panel). */
  reloadToken?: number
  /** Re-enter landscape standalone layer (landscape apps on workbench gate). */
  onEnterLandscape?: () => void
  /** After listPreview set/clear so the home list can refresh. */
  onAppPatched?: (appId: string) => void
  /** False for inert pager neighbors — skip gateway sync and iframe boot. */
  paneActive?: boolean
  /**
   * Desktop phone focus: when false (warm), keep iframe painting but do not
   * own orientation / status bar / instance plugin / grant opener.
   */
  surfaceActive?: boolean
  /** Player APK: no return-to-host chrome; system back exits. */
  hideHostExit?: boolean
}

export function RunView({
  appId,
  onBack,
  onGoSettings,
  presentation = 'workbench',
  reloadToken: externalReload = 0,
  onEnterLandscape,
  onAppPatched,
  paneActive = true,
  surfaceActive = true,
  hideHostExit = false,
}: Props) {
  const t = useT()
  const cachedApp = initialRunApp(appId)
  const [app, setApp] = useState<Awaited<ReturnType<typeof getApp>>>(
    () => cachedApp,
  )
  const [error, setError] = useState('')
  const [reloadToken, setReloadToken] = useState(0)
  const [reloadFlash, setReloadFlash] = useState(false)
  const [autoGrantPrompt, setGrantPrompt] = useState(false)
  const [grantTarget, setGrantTarget] = useState<PocketApp | null>(null)
  // Pairing refreshes the automatic check. Its result cannot dismiss an explicit request.
  const grantPrompt = autoGrantPrompt || grantTarget !== null
  const [hostReady, setHostReady] = useState(
    () =>
      Boolean(
        cachedApp &&
          !(cachedApp.requestedCapabilities?.length),
      ),
  )
  const [gatewayEpoch, setGatewayEpoch] = useState(0)
  const [portPicker, setPortPicker] = useState<{
    deliveryId: string
    candidates: PortCandidate[]
  } | null>(null)
  /** Dedup RunnerFrame re-flushes so repeated console rows do not inflate counts. */
  const seenRuntimeErrorsRef = useRef(new Set<string>())
  const shownAppIdRef = useRef<string | null>(cachedApp?.id ?? null)
  const loaded = useRef(app)
  const revision = useRef(0)
  useEffect(() => subscribeCompletedRun((next) => {
    if (next.id !== appId || isPlayerBuild()) return
    revision.current++
    const previous = loaded.current
    if (!previous || !changedRunDocument(previous, next)) return
    const updated = { ...previous, entry: next.entry, files: next.files }
    loaded.current = updated
    setApp(updated)
    setReloadToken(n => n + 1)
  }), [appId])

  useEffect(() => {
    const bump = () => setGatewayEpoch((n) => n + 1)
    window.addEventListener('sepzok-gateway-changed', bump)
    return () => window.removeEventListener('sepzok-gateway-changed', bump)
  }, [])

  useEffect(() => {
    if (!surfaceActive) return
    const openGrant = (target: PocketApp, settled: Promise<unknown>) => {
      setGrantTarget(target)
      void settled.then(() => setGrantTarget(current => current === target ? null : current))
    }
    bindGrantWaitOpener(openGrant)
    return () => unbindGrantWaitOpener(openGrant)
    // Re-claim after a parked Studio unbinds (sessionActive → false clears the
    // global opener). Depend on app/presentation so opening a run re-binds.
  }, [appId, presentation, surfaceActive])

  const grantApp = grantTarget ?? app

  const landscapeGatePreview =
    Boolean(app) &&
    presentation === 'workbench' &&
    normalizePreferredOrientation(app?.preferredOrientation) === 'landscape'

  useEffect(() => {
    if (!grantPrompt) return
    // Do not cancel while app is still loading — openFromPort / openRun set
    // activeId before activeApp arrives; cancelling here left invoke on 「正在送出」.
    if (!grantApp) return
    if (!landscapeGatePreview) return
    // Landscape workbench gate cannot show the sheet.
    resolveGrantWait('cancelled')
    setGrantPrompt(false)
    setGrantTarget(null)
  }, [grantPrompt, grantApp, landscapeGatePreview])

  useEffect(() => {
    if (!grantPrompt || grantApp) return
    // Opener fired before app row loaded — do not hang capability.invoke.
    const timer = window.setTimeout(() => {
      resolveGrantWait('cancelled')
      setGrantPrompt(false)
      setGrantTarget(null)
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [grantPrompt, grantApp])

  const reloadFromDisk = useCallback(async () => {
    if (!appId || isPlayerBuild()) return
    try {
      const before = revision.current
      const files = await reloadAppFiles(appId)
      if (revision.current !== before || loaded.current?.id !== appId) return
      loaded.current = { ...loaded.current, files }
      setApp(loaded.current)
      setReloadToken((n) => n + 1)
      setReloadFlash(true)
      window.setTimeout(() => setReloadFlash(false), 500)
      onAppPatched?.(appId)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t('errors.soft.notFound'),
      )
    }
  }, [appId, onAppPatched, t])

  const reloadFromDiskRef = useRef(reloadFromDisk)
  reloadFromDiskRef.current = reloadFromDisk

  useEffect(() => {
    if (externalReload <= 0) {
      setReloadToken((n) => n + 1)
      return
    }
    void reloadFromDiskRef.current()
  }, [externalReload])

  useEffect(() => {
    if (!paneActive || !surfaceActive || !appId || isPlayerBuild()) return
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      if (e.key !== 'r' && e.key !== 'R') return
      if (e.shiftKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      e.stopPropagation()
      void reloadFromDisk()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [paneActive, surfaceActive, appId, reloadFromDisk])

  useEffect(() => {
    if (!paneActive) return
    if (shownAppIdRef.current !== appId) {
      setHostReady(false)
      setApp(initialRunApp(appId))
      setError('')
    }
    markHostPagePerf('run_load_start', { appId })
    let cancelled = false
    void (async () => {
      try {
        const before = revision.current
        let found =
          (isPlayerBuild() && appId === PLAYER_BUNDLED_APP_ID
            ? peekPlayerBundledApp()
            : null) ?? (await getApp(appId))
        if (cancelled) return
        if (before !== revision.current) {
          found = await getApp(appId)
          if (cancelled) return
        }
        if (!found) {
          setError(t('errors.soft.notFound'))
          setApp(null)
          return
        }
        if (loaded.current && changedRunDocument(loaded.current, found)) {
          setReloadToken(n => n + 1)
        }
        loaded.current = found
        setApp(found)
        shownAppIdRef.current = found.id
        setError('')
        // Unlock the run shell as soon as the app row exists. Grant / gateway
        // sync must not keep aria-busy forever when the gateway hangs.
        setHostReady(true)

        if (PERSONAL_WEB) return
        void migrateHostCapabilityRequestsOnce().catch(() => {})
        try {
          await ensureNativeGatewayPaired()
        } catch {
          /* pairing is best-effort before grant prompt */
        }
        if (cancelled) return
        // Open-auto sheet: declared only. Inferred caps still inject / waitForAppGrant.
        const requests = declaredRequestsForAutoCapabilityGrant(found)
        const grantable = isPlayerBuild()
          ? playerGrantableRequests(requests)
          : requests
        const grantNow = grantableNow(
          grantable,
          isGatewayPaired(),
        )
        if (!grantNow.length) {
          setGrantPrompt(false)
          return
        }
        const autoOk = shouldAutoShowCapabilityGrant(found.id)
        if (isLightAppOnlyCapabilityRequests(grantNow)) {
          setGrantPrompt(
            autoOk &&
              !areRequestedCapabilitiesGranted(found.id, grantNow, {
                connections: [],
                grants: [],
              }),
          )
          return
        }
        try {
          if (!isGatewayPaired()) {
            if (isPlayerBuild()) {
              await grantAppRequestedCapabilities(found)
              if (cancelled) return
              setGrantPrompt(false)
              return
            }
            setGrantPrompt(
              autoOk &&
                !areRequestedCapabilitiesGranted(found.id, grantNow, {
                  connections: [],
                  grants: [],
                }),
            )
            return
          }
          if (isPlayerBuild()) {
            await grantAppRequestedCapabilities(found)
            if (cancelled) return
            setGrantPrompt(false)
            return
          }
          await syncRequestedHostConnections(requests)
          if (cancelled) return
          const cfg = await fetchGatewayConfig()
          if (cancelled) return
          setGrantPrompt(
            autoOk &&
              !areRequestedCapabilitiesGranted(
                found.id,
                requests,
                cfg,
              ),
          )
        } catch {
          if (!cancelled) {
            setGrantPrompt(
              autoOk && (!isPlayerBuild() || grantable.length > 0),
            )
          }
        }
      } catch (err) {
        if (cancelled) return
        setError(
          err instanceof Error ? err.message : t('errors.soft.notFound'),
        )
        setHostReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [appId, t, gatewayEpoch, paneActive])

  useEffect(() => {
    if (!paneActive) return
    if (!hostReady) {
      markHostPagePerf('run_host_wait', { appId })
      return
    }
    markHostPagePerf('run_host_ready', { appId, hasApp: Boolean(app) })
  }, [paneActive, hostReady, appId, app])

  useEffect(() => {
    if (!paneActive || !surfaceActive || !app) return
    syncLightAppInstancePlugin(app)
    return () => {
      clearLightAppInstancePlugin()
    }
  }, [app, paneActive, surfaceActive])

  useEffect(() => {
    if (!app || !surfaceActive) return
    const mode = effectiveRunOrientation(
      app.preferredOrientation,
      presentation,
    )
    const command = resolveRunOrientationCommand(
      app.preferredOrientation,
      presentation,
    )
    const path = commitHostOrientationSafe(command, (err) => {
      console.error('[pocket] preferredOrientation', err)
      reportShellDebug({
        phase: 'orientation_fail',
        appId: app.id,
        message: err instanceof Error ? err.message : String(err),
        data: { effective: mode, presentation, command, fallback: 'css' },
      })
    })
    reportShellDebug({
      phase: 'orientation_apply',
      appId: app.id,
      data: {
        preferred: app.preferredOrientation ?? 'any',
        effective: mode,
        presentation,
        command,
        path,
      },
    })
    return () => {
      const cleanup = resolveRunOrientationCleanup(mode)
      commitHostOrientationSafe(cleanup, (err) => {
        console.error('[pocket] preferredOrientation', err)
        reportShellDebug({
          phase: 'orientation_fail',
          appId: app.id,
          message: err instanceof Error ? err.message : String(err),
          data: { cleanup, fallback: 'css' },
        })
      })
    }
  }, [app?.id, app?.preferredOrientation, presentation, surfaceActive])

  useEffect(() => {
    if (!app || !surfaceActive) return
    const theme = statusBarThemeFromApp({
      themeColor: app.themeColor,
      colorScheme: app.colorScheme,
      indexHtml: app.files?.['index.html'],
    })
    try {
      applyAppStatusBarTheme(theme)
    } catch (err) {
      console.error('[pocket] statusBarTheme', err)
      applyAppStatusBarTheme(theme, { preferWeb: true })
    }
    return () => {
      clearAppStatusBarTheme()
    }
  }, [
    app?.id,
    app?.themeColor,
    app?.colorScheme,
    app?.files?.['index.html'],
    surfaceActive,
  ])

  if (error) {
    return (
      <div className="page">
        <Notice tone="error">{error}</Notice>
        <div className="settings-actions">
          <Button variant="primary" onClick={onBack}>
            {t('studio.run.backHome')}
          </Button>
        </div>
      </div>
    )
  }

  if (!app || !hostReady) {
    return (
      <div
        className={`runner-shell runner-shell-bare${
          presentation === 'workbench' ? ' shell-mode' : ' is-standalone'
        }${isPlayerBuild() ? ' run-player-launch' : ''}`}
        aria-busy="true"
      >
        <div className="run-open-boot" />
      </div>
    )
  }

  const landscapeGate =
    presentation === 'workbench' &&
    normalizePreferredOrientation(app.preferredOrientation) === 'landscape'
  const webLandscapeFrame =
    !isNativeShell() &&
    presentation === 'standalone' &&
    normalizePreferredOrientation(app.preferredOrientation) === 'landscape' &&
    !landscapeGate
  const reportSurface = hideHostExit || isPlayerBuild() ? 'player' : 'run'
  const openReport = () => requestOpenAppReport({ app, surface: reportSurface })
  const desktopPhoneChrome = isDesktopGridEnabled()
  const showHostExit =
    presentation === 'standalone' &&
    !landscapeGate &&
    !hideHostExit &&
    !desktopPhoneChrome
  const showHostMore =
    (presentation === 'standalone' || hideHostExit || isPlayerBuild()) &&
    !landscapeGate &&
    !desktopPhoneChrome
  // Overlay refresh only when there is no desktop title-bar chrome.
  const showRunReload =
    !landscapeGate &&
    !isPlayerBuild() &&
    !desktopPhoneChrome &&
    (presentation === 'standalone' || isMacShell())

  return (
    <div
      className={`runner-shell runner-shell-bare${
        presentation === 'workbench' ? ' shell-mode' : ' is-standalone'
      }`}
      style={{ position: 'relative' }}
    >
      {grantPrompt && grantApp && surfaceActive && !landscapeGate ? (
        <CapabilityGrantPrompt
          app={grantApp}
          requiredOnly={!grantTarget}
          onDismiss={() => {
            setGrantPrompt(false)
            setGrantTarget(null)
          }}
          onGoSettings={() => {
            setGrantPrompt(false)
            setGrantTarget(null)
            onGoSettings(
              settingsPageForCapabilityRequests(grantApp.requestedCapabilities),
            )
          }}
        />
      ) : null}
      {!paneActive ? null : landscapeGate ? (
        <div className="landscape-workbench-gate" role="region">
          <h2 className="landscape-workbench-gate-title">{app.name}</h2>
          <p className="landscape-workbench-gate-lede">
            {t('chrome.run.landscapeGate.lede')}
          </p>
          <div className="landscape-workbench-gate-actions">
            <Button
              variant="primary"
              onClick={() => onEnterLandscape?.()}
              disabled={!onEnterLandscape}
            >
              {t('chrome.nav.appAction.openLandscape')}
            </Button>
            <Button variant="ghost" onClick={openReport}>
              {t('studio.report.action')}
            </Button>
          </div>
        </div>
      ) : (
        <div
          className={
            webLandscapeFrame
              ? 'runner-web-frame runner-web-landscape'
              : 'runner-web-frame'
          }
        >
        <RunnerFrame
          files={app.files}
          entry={app.entry || 'index.html'}
          reloadToken={reloadToken}
          appId={app.id}
          lightAppBridgeSource={app}
          title={app.name}
          className="runner-frame"
          bridgeActive={surfaceActive}
          onErrors={(errors) => {
            const fresh = freshRuntimeErrorPayloads(
              seenRuntimeErrorsRef.current,
              errors,
              `${app.id}:${reloadToken}`,
            )
            if (!fresh.length) return
            recordPreviewRuntimeErrors(fresh, {
              kind: 'app_runtime',
              appId: app.id,
              appName: app.name,
            })
          }}
          onPortPicker={(info) => setPortPicker(info)}
          onAppPatched={onAppPatched}
        />
        </div>
      )}
      {showHostExit ? (
        <div className="runner-host-exit">
          <PageBackButton
            className="runner-host-exit-btn"
            onClick={onBack}
            ariaLabel={t('chrome.run.returnHost')}
          />
        </div>
      ) : null}
      {showRunReload || showHostMore ? (
        <div className="runner-host-more">
          {showRunReload ? (
            <Button
              variant="ghost"
              size="sm"
              className="runner-host-reload-btn"
              onClick={() => void reloadFromDisk()}
              aria-label={
                isMacShell()
                  ? `${t('chrome.nav.appAction.refresh')} (⌘R)`
                  : t('chrome.nav.appAction.refresh')
              }
              data-testid="run-reload"
            >
              {t('chrome.nav.appAction.refresh')}
            </Button>
          ) : null}
          {showHostMore ? (
            <ActionMenu
              label={<MoreDotsIcon size={18} />}
              ariaLabel={t('chrome.run.more')}
              align="end"
              size="sm"
              triggerClassName="runner-host-more-btn"
              items={[
                ...(showRunReload
                  ? [
                      {
                        id: 'reload',
                        label: t('chrome.nav.appAction.refresh'),
                        onClick: () => {
                          void reloadFromDisk()
                        },
                      },
                    ]
                  : []),
                {
                  id: 'report',
                  label: t('studio.report.action'),
                  onClick: openReport,
                },
              ]}
            />
          ) : null}
        </div>
      ) : null}
      {reloadFlash && !landscapeGate ? (
        <div className="runner-reload-flash" aria-hidden="true">
          <span className="runner-reload-flash-spinner" />
        </div>
      ) : null}
      {portPicker && !landscapeGate ? (
        <PortPicker
          candidates={portPicker.candidates}
          onCancel={() => setPortPicker(null)}
          onSelect={(c) => {
            const deliveryId = portPicker.deliveryId
            setPortPicker(null)
            void completePortPicker(deliveryId, c.appId, c.portId).catch(
              (err) => {
                console.error('[pocket] port picker', err)
                setError(
                  recordAndSoftMessage(err, {
                    kind: 'share',
                    appId: app.id,
                    appName: app.name,
                    tags: ['port-picker'],
                  }),
                )
              },
            )
          }}
        />
      ) : null}
    </div>
  )
}
