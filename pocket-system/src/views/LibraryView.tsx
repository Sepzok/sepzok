import { bytesToArrayBuffer } from '../lib/bytes.ts'
import { PERSONAL_WEB, personalActionAllowed } from '../lib/personalWeb.ts'
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { pulseHostUi } from '../lib/hostUiLane.ts'
import { useAfterHostPaint } from '../hooks/useAfterHostPaint.ts'
import { useHostWorkLayout } from '../hooks/useHostWorkLayout.ts'
import { markHostPagePerf } from '../lib/diagnostics/hostPagePerf.ts'
import { chatsListApps } from '../lib/launcher/manageConversations.ts'
import { enterHomeManage } from '../lib/library/homeManage.ts'
import { leaveHostLauncherToHome } from '../lib/navHistory'
import { pushOverlayBack } from '../lib/overlayBack.ts'
import { LibraryPermissionsPage } from '../components/LibraryPermissionsPage'
import { ActionSheet } from '../components/ActionSheet'
import {
  MineShareScopeModal,
  shareToMineMenuLabel,
} from '../lib/hostNodeSurfaces.ts'
import {
  listFavoriteAppIds,
  subscribeFavoriteAppIds,
  toggleFavoriteAppId,
} from '../lib/library/favoriteApps.ts'
import type { ActionMenuItem } from '../components/ActionMenu'
import { HostToast } from '../components/HostToast'
import { useLibraryAppsSearch } from '../components/LibraryAppsSearch'
import { HomeCustomizeLayer } from '../home-customize/HomeCustomizeLayer.tsx'
import { homeCustomizeEntry } from '../home-customize/useHomeCustomize.ts'
import { StudioOfficialRepairModal } from '../components/StudioOfficialRepairModal'
import { requestOpenAppReport } from '../lib/diagnostics/appReport.ts'
import { AppIconPickerModal } from './library/AppIconPickerModal'
import { IconRepositionOverlay } from './library/IconRepositionOverlay'
import { LibraryAppsShelf } from './library/LibraryAppsShelf'
import { LibraryStoreDialogs } from './library/LibraryStoreDialogs'
import { LibraryStoreHeader } from './library/LibraryStoreHeader'
import { libraryViewPropsFrozen, type LibraryViewProps } from './library/libraryViewFreeze.ts'
import { LibraryViewAppsSearchOverlay } from './library/LibraryViewAppsSearchOverlay'
import {
  buildAdvancedInspectActionIds,
  inspectTabForAction,
  loadAdvancedInspect,
  subscribeAdvancedInspect,
  type AdvancedInspectTab,
} from '../lib/library/advancedInspect.ts'
import {
  loadCategoryChipsOpen,
  saveCategoryChipsOpen,
} from '../lib/library/categoryChips.ts'
import {
  loadOfficialCopyUpdateHintDismissed,
  mergeOfficialCopyUpdateHintDismissed,
  saveOfficialCopyUpdateHintDismissed,
  shouldShowOfficialCopyUpdateHint,
} from '../lib/library/officialCopyUpdateHint.ts'
import {
  filterAppsByLibrarySearch,
} from '../lib/library/search.ts'
import {
  lookupRestorePreviousApp,
  restoreAppToPrevious,
  shouldOfferRestoreLookup,
} from '../lib/appRestorePoint'
import {
  listAppVersionMetas,
  restoreAppVersionById,
  type AppVersionMeta,
} from '../lib/appVersionHost.ts'
import { getApp, putApp } from '../lib/db'
import { persistRepairTranscriptToApp } from '../lib/diagnostics/repairTranscript'
import { clearListPreviews } from '../lib/listPreview'
import {
  archiveApps,
  filterActiveApps,
  filterArchivedApps,
  filterLauncherApps,
  isArchived,
  revealAppOnLauncher,
  listCategoryNames,
  normalizeCategoryName,
  purgeArchivedApps,
  rememberCategory,
  restoreApps,
  setAppCategory,
  setAppIcon,
} from '../lib/libraryOrg'
import { ensureIconPaths } from '../lib/appIcons/iconCache.ts'
import {
  copyToClipboard,
  downloadBytes,
  downloadText,
  serializePackage,
} from '../lib/exportImport'
import { isVoxelWorldApp } from '../lib/voxel/identity.ts'
import { readVoxelWorldPackage } from '../lib/voxel/install.ts'
import {
  actor2dBundleFromPlayerApp,
  actor2dExportFilename,
  isActor2dPlayerApp,
} from '../lib/actor2d/install.ts'
import { serializeActor2dBundle } from '../lib/actor2d/package.ts'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { shareBinaryFile, shareOutbound, shareTextFile } from '../lib/shareOutbound'
import { PackLightAppApkModal } from '../components/PackLightAppApkModal'
import { ExportStaticPwaModal } from '../components/ExportStaticPwaModal'
import { usePackApkAvailable } from '../lib/player/packApk.ts'
import { shouldOfferPackLightAppApk } from '../lib/player/eligibility.ts'
import { shouldOfferExportStaticPwa } from '../lib/webPwa/eligibility.ts'
import { castDisplayMenuOn } from '../lib/castBridge.ts'
import { pickAndImportWebPwaBackup } from '../lib/webPwa/importBackup.ts'
import { resolveCreatePrompt } from '../lib/studio/createPrompt.ts'
import { requestPinAppShortcut } from '../lib/shortcuts'
import { useT } from '../lib/i18n/react'
import {
  APP_ACTION_PRIORITY_GROUP,
  assembleAppActionSheetItems,
  appsActionSubmenu,
  buildAppsActionItems,
  withAppPermissionsInspectItem,
  officialUpdateActionIds,
  resolveAppsListGesture,
  type AppsActionSheetId,
  type OfficialUpdateActionId,
} from '../lib/appsActionItems'
import { wireAppsSurfaceMoreItems } from '../lib/library/appsSurfaceMoreWiring.ts'
import { resolveChatsListGesture } from '../lib/library/chatListGesture.ts'
import type { AppIcon, PocketApp } from '../types'
import {
  isTrialApp,
  listStaleOfficialCopies,
  canCheckOfficialCopyUpdate,
  checkOfficialCopyUpdate,
  officialCatalogVersionEpoch,
  officialCopyNeedsUpdate,
  purgeExpiredTrials,
  staleOfficialCopyFingerprint,
  subscribeOfficialCatalogVersions,
  syncOfficialCopyFromTemplate,
} from '../lib/officialTemplates/index.ts'
import {
  defaultLibraryShelf,
  normalizeLibraryShelf,
  toLibraryShelf,
  type LibraryChannel,
  type LibraryKind,
  type LibraryShelf,
} from '../lib/libraryShelf.ts'

export type { LibraryChannel, LibraryKind, LibraryShelf }
export { normalizeLibraryShelf, toLibraryShelf, defaultLibraryShelf }

type Props = LibraryViewProps

export const LibraryView = memo(function LibraryView({
  apps,
  hasKey,
  onRefresh,
  onOpen,
  onGoSettings,
  onCreate,
  onGoBuiltin,
  onOpenSpeechSettings,
  externalMessage,
  externalError,
  onClearExternalMessage,
  onClearExternalError,
  onEditApp,
  onCreateFromPrompt,
  draft = null,
  onOpenDraft,
  detailAppId = null,
  onOpenDetail,
  onCloseDetail,
  onCastToDisplay,
  paneActive = true,
  librarySurface = 'manage',
  libraryPane = null,
  libraryPermissionAppId = null,
  onOpenLibraryPane,
  onOpenLibraryPermissionApp,
  onCloseLibraryPermissionApp,
  onCloseLibraryPane,
}: Props) {
  const t = useT()
  const packApkReady = usePackApkAvailable()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [iconPickerId, setIconPickerId] = useState<string | null>(null)
  const [createPromptApp, setCreatePromptApp] = useState<PocketApp | null>(null)
  const [purgeIds, setPurgeIds] = useState<string[] | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [chatsDeleted, setChatsDeleted] = useState(false)
  const [advancedInspect, setAdvancedInspect] = useState(() =>
    loadAdvancedInspect(),
  )
  const [inspectTab, setInspectTab] = useState<AdvancedInspectTab>('code')
  const [forceInspect, setForceInspect] = useState(false)
  const [categoryChipsOpen, setCategoryChipsOpen] = useState(() =>
    loadCategoryChipsOpen(),
  )
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const customize = homeCustomizeEntry('library')
  const [actionAppId, setActionAppId] = useState<string | null>(null)
  const [shareScopeAppId, setShareScopeAppId] = useState<string | null>(null)
  const favoriteIds = useSyncExternalStore(
    subscribeFavoriteAppIds,
    listFavoriteAppIds,
    listFavoriteAppIds,
  )
  const [actionSheetLockUntilUp, setActionSheetLockUntilUp] = useState(false)
  const [categoryTargetIds, setCategoryTargetIds] = useState<string[] | null>(
    null,
  )
  const [categoryDraft, setCategoryDraft] = useState('')
  const [followUpdateApp, setFollowUpdateApp] = useState<PocketApp | null>(null)
  const [restorePreviousApp, setRestorePreviousApp] = useState<PocketApp | null>(
    null,
  )
  const [restoreOlderApp, setRestoreOlderApp] = useState<PocketApp | null>(null)
  const [restoreOlderRows, setRestoreOlderRows] = useState<AppVersionMeta[]>([])
  const [restoreOlderId, setRestoreOlderId] = useState<string | null>(null)
  const [repairApp, setRepairApp] = useState<PocketApp | null>(null)
  const [packTarget, setPackTarget] = useState<PocketApp | null>(null)
  const [exportWebTarget, setExportWebTarget] = useState<PocketApp | null>(null)
  const [repositionApp, setRepositionApp] = useState<PocketApp | null>(null)
  const [updateHintDismissed, setUpdateHintDismissed] = useState(
    loadOfficialCopyUpdateHintDismissed,
  )
  const {
    searchOpen,
    searchQuery,
    setSearchQuery,
    searchInputRef,
    closeSearch,
    toggleSearch,
  } = useLibraryAppsSearch()
  const isChats = librarySurface === 'chats'
  /** Apps page: tap opens the app's own menu. Chat list: tap opens the chat. */
  const manageApps = !isChats
  const appLayout = isChats ? 'list' : 'grid'
  const leaveLibrary = useCallback(() => {
    pulseHostUi('library_back')
    leaveHostLauncherToHome(() => {
      const w = window as Window & { __sepzokGoHome?: () => void }
      w.__sepzokGoHome?.()
    })
  }, [])
  /** Manage apps live on home (`HomeManageSession`); do not paint the old library grid. */
  const redirectManageToHome =
    paneActive &&
    !isChats &&
    !libraryPane &&
    !libraryPermissionAppId &&
    !detailAppId
  useEffect(() => {
    if (!redirectManageToHome) return
    enterHomeManage()
    leaveLibrary()
  }, [redirectManageToHome, leaveLibrary])
  const bodyReady = useAfterHostPaint('library')
  useHostWorkLayout('library_view', {
    apps: apps.length,
    bodyReady,
    detail: Boolean(detailAppId),
  }, paneActive && !redirectManageToHome)

  const bannerMessage = message || externalMessage || ''
  const bannerError = error || externalError || ''
  const dismissToast = useCallback(() => {
    setMessage('')
    onClearExternalMessage?.()
  }, [onClearExternalMessage])
  const dismissErrorToast = useCallback(() => {
    setError('')
    onClearExternalError?.()
  }, [onClearExternalError])

  useEffect(() => {
    if (!paneActive) return
    let cancelled = false
    void purgeExpiredTrials()
      .then((n) => {
        if (cancelled || n <= 0) return
        setMessage(t('library.trial.purged', { count: n }))
        setError('')
        void onRefresh()
      })
      .catch(() => {
        /* purge is best-effort */
      })
    return () => {
      cancelled = true
    }
    // Mount-only purge when the library pane is the center page.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [paneActive])

  useEffect(() => {
    if (!paneActive) return
    markHostPagePerf(bodyReady ? 'library_ready' : 'library_body_wait', {
      apps: apps.length,
      detail: Boolean(detailAppId),
    })
  }, [paneActive, apps.length, detailAppId, bodyReady])

  const mineApps = useMemo(() => apps.filter((a) => !isTrialApp(a)), [apps])
  const archivedApps = useMemo(() => filterArchivedApps(mineApps), [mineApps])
  const activeApps = useMemo(() => {
    const active = filterActiveApps(mineApps)
    if (!isChats) return filterLauncherApps(active)
    return chatsListApps({
      active,
      archived: archivedApps,
      showDeleted: false,
      draft,
    })
  }, [isChats, mineApps, archivedApps, draft])
  const archivedChatApps = useMemo(
    () =>
      chatsListApps({
        active: [],
        archived: archivedApps,
        showDeleted: true,
      }),
    [archivedApps],
  )
  const categoryNames = useMemo(() => listCategoryNames(mineApps), [mineApps])

  const shelfApps = isChats
    ? chatsDeleted
      ? archivedChatApps
      : activeApps
    : showArchived
      ? archivedApps
      : activeApps
  const filteredApps = useMemo(() => {
    const byCategory = (() => {
      if (showArchived || categoryFilter === 'all') return shelfApps
      if (categoryFilter === 'uncategorized') {
        return shelfApps.filter((a) => !normalizeCategoryName(a.category))
      }
      return shelfApps.filter(
        (a) => normalizeCategoryName(a.category) === categoryFilter,
      )
    })()
    return filterAppsByLibrarySearch(byCategory, searchQuery)
  }, [shelfApps, showArchived, categoryFilter, searchQuery])

  const catalogEpoch = useSyncExternalStore(
    subscribeOfficialCatalogVersions,
    officialCatalogVersionEpoch,
    officialCatalogVersionEpoch,
  )
  const staleCopyIds = useMemo(
    () => new Set(listStaleOfficialCopies(activeApps).map((app) => app.id)),
    [activeApps, catalogEpoch],
  )
  const staleFingerprint = useMemo(
    () => staleOfficialCopyFingerprint(activeApps),
    [activeApps, catalogEpoch],
  )
  const showUpdateHint =
    !isChats &&
    !showArchived &&
    !detailAppId &&
    !selectMode &&
    shouldShowOfficialCopyUpdateHint(staleFingerprint, updateHintDismissed)

  const dismissUpdateHint = useCallback(() => {
    const next = mergeOfficialCopyUpdateHintDismissed(
      staleFingerprint,
      updateHintDismissed,
    )
    saveOfficialCopyUpdateHintDismissed(next)
    setUpdateHintDismissed(next)
  }, [staleFingerprint, updateHintDismissed])

  useEffect(() => {
    setAdvancedInspect(loadAdvancedInspect())
    return subscribeAdvancedInspect(() => {
      setAdvancedInspect(loadAdvancedInspect())
    })
  }, [])

  useEffect(() => {
    if (!detailAppId) setInspectTab('code')
  }, [detailAppId])

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const clearSelection = () => setSelectedIds(new Set())

  const exitSelectMode = () => {
    setSelectMode(false)
    clearSelection()
    setActionAppId(null)
    setActionSheetLockUntilUp(false)
  }
  const exitSelectModeRef = useRef(exitSelectMode)
  exitSelectModeRef.current = exitSelectMode
  useEffect(() => {
    if (!paneActive || !selectMode) return
    return pushOverlayBack(
      () => {
        exitSelectModeRef.current()
        return true
      },
      'library-select-mode',
      { occludeNativePreview: false },
    )
  }, [paneActive, selectMode])

  const enterSelectWithApp = (id: string) => {
    setActionAppId(null)
    setActionSheetLockUntilUp(false)
    setSelectMode(true)
    setSelectedIds(new Set([id]))
  }

  useEffect(() => {
    setShowArchived(false)
    setChatsDeleted(false)
    setSelectMode(false)
    setSelectedIds(new Set())
    setActionAppId(null)
    setCategoryFilter('all')
  }, [librarySurface])

  const onAppLongPress = (id: string) => {
    if (isChats) {
      const dest = resolveChatsListGesture({
        selectMode,
        kind: 'long-press',
      })
      if (dest === 'open-sheet') {
        setActionAppId(id)
        setActionSheetLockUntilUp(true)
      }
      return
    }
    const dest = resolveAppsListGesture({
      selectMode,
      manage: manageApps,
      archived: showArchived,
      kind: 'long-press',
    })
    if (dest === 'enter-select') {
      enterSelectWithApp(id)
      return
    }
    setActionAppId(id)
    setActionSheetLockUntilUp(true)
  }

  const doRename = async () => {
    if (!renameId) return
    const name = renameValue.trim()
    if (!name) return
    setBusy(true)
    try {
      const listed = apps.find((a) => a.id === renameId)
      if (!listed) return
      const app = await getApp(listed.id)
      if (!app) return
      await putApp({ ...app, name, nameIsAutomatic: false, updatedAt: Date.now() })
      setRenameId(null)
      await onRefresh()
      setMessage(t('library.toast.renamed'))
    } finally {
      setBusy(false)
    }
  }

  const doSetIcon = async (icon: AppIcon) => {
    if (!iconPickerId) return
    setBusy(true)
    try {
      await ensureIconPaths(icon.id)
      const applied = await setAppIcon(iconPickerId, icon)
      setIconPickerId(null)
      await onRefresh()
      if (applied) setMessage(t('library.toast.iconSet'))
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doArchive = async (ids: string[], asDelete = false) => {
    if (!ids.length) return
    setBusy(true)
    setError('')
    try {
      const n = await archiveApps(ids)
      exitSelectMode()
      await onRefresh()
      setMessage(
        n
          ? t(
              isChats && asDelete
                ? 'library.chats.toast.removed'
                : asDelete
                  ? 'library.toast.removed'
                  : 'library.toast.archived',
              { count: n },
            )
          : t(
              isChats && asDelete
                ? 'library.chats.toast.removeNone'
                : asDelete
                  ? 'library.toast.removeNone'
                  : 'library.toast.archiveNone',
            ),
      )
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doRestore = async (ids: string[]) => {
    if (!ids.length) return
    setBusy(true)
    setError('')
    try {
      const n = await restoreApps(ids)
      exitSelectMode()
      await onRefresh()
      setMessage(
        n
          ? t('library.toast.restored', { count: n })
          : t('library.toast.restoreNone'),
      )
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doCheckOfficialUpdate = async (target: PocketApp) => {
    setBusy(true)
    setError('')
    try {
      const result = await checkOfficialCopyUpdate(target)
      if (result.status === 'available') {
        setFollowUpdateApp(target)
        return
      }
      setMessage(t('library.toast.officialCopyCurrent'))
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const beginRestorePrevious = async (app: PocketApp) => {
    if (!shouldOfferRestoreLookup(app)) return
    setBusy(true)
    setError('')
    try {
      const found = await lookupRestorePreviousApp(app)
      if (!found) {
        setMessage(t('library.official.toast.noPrevious'))
        return
      }
      setRestorePreviousApp(found)
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doRestorePrevious = async () => {
    if (!restorePreviousApp) return
    setBusy(true)
    setError('')
    try {
      await restoreAppToPrevious(restorePreviousApp)
      setRestorePreviousApp(null)
      await onRefresh()
      setMessage(t('library.official.toast.restoredPrevious'))
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const beginRestoreOlder = async (app: PocketApp) => {
    setBusy(true)
    setError('')
    try {
      const rows = await listAppVersionMetas(app.id)
      if (!rows.length) {
        setMessage(t('library.official.restoreOlderEmpty'))
        return
      }
      setRestoreOlderApp(app)
      setRestoreOlderRows(rows)
      setRestoreOlderId(rows[0]?.id ?? null)
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doRestoreOlder = async () => {
    if (!restoreOlderApp || !restoreOlderId) return
    setBusy(true)
    setError('')
    try {
      await restoreAppVersionById(restoreOlderApp, restoreOlderId)
      setRestoreOlderApp(null)
      setRestoreOlderRows([])
      setRestoreOlderId(null)
      await onRefresh()
      setMessage(t('library.official.toast.restoredOlder'))
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doFollowOfficialUpdate = async () => {
    if (!followUpdateApp) return
    setBusy(true)
    setError('')
    try {
      const next = await syncOfficialCopyFromTemplate(followUpdateApp)
      setFollowUpdateApp(null)
      await onRefresh()
      setMessage(t('library.official.toast.appUpdated', { name: next.name }))
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doPurge = async () => {
    if (!purgeIds?.length) return
    setBusy(true)
    setError('')
    try {
      const n = await purgeArchivedApps(purgeIds)
      setPurgeIds(null)
      exitSelectMode()
      await onRefresh()
      setMessage(t('library.toast.purged', { count: n }))
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doSetCategory = async () => {
    if (!categoryTargetIds?.length) return
    const name = normalizeCategoryName(categoryDraft)
    setBusy(true)
    setError('')
    try {
      if (name) rememberCategory(name)
      const n = await setAppCategory(categoryTargetIds, name || undefined)
      setCategoryTargetIds(null)
      setCategoryDraft('')
      exitSelectMode()
      await onRefresh()
      setMessage(
        n
          ? name
            ? t('library.toast.categorySet', { count: n, name })
            : t('library.toast.categoryCleared', { count: n })
          : t('library.toast.categoryUnchanged'),
      )
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const doClearListPreview = async (ids: string[]) => {
    if (!ids.length) return
    setBusy(true)
    setError('')
    try {
      const n = await clearListPreviews(ids)
      exitSelectMode()
      await onRefresh()
      setMessage(
        n
          ? t('library.toast.listPreviewCleared', { count: n })
          : t('library.toast.listPreviewClearNone'),
      )
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    } finally {
      setBusy(false)
    }
  }

  const exportApp = async (listed: PocketApp, mode: 'file' | 'clipboard') => {
    if (PERSONAL_WEB) return
    try {
      const app = await getApp(listed.id)
      if (!app) throw new Error(t('errors.home.appNotFound'))
      if (isVoxelWorldApp(app)) {
        const bytes = await readVoxelWorldPackage(app)
        const filename = `${(app.name || 'voxel-world').replace(/[/\\]/g, '_')}.pvox`
        // Binary worlds cannot be represented safely in the text clipboard path.
        downloadBytes(filename, bytesToArrayBuffer(bytes), 'application/vnd.sepzok-voxel')
        setMessage(t('library.toast.voxelExported'))
        setError('')
        return
      }
      if (isActor2dPlayerApp(app)) {
        const bundle = actor2dBundleFromPlayerApp(app)
        const text = serializeActor2dBundle(bundle)
        const filename = actor2dExportFilename(app.name || 'actor')
        if (mode === 'file') {
          downloadText(filename, text)
          setMessage(t('library.toast.actor2dExported'))
        } else {
          await copyToClipboard(text)
          setMessage(t('library.toast.copiedClipboard'))
        }
        setError('')
        return
      }
      const text = serializePackage(app)
      if (mode === 'file') {
        downloadText(`${app.name || 'sepzok-app'}.sepzok.json`, text)
        setMessage(t('library.toast.exportedFile'))
      } else {
        await copyToClipboard(text)
        setMessage(t('library.toast.copiedClipboard'))
      }
      setError('')
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    }
  }

  const closeReposition = useCallback(() => {
    setRepositionApp(null)
  }, [])

  const startReposition = (listed: PocketApp) => {
    setActionAppId(null)
    setActionSheetLockUntilUp(false)
    setRepositionApp(listed)
  }

  const pinAppToHome = async (listed: PocketApp) => {
    const result = await requestPinAppShortcut({
      id: listed.id,
      name: listed.name,
      icon: listed.icon,
    })
    setMessage(result.message)
    if (!result.ok) return
    await revealAppOnLauncher(listed.id)
    await onRefresh()
  }

  const packApp = (listed: PocketApp) => {
    if (!shouldOfferPackLightAppApk(listed) || !packApkReady) {
      setError(t('library.apps.packApk.unavailable'))
      return
    }
    setPackTarget(listed)
  }

  const exportWebApp = (listed: PocketApp) => {
    if (!shouldOfferExportStaticPwa(listed)) {
      setError(t('library.apps.exportWeb.failed'))
      return
    }
    setExportWebTarget(listed)
  }

  const importBackupApp = async (listed: PocketApp) => {
    try {
      const result = await pickAndImportWebPwaBackup(listed.id)
      if (!result) return
      setMessage(
        t('library.apps.importBackup.done', {
          name: listed.name,
          count: result.keyCount,
        }),
      )
    } catch (err) {
      setError(
        recordAndSoftMessage(err, { kind: 'host', tags: ['import-backup'] }),
      )
    }
  }

  const openOfficialRepair = async (listed: PocketApp) => {
    try {
      const full = await getApp(listed.id)
      if (!full) {
        setError(t('errors.home.appNotFound'))
        return
      }
      setRepairApp(full)
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    }
  }

  const openAppReport = async (listed: PocketApp) => {
    try {
      const full = await getApp(listed.id)
      if (!full) {
        setError(t('errors.home.appNotFound'))
        return
      }
      requestOpenAppReport({ app: full, surface: 'library' })
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    }
  }

  const shareApp = async (listed: PocketApp) => {
    if (PERSONAL_WEB) return
    const app = await getApp(listed.id)
    if (!app) {
      setError(t('errors.home.appNotFound'))
      return
    }
    if (isVoxelWorldApp(app)) {
      try {
        const bytes = await readVoxelWorldPackage(app)
        const name = `${(app.name || 'voxel-world').replace(/[/\\]/g, '_')}.pvox`
        const result = await shareBinaryFile({
          name,
          mimeType: 'application/vnd.sepzok-voxel',
          bytes: bytesToArrayBuffer(bytes),
          title: t('library.toast.shareTitle', { name: app.name }),
        })
        setError('')
        if (result.mode === 'android' || result.mode === 'web') {
          setMessage(t('library.toast.shareOpened', { name: app.name }))
        } else if (result.mode === 'clipboard') {
          // shareBinaryFile may expose a clipboard fallback; the payload remains a file.
          setMessage(t('library.toast.shareClipboardFallback'))
        } else {
          setMessage(t('library.toast.shareDownloadFallback'))
        }
      } catch (err) {
        setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
      }
      return
    }
    if (isActor2dPlayerApp(app)) {
      try {
        const bundle = actor2dBundleFromPlayerApp(app)
        const text = serializeActor2dBundle(bundle)
        const name = actor2dExportFilename(app.name || 'actor')
        const result = await shareTextFile({
          name,
          mimeType: 'application/vnd.sepzap-2d-actor+json',
          text,
          title: t('library.toast.shareTitle', { name: app.name }),
        })
        setError('')
        if (result.mode === 'android' || result.mode === 'web') {
          setMessage(t('library.toast.shareOpened', { name: app.name }))
        } else if (result.mode === 'clipboard') {
          setMessage(t('library.toast.shareClipboardFallback'))
        } else {
          setMessage(t('library.toast.shareDownloadFallback'))
        }
      } catch (err) {
        setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
      }
      return
    }
    const text = serializePackage(app)
    const name = `${(app.name || 'sepzok-app').replace(/[/\\]/g, '_')}.sepzok.json`
    try {
      const result = await shareTextFile({
        name,
        mimeType: 'application/json',
        text,
        title: t('library.toast.shareTitle', { name: app.name }),
      })
      setError('')
      if (result.mode === 'android' || result.mode === 'web') {
        setMessage(t('library.toast.shareOpened', { name: app.name }))
      } else if (result.mode === 'clipboard') {
        setMessage(t('library.toast.shareClipboardFallback'))
      } else {
        setMessage(t('library.toast.shareDownloadFallback'))
      }
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    }
  }

  const openCreatePrompt = (app: PocketApp) => {
    if (!resolveCreatePrompt(app)) return
    setCreatePromptApp(app)
  }

  const copyCreatePrompt = async (app: PocketApp) => {
    const prompt = resolveCreatePrompt(app)
    if (!prompt) return
    try {
      await copyToClipboard(prompt)
      setMessage(t('library.toast.createPromptCopied'))
      setError('')
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    }
  }

  const shareCreatePrompt = async (app: PocketApp) => {
    const prompt = resolveCreatePrompt(app)
    if (!prompt) return
    try {
      const result = await shareOutbound({
        text: prompt,
        title: t('library.toast.shareTitle', { name: app.name }),
      })
      setError('')
      if (result.mode === 'android' || result.mode === 'web') {
        setMessage(t('library.toast.createPromptShared'))
      } else {
        setMessage(t('library.toast.createPromptCopied'))
      }
    } catch (err) {
      setError(recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }))
    }
  }

  const remakeFromCreatePrompt = (app: PocketApp) => {
    const prompt = resolveCreatePrompt(app)
    if (!prompt || !onCreateFromPrompt) return
    setCreatePromptApp(null)
    onCreateFromPrompt(prompt)
  }

  const createPromptMenuItem = (app: PocketApp): ActionMenuItem | null => {
    if (!resolveCreatePrompt(app)) return null
    return {
      id: 'createPrompt',
      label: t('library.apps.action.createPrompt'),
      onClick: () => openCreatePrompt(app),
    }
  }

  const appsSurfaceMoreItems = useMemo(
    () =>
      wireAppsSurfaceMoreItems({
        labels: {
          create: t('library.toolbar.createApp'),
          layoutGrid: t('library.apps.layout.grid'),
          layoutList: t('library.apps.layout.list'),
          categories: categoryChipsOpen
            ? t('library.toolbar.hideCategories')
            : t('library.toolbar.showCategories'),
          assistant: t('library.toolbar.assistant'),
          archived: showArchived
            ? t('library.apps.backToApps', { count: activeApps.length })
            : t('library.apps.showArchived', { count: archivedApps.length }),
          multiSelect: t('library.apps.multiSelect'),
          permissions: t('library.toolbar.permissions'),
          inspectCode: t('library.toolbar.inspectCode'),
        },
        groupLabels: {
          organize: t('library.apps.group.organize'),
          inspect: t('library.apps.group.inspect'),
        },
        showArchived,
        activeAppsCount: activeApps.length,
        advancedInspect,
        assistantAvailable: customize.available,
        handlers: {
          onCreate,
          onMultiSelect: () => {
            setSelectMode(true)
            setSelectedIds(new Set())
          },
          onCategories: () => {
            const next = !categoryChipsOpen
            saveCategoryChipsOpen(next)
            setCategoryChipsOpen(next)
          },
          onAssistant: customize.request,
          onPermissions: () => onOpenLibraryPane?.('permissions'),
          onInspectCode: () => onOpenLibraryPane?.('inspect-pick'),
          onArchived: () => {
            setShowArchived((v) => !v)
            exitSelectMode()
            setCategoryFilter('all')
          },
        },
      }),
    [
      activeApps.length,
      archivedApps.length,
      categoryChipsOpen,
      onCreate,
      advancedInspect,
      onOpenLibraryPane,
      showArchived,
      t,
    ],
  )

  const detailApp = useMemo(() => {
    if (!detailAppId) return null
    return apps.find((a) => a.id === detailAppId) ?? null
  }, [apps, detailAppId])

  const showingDetail = Boolean(detailAppId)
  const inspectPick = libraryPane === 'inspect-pick'
  const showingPermissions = libraryPane === 'permissions' && !showingDetail
  const wasShowingDetail = useRef(showingDetail)
  useEffect(() => {
    if (wasShowingDetail.current && !showingDetail) setForceInspect(false)
    wasShowingDetail.current = showingDetail
  }, [showingDetail])

  const officialUpdateMenuItems = (
    app: PocketApp,
    extrasReady = true,
  ): ActionMenuItem[] =>
    officialUpdateActionIds({
      canCheck: extrasReady && canCheckOfficialCopyUpdate(app),
      needsUpdate: extrasReady && officialCopyNeedsUpdate(app),
      offerRestore: shouldOfferRestoreLookup(app),
    }).map((id: OfficialUpdateActionId) => ({
      id,
      group: APP_ACTION_PRIORITY_GROUP,
      groupLabel: t('library.apps.group.use'),
      label: t(
        id === 'checkOfficialUpdate'
          ? 'library.apps.action.checkOfficialUpdate'
          : id === 'restorePrevious'
            ? 'library.apps.action.restorePrevious'
            : id === 'restoreOlder'
              ? 'library.apps.action.restoreOlder'
              : 'library.apps.action.followOfficialUpdate',
      ),
      onClick: () => {
        if (id === 'checkOfficialUpdate') void doCheckOfficialUpdate(app)
        else if (id === 'restorePrevious') void beginRestorePrevious(app)
        else if (id === 'restoreOlder') void beginRestoreOlder(app)
        else setFollowUpdateApp(app)
      },
    }))

  const appMoreMenuItems = (app: PocketApp, archived: boolean): ActionMenuItem[] => {
    const cat = normalizeCategoryName(app.category)
    const promptItem = createPromptMenuItem(app)
    const extrasReady = bodyReady
    if (archived) {
      return [
        {
          id: 'restore',
          group: 'use',
          label: t('library.apps.action.restore'),
          onClick: () => void doRestore([app.id]),
        },
        ...(extrasReady
          ? [
              {
                id: 'export',
                group: 'share',
                label: t('library.apps.action.exportFile'),
                onClick: () => void exportApp(app, 'file'),
              } satisfies ActionMenuItem,
              ...(promptItem
                ? [{ ...promptItem, group: 'share' } satisfies ActionMenuItem]
                : []),
            ]
          : []),
        {
          id: 'purge',
          group: 'danger',
          label: t('library.apps.action.purge'),
          danger: true,
          onClick: () => setPurgeIds([app.id]),
        },
      ]
    }
    return [
      {
        id: 'open',
        group: 'use',
        groupLabel: t('library.apps.group.use'),
        label: t('library.apps.open'),
        onClick: () => onOpen(app.id),
      },
      ...(onEditApp
        ? [
            {
              id: 'edit',
              group: 'use',
              groupLabel: t('library.apps.group.use'),
              label: t('chrome.apps.edit'),
              onClick: () => onEditApp(app),
            } satisfies ActionMenuItem,
          ]
        : []),
      ...officialUpdateMenuItems(app, extrasReady),
      ...(extrasReady
        ? [
            {
              id: 'pin',
              group: 'organize',
              groupLabel: t('library.apps.group.organize'),
              label: t('library.apps.action.pin'),
              onClick: () => void pinAppToHome(app),
            } satisfies ActionMenuItem,
            ...(inspectPick
              ? []
              : [
                  {
                    id: 'reposition',
                    group: 'organize',
                    groupLabel: t('library.apps.group.organize'),
                    label: t('library.apps.action.reposition'),
                    onClick: () => startReposition(app),
                  } satisfies ActionMenuItem,
                ]),
            {
              id: 'category',
              group: 'organize',
              label: t('library.apps.action.setCategory'),
              onClick: () => {
                setCategoryTargetIds([app.id])
                setCategoryDraft(cat)
              },
            } satisfies ActionMenuItem,
            {
              id: 'rename',
              group: 'look',
              groupLabel: t('library.apps.group.look'),
              label: t('library.apps.action.rename'),
              onClick: () => {
                setRenameId(app.id)
                setRenameValue(app.name)
              },
            } satisfies ActionMenuItem,
            {
              id: 'setIcon',
              group: 'look',
              groupLabel: t('library.apps.group.look'),
              label: t('library.apps.action.setIcon'),
              onClick: () => setIconPickerId(app.id),
            } satisfies ActionMenuItem,
            ...(onCastToDisplay && castDisplayMenuOn()
              ? [
                  {
                    id: 'castDisplay',
                    group: 'share',
                    label: t('library.apps.action.castDisplay'),
                    onClick: () => onCastToDisplay(app),
                  } satisfies ActionMenuItem,
                ]
              : []),
            {
              id: 'share',
              group: 'share',
              groupLabel: t('library.apps.group.share'),
              label: t('library.apps.action.share'),
              onClick: () => void shareApp(app),
            } satisfies ActionMenuItem,
            ...(shouldOfferPackLightAppApk(app) && packApkReady
              ? [
                  {
                    id: 'packApk',
                    group: 'share',
                    label: t('library.apps.action.packApk'),
                    onClick: () => void packApp(app),
                  } satisfies ActionMenuItem,
                ]
              : []),
            ...(shouldOfferExportStaticPwa(app)
              ? [
                  {
                    id: 'exportWeb',
                    group: 'share',
                    label: t('library.apps.action.exportWeb'),
                    onClick: () => void exportWebApp(app),
                  } satisfies ActionMenuItem,
                  {
                    id: 'importBackup',
                    group: 'share',
                    label: t('library.apps.action.importBackup'),
                    onClick: () => void importBackupApp(app),
                  } satisfies ActionMenuItem,
                ]
              : []),
            {
              id: 'officialRepair',
              group: 'feedback',
              groupLabel: t('library.apps.group.feedback'),
              label: t('library.apps.action.officialRepair'),
              onClick: () => void openOfficialRepair(app),
            } satisfies ActionMenuItem,
            {
              id: 'reportApp',
              group: 'feedback',
              groupLabel: t('library.apps.group.feedback'),
              label: t('library.apps.action.reportApp'),
              onClick: () => void openAppReport(app),
            } satisfies ActionMenuItem,
            {
              id: 'export',
              group: 'share',
              label: t('library.apps.action.exportFile'),
              onClick: () => void exportApp(app, 'file'),
            } satisfies ActionMenuItem,
            {
              id: 'copy',
              group: 'share',
              label: t('library.apps.action.copyClipboard'),
              onClick: () => void exportApp(app, 'clipboard'),
            } satisfies ActionMenuItem,
            ...(promptItem
              ? [{ ...promptItem, group: 'share' } satisfies ActionMenuItem]
              : []),
          ]
        : []),
      ...withAppPermissionsInspectItem(
        advancedInspect
          ? [
              {
                id: 'inspectCode',
                group: 'inspect',
                groupLabel: t('library.apps.group.inspect'),
                submenu: 'inspect',
                label: t('library.apps.action.inspectCode'),
                onClick: () => openInspect(app.id, 'code'),
              } satisfies ActionMenuItem,
              {
                id: 'inspectData',
                group: 'inspect',
                groupLabel: t('library.apps.group.inspect'),
                submenu: 'inspect',
                label: t('library.apps.action.inspectData'),
                onClick: () => openInspect(app.id, 'data'),
              } satisfies ActionMenuItem,
            ]
          : [],
        {
          id: 'permissions',
          group: 'inspect',
          groupLabel: t('library.apps.group.inspect'),
          submenu: 'inspect',
          label: t('library.apps.action.permissions'),
          onClick: () => onOpenLibraryPermissionApp?.(app.id),
        } satisfies ActionMenuItem,
      ),
      {
        id: 'archive',
        group: 'danger',
        groupLabel: t('library.apps.group.danger'),
        label: t('library.apps.action.archive'),
        danger: true,
        onClick: () => void doArchive([app.id]),
      },
    ]
  }

  const openInspect = (appId: string, tab: AdvancedInspectTab) => {
    pulseHostUi('library_detail')
    setForceInspect(true)
    setInspectTab(tab)
    onOpenDetail?.(appId)
  }

  const actionGroupLabels = {
    use: t('library.apps.group.use'),
    look: t('library.apps.group.look'),
    organize: t('library.apps.group.organize'),
    share: t('library.apps.group.share'),
    feedback: t('library.apps.group.feedback'),
    inspect: t('library.apps.group.inspect'),
    danger: t('library.apps.group.danger'),
  }

  const runAppsAction = (app: PocketApp, id: AppsActionSheetId) => {
    if (!personalActionAllowed(id)) return
    switch (id) {
      case 'open':
        onOpen(app.id)
        break
      case 'edit':
        onEditApp?.(app)
        break
      case 'delete':
        void doArchive([app.id], true)
        break
      case 'category':
        setCategoryTargetIds([app.id])
        setCategoryDraft(normalizeCategoryName(app.category))
        break
      case 'pin':
        void pinAppToHome(app)
        break
      case 'reposition':
        startReposition(app)
        break
      case 'rename':
        setRenameId(app.id)
        setRenameValue(app.name)
        break
      case 'setIcon':
        setIconPickerId(app.id)
        break
      case 'export':
        void exportApp(app, 'file')
        break
      case 'copy':
        void exportApp(app, 'clipboard')
        break
      case 'share':
        void shareApp(app)
        break
      case 'shareMine':
        setShareScopeAppId(app.id)
        break
      case 'favorite':
        toggleFavoriteAppId(app.id)
        break
      case 'packApk':
        void packApp(app)
        break
      case 'exportWeb':
        void exportWebApp(app)
        break
      case 'importBackup':
        void importBackupApp(app)
        break
      case 'castDisplay':
        onCastToDisplay?.(app)
        break
      case 'officialRepair':
        void openOfficialRepair(app)
        break
      case 'reportApp':
        void openAppReport(app)
        break
      case 'createPrompt':
        openCreatePrompt(app)
        break
    }
  }

  const actionApp = actionAppId
    ? (apps.find((a) => a.id === actionAppId) ?? null)
    : null
  const actionSheetItems = actionApp
    ? isChats
      ? [
          {
            id: 'delete',
            group: 'danger',
            danger: true,
            label: t('library.chats.delete'),
            onClick: () => void doArchive([actionApp.id], true),
          },
        ]
    : assembleAppActionSheetItems({
        updateItems: officialUpdateMenuItems(actionApp),
        mainItems: buildAppsActionItems({
          open: t('library.apps.open'),
          edit: t('chrome.apps.edit'),
          delete: t('chrome.apps.delete'),
          category: t('library.apps.action.setCategory'),
          favorite: favoriteIds.includes(actionApp.id)
            ? t('chrome.home.favoriteRemove')
            : t('chrome.home.favoriteAdd'),
          shareMine: shareToMineMenuLabel(actionApp, t) ?? '',
          pin: t('library.apps.action.pin'),
          reposition: t('library.apps.action.reposition'),
          rename: t('library.apps.action.rename'),
          setIcon: t('library.apps.action.setIcon'),
          export: t('library.apps.action.exportFile'),
          copy: t('library.apps.action.copyClipboard'),
          share: t('library.apps.action.share'),
          packApk: t('library.apps.action.packApk'),
          exportWeb: t('library.apps.action.exportWeb'),
          importBackup: t('library.apps.action.importBackup'),
          castDisplay: t('library.apps.action.castDisplay'),
          officialRepair: t('library.apps.action.officialRepair'),
          reportApp: t('library.apps.action.reportApp'),
          createPrompt: t('library.apps.action.createPrompt'),
        }, actionGroupLabels)
          .filter((item) => {
            if (item.id === 'shareMine') {
              return shareToMineMenuLabel(actionApp, t) != null
            }
            if (item.id === 'createPrompt') {
              return Boolean(resolveCreatePrompt(actionApp))
            }
            if (item.id === 'castDisplay') return Boolean(onCastToDisplay) && castDisplayMenuOn()
            if (item.id === 'packApk') {
              return shouldOfferPackLightAppApk(actionApp) && packApkReady
            }
            if (item.id === 'exportWeb' || item.id === 'importBackup') {
              return shouldOfferExportStaticPwa(actionApp)
            }
            if (item.id === 'reposition') return !inspectPick
            return true
          })
          .map((item) => ({
            ...item,
            onClick: () => runAppsAction(actionApp, item.id),
          })),
        inspectItems: withAppPermissionsInspectItem(
          buildAdvancedInspectActionIds(advancedInspect).map((id) => ({
            id,
            group: 'inspect',
            groupLabel: t('library.apps.group.inspect'),
            submenu: appsActionSubmenu(id),
            label: t(
              id === 'inspectCode'
                ? 'library.apps.action.inspectCode'
                : 'library.apps.action.inspectData',
            ),
            onClick: () => openInspect(actionApp.id, inspectTabForAction(id)),
          })),
          {
            id: 'permissions',
            group: 'inspect',
            groupLabel: t('library.apps.group.inspect'),
            submenu: 'inspect',
            label: t('library.apps.action.permissions'),
            onClick: () => onOpenLibraryPermissionApp?.(actionApp.id),
          },
        ),
      })
    : []

  if (redirectManageToHome) {
    return null
  }

  if (repositionApp && !isChats) {
    return (
      <IconRepositionOverlay
        app={repositionApp}
        apps={activeApps}
        draft={draft}
        onClose={closeReposition}
      />
    )
  }

  return (
    <div className="page library-store host-page">
      {!showingDetail && !showingPermissions ? (
        <LibraryStoreHeader
          isChats={isChats}
          chatsDeleted={chatsDeleted}
          selectMode={selectMode}
          showArchived={showArchived}
          inspectPick={inspectPick}
          busy={busy}
          hasChatRows={filteredApps.length > 0}
          searchOpen={searchOpen}
          appsSurfaceMoreItems={appsSurfaceMoreItems}
          onBack={() => {
            if (inspectPick && onCloseLibraryPane) {
              onCloseLibraryPane()
              return
            }
            leaveLibrary()
          }}
          onDone={leaveLibrary}
          onHideDeleted={() => {
            setChatsDeleted(false)
            exitSelectMode()
          }}
          onEnterEdit={() => {
            setSelectMode(true)
            clearSelection()
          }}
          onExitEdit={() => exitSelectMode()}
          onToggleSearch={toggleSearch}
          onCreate={() => onCreate?.()}
        />
      ) : null}

      {showingPermissions ? (
        <LibraryPermissionsPage
          apps={activeApps}
          permissionAppId={libraryPermissionAppId}
          onOpenApp={(id) => onOpenLibraryPermissionApp?.(id)}
          onCloseApp={() => onCloseLibraryPermissionApp?.()}
          onBack={() => onCloseLibraryPane?.()}
          onGoSettings={onGoSettings}
        />
      ) : null}

      <LibraryViewAppsSearchOverlay
        paneActive={paneActive}
        searchOpen={searchOpen}
        showingDetail={showingDetail}
        showingPermissions={showingPermissions}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        closeSearch={closeSearch}
        searchInputRef={searchInputRef}
      />

      <HostToast message={bannerMessage} onDismiss={dismissToast} />
      <HostToast
        message={bannerError}
        tone="error"
        onDismiss={dismissErrorToast}
      />

      {showingPermissions ? null : (
      <LibraryAppsShelf
        paneActive={paneActive}
        showingDetail={showingDetail}
        inspectPick={inspectPick && !showingDetail}
        showArchived={showArchived}
        categoryFilter={categoryFilter}
        setCategoryFilter={setCategoryFilter}
        categoryNames={categoryNames}
        showCategoryChips={!isChats && categoryChipsOpen}
        detailApp={detailApp}
        advancedInspect={forceInspect || advancedInspect}
        inspectTab={inspectTab}
        appMoreMenuItems={(app, archived) => appMoreMenuItems(app, archived).filter((item) => personalActionAllowed(item.id))}
        onOpen={(id, actionId) => {
          if (draft && id === draft.id) {
            onOpenDraft?.()
            return
          }
          const app =
            apps.find((row) => row.id === id) ||
            filteredApps.find((row) => row.id === id)
          if (app && onEditApp && !actionId) {
            if (isChats && isArchived(app)) {
              void restoreApps([app.id])
                .then(() => onRefresh())
                .then(() => {
                  const next = { ...app }
                  delete next.archivedAt
                  onEditApp(next)
                })
                .catch((err) => {
                  setError(
                    recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }),
                  )
                })
              return
            }
            onEditApp(app)
            return
          }
          onOpen(id, actionId)
        }}
        onEditApp={onEditApp}
        onCloseDetail={onCloseDetail}
        selectMode={selectMode}
        selectedIds={selectedIds}
        setCategoryTargetIds={setCategoryTargetIds}
        setCategoryDraft={setCategoryDraft}
        doArchive={doArchive}
        doClearListPreview={doClearListPreview}
        doRestore={doRestore}
        setPurgeIds={setPurgeIds}
        hasKey={hasKey}
        onGoSettings={onGoSettings}
        onCreate={undefined}
        onNewChat={isChats ? onCreate : undefined}
        onDeleteChat={isChats ? (ids) => void doArchive(ids, true) : undefined}
        onGoBuiltin={isChats ? undefined : onGoBuiltin}
        draft={isChats ? null : draft}
        draftId={isChats ? draft?.id ?? null : null}
        onOpenDraft={onOpenDraft}
        filteredApps={filteredApps}
        searchQuery={searchQuery}
        setActionAppId={inspectPick ? () => {} : setActionAppId}
        onInspectPick={inspectPick ? (id) => openInspect(id, 'code') : undefined}
        onEnterSelect={onAppLongPress}
        toggleSelected={toggleSelected}
        exitSelectMode={exitSelectMode}
        setShowArchived={setShowArchived}
        chatsDeleted={isChats && chatsDeleted}
        deletedChatCount={archivedChatApps.length}
        onShowDeletedChats={
          isChats
            ? () => {
                setChatsDeleted(true)
                exitSelectMode()
              }
            : undefined
        }
        setSelectMode={setSelectMode}
        clearSelection={clearSelection}
        activeAppsCount={activeApps.length}
        onOpenDetail={onOpenDetail}
        staleCopyIds={staleCopyIds}
        showUpdateHint={showUpdateHint}
        onDismissUpdateHint={dismissUpdateHint}
        onFollowOfficialUpdate={setFollowUpdateApp}
        onCheckOfficialUpdate={(app) => void doCheckOfficialUpdate(app)}
        onRestorePrevious={
          detailApp
            ? () => {
                void beginRestorePrevious(detailApp)
              }
            : undefined
        }
        appsSearchOverlay={false}
        manageApps={manageApps}
        appLayout={appLayout}
      />
      )}

      <PackLightAppApkModal
        app={packTarget}
        onClose={() => setPackTarget(null)}
        onError={(message) => setError(message)}
        onDelivered={() => void onRefresh()}
        onInstalled={() => void onRefresh()}
      />
      <ExportStaticPwaModal
        app={exportWebTarget}
        onClose={() => setExportWebTarget(null)}
        onError={(message) => setError(message)}
        onDone={(message) => setMessage(message)}
      />

      {shareScopeAppId && apps.find((a) => a.id === shareScopeAppId) ? (
        <MineShareScopeModal
          app={apps.find((a) => a.id === shareScopeAppId)!}
          onClose={() => setShareScopeAppId(null)}
        />
      ) : null}

      {iconPickerId ? (
        <AppIconPickerModal
          current={apps.find((app) => app.id === iconPickerId)?.icon}
          busy={busy}
          onCancel={() => setIconPickerId(null)}
          onPick={(icon) => void doSetIcon(icon)}
        />
      ) : null}

      <LibraryStoreDialogs
        busy={busy}
        createPromptApp={createPromptApp}
        canRemakeFromPrompt={Boolean(onCreateFromPrompt)}
        onRemakeFromPrompt={remakeFromCreatePrompt}
        onShareCreatePrompt={(app) => void shareCreatePrompt(app)}
        onCopyCreatePrompt={(app) => void copyCreatePrompt(app)}
        onCloseCreatePrompt={() => setCreatePromptApp(null)}
        renameId={renameId}
        renameValue={renameValue}
        onRenameValue={setRenameValue}
        onCloseRename={() => setRenameId(null)}
        onConfirmRename={() => void doRename()}
        followUpdateApp={followUpdateApp}
        onCloseFollowUpdate={() => setFollowUpdateApp(null)}
        onConfirmFollowUpdate={() => void doFollowOfficialUpdate()}
        restorePreviousApp={restorePreviousApp}
        onCloseRestorePrevious={() => setRestorePreviousApp(null)}
        onConfirmRestorePrevious={() => void doRestorePrevious()}
        restoreOlderApp={restoreOlderApp}
        restoreOlderRows={restoreOlderRows}
        restoreOlderId={restoreOlderId}
        onPickRestoreOlder={setRestoreOlderId}
        onCloseRestoreOlder={() => {
          setRestoreOlderApp(null)
          setRestoreOlderRows([])
          setRestoreOlderId(null)
        }}
        onConfirmRestoreOlder={() => void doRestoreOlder()}
        purgeIds={purgeIds}
        onClosePurge={() => setPurgeIds(null)}
        onConfirmPurge={() => void doPurge()}
        categoryTargetIds={categoryTargetIds}
        categoryDraft={categoryDraft}
        categoryNames={categoryNames}
        onCategoryDraft={setCategoryDraft}
        onCloseCategory={() => {
          setCategoryTargetIds(null)
          setCategoryDraft('')
        }}
        onConfirmCategory={() => void doSetCategory()}
      />

      {actionApp && !selectMode ? (
        <ActionSheet
          title={actionApp.name}
          items={actionSheetItems.filter((item) => personalActionAllowed(item.id))}
          lockUntilPointerUp={actionSheetLockUntilUp}
          onClose={() => {
            setActionAppId(null)
            setActionSheetLockUntilUp(false)
          }}
        />
      ) : null}

      {repairApp ? (
        <StudioOfficialRepairModal
          app={repairApp}
          onClose={() => setRepairApp(null)}
          onDone={(msg) => {
            setRepairApp(null)
            setMessage(msg)
          }}
          onPersistMessages={(messages) => {
            const id = repairApp.id
            void persistRepairTranscriptToApp(id, messages)
          }}
          onGoLogin={() => {
            setRepairApp(null)
            onGoSettings('online-account')
          }}
        />
      ) : null}

      <HomeCustomizeLayer
        fabShown={selectMode && !showingDetail && !isChats}
        hasKey={hasKey}
        apps={apps}
        onGoSettings={onGoSettings}
        onOpenSpeechSettings={onOpenSpeechSettings}
        onApplied={onRefresh}
      />
    </div>
  )
}, libraryViewPropsFrozen)
