import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { pulseHostUi } from '../lib/hostUiLane.ts'
import { useAfterHostPaint } from '../hooks/useAfterHostPaint.ts'
import { useHostWorkLayout } from '../hooks/useHostWorkLayout.ts'
import { markHostPagePerf } from '../lib/diagnostics/hostPagePerf.ts'
import {
  LibraryAppsSearchPanel,
  LibraryAppsSearchToggle,
  useLibraryAppsSearch,
} from '../components/LibraryAppsSearch'
import { HomeRemixGallery } from '../components/HomeRemixGallery'
import '../styles/discover.css'
import { OfficialAppsPanel } from '../components/OfficialAppsPanel'
import {
  NearbyTransferPanel,
  currentTransferBridge,
  nearbyTransferShipped,
  useTransferBridge,
} from '../lib/transferBridge.ts'
import { BootErrorBoundary } from '../components/BootErrorBoundary'
import { HostToast } from '../components/HostToast'
import { PageBackButton } from '../components/PageBackButton'
import {
  discoverOfficialIdFromHistory,
  discoverPaneFromHistory,
  isDiscoverPane,
  type DiscoverPane,
} from '../lib/discoverNav.ts'
import { useT } from '../lib/i18n/react'
import { installOrUpdateFromPackage } from '../lib/appsDedupe'
import { parsePackage, packageToApp } from '../lib/exportImport'
import { putApp } from '../lib/db.ts'
import { activeChannelId } from '../lib/capability/query.ts'
import notesExample from '../../examples/notes.sepzok.json?raw'
import { parseInstallableLightAppPackage } from '../lib/openApp/parse.ts'
import {
  bindPopstate,
  isPocketHistoryTop,
  leaveHostLauncherToHome,
  pushPocketView,
  readPocketHistoryState,
  replacePocketView,
} from '../lib/navHistory'
import { persistLastSession, readLastSession } from '../lib/lastSession'
import { isP2aImportFile } from '../lib/actor2d/identity.ts'
import { installActor2dAsset } from '../lib/actor2d/install.ts'
import { parseActor2dBundle } from '../lib/actor2d/package.ts'
import { isPvoxImportFile } from '../lib/voxel/identity.ts'
import { installVoxelWorld } from '../lib/voxel/install.ts'
import { isP2dImportFile } from '../lib/draw/identity.ts'
import { installDrawDoc } from '../lib/draw/install.ts'
import { parseDrawDoc } from 'sepzok-draw/core'
import {
  assertExternalFileImportAllowed,
  externalFileImportOn,
} from '../lib/fileImport/external.ts'
import { formatUserImportResultMessage } from '../lib/packageImportPolicy'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import type { SettingsPage } from '../lib/settingsNav.ts'
import { isOfficialBuiltinShelfEnabled } from '../lib/officialTemplates/channelTemplates.ts'
import type { PocketApp } from '../types'

function installedDiscoverPane(next: DiscoverPane): DiscoverPane {
  if (next === 'builtin' && !isOfficialBuiltinShelfEnabled()) return 'menu'
  if (next === 'nearby' && !nearbyTransferShipped()) return 'menu'
  return next
}

interface Props {
  apps: PocketApp[]
  onOpenApp: (id: string) => void
  onOpenTrial?: (id: string) => void
  onGoSettings: (page?: SettingsPage) => void
  onCreateFromPrompt?: (
    prompt: string,
    opts?: { name?: string; replayId?: string },
  ) => void
  onRefresh: () => Promise<void>
  paneActive?: boolean
}

export const DiscoverView = memo(function DiscoverView({
  apps,
  onOpenApp,
  onOpenTrial,
  onGoSettings,
  onCreateFromPrompt,
  onRefresh,
  paneActive = true,
}: Props) {
  const t = useT()
  const nearbyBridge = useTransferBridge()
  const [pane, setPane] = useState<DiscoverPane>(() => {
    const hist = readPocketHistoryState()
    if (hist?.view === 'discover') return installedDiscoverPane(discoverPaneFromHistory(hist))
    const session = readLastSession()
    if (session?.view === 'discover' && session.discoverPane) {
      return installedDiscoverPane(session.discoverPane)
    }
    return 'menu'
  })
  const [officialId, setOfficialId] = useState<string | null>(() => {
    const hist = readPocketHistoryState()
    if (hist?.view === 'discover') return discoverOfficialIdFromHistory(hist)
    return null
  })
  const paneRef = useRef(pane)
  paneRef.current = pane
  const officialIdRef = useRef(officialId)
  officialIdRef.current = officialId
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const {
    searchOpen,
    searchQuery,
    setSearchQuery,
    searchInputRef,
    closeSearch,
    toggleSearch,
  } = useLibraryAppsSearch('discover_search')
  const bodyReady = useAfterHostPaint(pane)
  useHostWorkLayout('discover_view', {
    pane,
    bodyReady,
    apps: apps.length,
    detail: Boolean(officialId),
  }, paneActive)

  useEffect(() => {
    if (!paneActive) return
    markHostPagePerf(bodyReady ? 'discover_ready' : 'discover_body_wait', {
      pane,
      apps: apps.length,
    })
  }, [paneActive, pane, apps.length, bodyReady])

  const openPane = useCallback((next: DiscoverPane) => {
    pulseHostUi('discover_pane')
    if (next === 'menu' || next === paneRef.current) return
    if (next === 'nearby' && !currentTransferBridge()) return
    setOfficialId(null)
    pushPocketView('discover', { discoverPane: next })
    persistLastSession({ view: 'discover', discoverPane: next })
    setPane(next)
  }, [])

  const openOfficialDetail = useCallback((id: string) => {
    const next = id.trim()
    if (!next) return
    pulseHostUi('discover_official_detail')
    closeSearch()
    setOfficialId(next)
    pushPocketView('discover', {
      discoverPane: paneRef.current,
      discoverOfficialId: next,
    })
  }, [closeSearch])

  const closeOfficialDetail = useCallback(() => {
    pulseHostUi('discover_official_detail_close')
    const from = officialIdRef.current
    const hist = readPocketHistoryState()
    setOfficialId(null)
    if (
      isPocketHistoryTop('discover') &&
      from &&
      hist?.discoverOfficialId === from
    ) {
      history.back()
      return
    }
    replacePocketView('discover', { discoverPane: paneRef.current })
  }, [])

  const goBack = useCallback(() => {
    pulseHostUi('discover_back')
    if (officialIdRef.current) {
      closeOfficialDetail()
      return true
    }
    const from = paneRef.current
    if (from === 'menu') {
      leaveHostLauncherToHome(() => {
        const w = window as Window & { __sepzokGoHome?: () => void }
        w.__sepzokGoHome?.()
      })
      return true
    }
    closeSearch()
    const hist = readPocketHistoryState()
    setOfficialId(null)
    setPane('menu')
    persistLastSession({ view: 'discover', discoverPane: 'menu' })
    if (isPocketHistoryTop('discover') && hist?.discoverPane === from) {
      history.back()
    } else {
      replacePocketView('discover', { discoverPane: 'menu' })
    }
    return true
  }, [closeOfficialDetail, closeSearch])

  useEffect(() => {
    const cur = readPocketHistoryState()
    if (cur?.view === 'discover' && !cur.discoverPane) {
      replacePocketView('discover', { discoverPane: 'menu' })
    }
  }, [])

  useEffect(() => {
    if (!paneActive) return
    const hist = readPocketHistoryState()
    if (hist?.view === 'discover') {
      setPane(installedDiscoverPane(discoverPaneFromHistory(hist)))
      setOfficialId(discoverOfficialIdFromHistory(hist))
      return
    }
    const session = readLastSession()
    if (session?.view === 'discover' && session.discoverPane) {
      setPane(installedDiscoverPane(session.discoverPane))
      setOfficialId(null)
      return
    }
    setPane('menu')
    setOfficialId(null)
  }, [paneActive])

  useEffect(() => {
    if (!paneActive) return
    return bindPopstate((state) => {
      if (state?.view !== 'discover') return
      setPane(
        installedDiscoverPane(
          isDiscoverPane(state.discoverPane) ? state.discoverPane : 'menu',
        ),
      )
      setOfficialId(discoverOfficialIdFromHistory(state))
    })
  }, [paneActive])

  useEffect(() => {
    if (!paneActive) return
    const w = window as Window & { __sepzokDiscoverBack?: () => boolean }
    w.__sepzokDiscoverBack = goBack
    return () => {
      delete w.__sepzokDiscoverBack
    }
  }, [goBack, paneActive])

  const onFile = async (file: File | null) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      assertExternalFileImportAllowed()
      if (isPvoxImportFile(file.name, file.type)) {
        const result = await installVoxelWorld(new Uint8Array(await file.arrayBuffer()))
        await onRefresh()
        setMessage(
          t(
            result.updated
              ? 'library.toast.voxelImportedUpdate'
              : 'library.toast.voxelImported',
            { name: result.app.name },
          ),
        )
        return
      }
      if (isP2dImportFile(file.name, file.type)) {
        const doc = parseDrawDoc(JSON.parse(await file.text()) as unknown)
        const result = await installDrawDoc(doc)
        await onRefresh()
        setMessage(
          t(
            result.updated
              ? 'library.toast.drawImportedUpdate'
              : 'library.toast.drawImported',
            { name: result.app.name },
          ),
        )
        return
      }
      if (isP2aImportFile(file.name, file.type)) {
        const bundle = parseActor2dBundle(await file.text())
        const result = await installActor2dAsset(bundle)
        await onRefresh()
        setMessage(
          t(
            result.updated
              ? 'library.toast.actor2dImportedUpdate'
              : 'library.toast.actor2dImported',
            { name: result.app.name },
          ),
        )
        return
      }
      const text = await file.text()
      const pkg = parseInstallableLightAppPackage(text, parsePackage)
      const { app, skipped } = await installOrUpdateFromPackage(pkg)
      await onRefresh()
      setMessage(formatUserImportResultMessage(app.name, skipped))
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['discover'] }))
    } finally {
      setBusy(false)
    }
  }

  const createNotesExample = async () => {
    setBusy(true)
    setError('')
    try {
      // Install a fresh copy. Never merge a bundled example into an existing app.
      const app = packageToApp(parsePackage(notesExample), true)
      await putApp(app)
      await onRefresh()
      onOpenApp(app.id)
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['discover'] }))
    } finally {
      setBusy(false)
    }
  }

  const pasteImport = async () => {
    setBusy(true)
    setError('')
    try {
      assertExternalFileImportAllowed()
      const text = await navigator.clipboard.readText()
      try {
        const bundle = parseActor2dBundle(text)
        const result = await installActor2dAsset(bundle)
        await onRefresh()
        setMessage(
          t(
            result.updated
              ? 'library.toast.actor2dImportedUpdate'
              : 'library.toast.actor2dImported',
            { name: result.app.name },
          ),
        )
        return
      } catch {
        /* not a sepzap-2d-actor bundle */
      }
      const pkg = parseInstallableLightAppPackage(text, parsePackage)
      const { app, skipped } = await installOrUpdateFromPackage(pkg)
      await onRefresh()
      setMessage(formatUserImportResultMessage(app.name, skipped))
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['discover'] }))
    } finally {
      setBusy(false)
    }
  }

  const showShelfSearch = pane === 'builtin'

  if (pane !== 'menu') {
    return (
      <div
        className="page host-page discover-page"
        inert={!paneActive ? true : undefined}
      >
        <div className="discover-pin">
          <header className="host-page-head host-page-head-back">
            <PageBackButton onClick={() => void goBack()} />
            <h1 className="host-page-title">
              {pane === 'builtin'
                ? t('library.shelf.builtinApps')
                : t('library.menu.nearby')}
            </h1>
            {showShelfSearch ? (
              <div className="host-page-head-actions">
                <LibraryAppsSearchToggle
                  open={searchOpen}
                  onToggle={toggleSearch}
                  controlsId="discover-apps-search"
                />
              </div>
            ) : null}
          </header>
          {showShelfSearch ? (
            <LibraryAppsSearchPanel
              open={searchOpen}
              active={paneActive}
              query={searchQuery}
              onQueryChange={setSearchQuery}
              onClose={closeSearch}
              inputRef={searchInputRef}
              panelId="discover-apps-search"
            />
          ) : null}
        </div>
        <HostToast
          message={message}
          onDismiss={() => setMessage('')}
        />
        <HostToast
          message={error}
          tone="error"
          onDismiss={() => setError('')}
        />
        {bodyReady && pane === 'nearby' ? (
          <BootErrorBoundary>
            <NearbyTransferPanel
              apps={apps}
              onInstalled={onRefresh}
              onMessage={setMessage}
              onError={setError}
            />
          </BootErrorBoundary>
        ) : bodyReady ? (
          <OfficialAppsPanel
            sourceFilter="builtin"
            category="apps"
            query={searchQuery}
            onInstalled={onRefresh}
            onMessage={setMessage}
            onError={setError}
            onOpenApp={onOpenTrial || onOpenApp}
            onGoSettings={onGoSettings}
            paneActive={paneActive}
            officialId={officialId}
            onOpenDetail={openOfficialDetail}
            onCloseDetail={closeOfficialDetail}
          />
        ) : null}
      </div>
    )
  }

  return (
    <div
      className="page host-page discover-page"
      inert={!paneActive ? true : undefined}
    >
      <div className="discover-pin">
        <header className="host-page-head host-page-head-back">
          <PageBackButton
            onClick={() => {
              pulseHostUi('discover_home')
              const go = (window as Window & { __sepzokGoHome?: () => void })
                .__sepzokGoHome
              if (typeof go === 'function') go()
              else history.back()
            }}
          />
          <h1 className="host-page-title">{t('chrome.tab.discover')}</h1>
        </header>
        <nav className="discover-pin-actions">
          {activeChannelId() === 'web-oss-x' && (
            <button type="button" className="discover-pin-btn" disabled={busy}
              data-testid="discover-records-example" onClick={() => void createNotesExample()}>
              {t('library.menu.newNotesExample')}
            </button>
          )}
          {isOfficialBuiltinShelfEnabled() ? (
            <button
              type="button"
              className="discover-pin-btn"
              onClick={() => openPane('builtin')}
            >
              {t('library.shelf.builtinApps')}
            </button>
          ) : null}
          {nearbyTransferShipped() ? (
            <button
              type="button"
              className="discover-pin-btn"
              disabled={!nearbyBridge}
              onClick={() => openPane('nearby')}
            >
              {t('library.menu.nearby')}
            </button>
          ) : null}
          {externalFileImportOn() ? (
            <button
              type="button"
              className="discover-pin-btn"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {t('library.menu.importFile')}
            </button>
          ) : null}
          {externalFileImportOn() ? (
            <button
              type="button"
              className="discover-pin-btn"
              data-testid="discover-import-clipboard"
              disabled={busy}
              onClick={() => void pasteImport()}
            >
              {t('library.menu.importClipboard')}
            </button>
          ) : null}
        </nav>
      </div>
      <HostToast message={message} onDismiss={() => setMessage('')} />
      <HostToast message={error} tone="error" onDismiss={() => setError('')} />
      {onCreateFromPrompt ? (
        <HomeRemixGallery embed onSame={onCreateFromPrompt} onGoSettings={onGoSettings} />
      ) : null}
      {externalFileImportOn() ? (
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json,.sepzok.json,.sepzok.json,.sepzok.json,.p2a.json,.p2a,application/vnd.sepzap-2d-actor+json,.p2d.json,.p2d,application/vnd.sepzok-draw+json,.pvox,application/vnd.sepzok-voxel"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            void onFile(file || null)
          }}
        />
      ) : null}
    </div>
  )
})
