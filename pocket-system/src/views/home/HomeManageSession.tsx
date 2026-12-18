import { PERSONAL_WEB, personalActionAllowed } from '../../lib/personalWeb.ts'
import { ArchivedSelectionBar } from '../library/ArchivedSelectionBar'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { ActionSheet } from '../../components/ActionSheet'
import { Button } from '../../components/Button'
import { Field, TextInput } from '../../components/Field'
import { HostToast } from '../../components/HostToast'
import { HomeCustomizeSheet } from '../../home-customize/HomeCustomizeSheet.tsx'
import {
  MineShareScopeModal,
  shareToMineMenuLabel,
} from '../../lib/hostNodeSurfaces.ts'
import { Modal } from '../../components/Modal'
import { PackLightAppApkModal } from '../../components/PackLightAppApkModal'
import { ExportStaticPwaModal } from '../../components/ExportStaticPwaModal'
import { StudioOfficialRepairModal } from '../../components/StudioOfficialRepairModal'
import { persistRepairTranscriptToApp } from '../../lib/diagnostics/repairTranscript'
import { isHostUiMobile } from '../../lib/hostUiKind.ts'
import { AppIconPickerModal } from '../library/AppIconPickerModal'
import { IconRepositionOverlay } from '../library/IconRepositionOverlay'
import { getApp, putApp } from '../../lib/db'
import { ensureIconPaths } from '../../lib/appIcons/iconCache.ts'
import { recordAndSoftMessage } from '../../lib/diagnostics/userFacingError'
import { requestOpenAppReport } from '../../lib/diagnostics/appReport.ts'
import {
  copyToClipboard,
  downloadBytes,
  downloadText,
  serializePackage,
} from '../../lib/exportImport'
import {
  actor2dBundleFromPlayerApp,
  actor2dExportFilename,
  isActor2dPlayerApp,
} from '../../lib/actor2d/install.ts'
import { serializeActor2dBundle } from '../../lib/actor2d/package.ts'
import { isVoxelWorldApp } from '../../lib/voxel/identity.ts'
import { readVoxelWorldPackage } from '../../lib/voxel/install.ts'
import { shareBinaryFile, shareOutbound, shareTextFile } from '../../lib/shareOutbound'
import { clearListPreviews } from '../../lib/listPreview'
import {
  archiveApps,
  filterActiveApps,
  filterArchivedApps,
  filterLauncherApps,
  listCategoryNames,
  normalizeCategoryName,
  purgeArchivedApps,
  rememberCategory,
  restoreApps,
  revealAppOnLauncher,
  setAppCategory,
  setAppIcon,
} from '../../lib/libraryOrg'
import {
  listFavoriteAppIds,
  subscribeFavoriteAppIds,
  toggleFavoriteAppId,
} from '../../lib/library/favoriteApps.ts'
import {
  loadAdvancedInspect,
  subscribeAdvancedInspect,
  type AdvancedInspectTab,
} from '../../lib/library/advancedInspect.ts'
import {
  loadCategoryChipsOpen,
  saveCategoryChipsOpen,
} from '../../lib/library/categoryChips.ts'
import { isHomeCustomizeAvailable } from '../../lib/homeCustomize/available.ts'
import {
  endHomeCustomize,
  requestHomeCustomize,
} from '../../lib/homeCustomize/session.ts'
import {
  clearPendingHomeManageSheetAppId,
  enterHomeManage,
  exitHomeManage,
  readHomeManage,
  readPendingHomeManageSheetAppId,
  subscribeHomeManage,
} from '../../lib/library/homeManage.ts'
import {
  buildOrganizeAppActionSheetItems,
  type AppsManageSheetLabels,
} from '../../lib/library/appsManageSheet.ts'
import type { AppsActionSheetId } from '../../lib/appsActionItems.ts'
import { usePackApkAvailable } from '../../lib/player/packApk.ts'
import { shouldOfferPackLightAppApk } from '../../lib/player/eligibility.ts'
import { shouldOfferExportStaticPwa } from '../../lib/webPwa/eligibility.ts'
import { pickAndImportWebPwaBackup } from '../../lib/webPwa/importBackup.ts'
import { resolveCreatePrompt } from '../../lib/studio/createPrompt.ts'
import { requestPinAppShortcut } from '../../lib/shortcuts'
import { isTrialApp } from '../../lib/officialTemplates/index.ts'
import { useT } from '../../lib/i18n/react'
import type { LibraryPane } from '../../lib/navHistory'
import type { SettingsPage } from '../../lib/settingsNav'
import type { AppIcon, PocketApp } from '../../types'
import '../../styles/library-apps-done.css'

export type HomeManageSessionApi = {
  showArchived: boolean
  selectMode: boolean
  selectedIds: Set<string>
  categoryChipsOpen: boolean
  categoryFilter: string
  setCategoryFilter: (v: string) => void
  categoryNames: string[]
  gridApps: PocketApp[]
  activeAppsCount: number
  openSheet: (appId: string) => void
  closeSheet: () => void
  sheetOpen: boolean
  /** False while the opening finger is still down, so the grid does not jump. */
  showChrome: boolean
  toggleSelected: (id: string) => void
  enterSelect: (id: string) => void
  exitSelectMode: () => void
  chrome: ReactNode
  overlays: ReactNode
  batchBar: ReactNode
  categoryChips: ReactNode
}

const HomeManageCtx = createContext<HomeManageSessionApi | null>(null)

export function useHomeManageSession(): HomeManageSessionApi | null {
  return useContext(HomeManageCtx)
}

type Props = {
  apps: PocketApp[]
  draft?: { id: string; name: string; icon?: PocketApp['icon'] } | null
  hasKey: boolean
  onRefresh: () => Promise<void>
  onOpen: (id: string, actionId?: string) => void
  onEditApp?: (app: PocketApp) => void
  onGoSettings: (page?: SettingsPage) => void
  onOpenSpeechSettings?: () => void
  onOpenLibraryPane?: (pane: LibraryPane) => void
  onOpenLibraryPermissionApp?: (appId: string) => void
  onCastToDisplay?: (app: PocketApp) => void
  children: (api: HomeManageSessionApi) => ReactNode
}

function withQuickActionRows<T extends { id: string }>(
  items: T[],
  app: PocketApp,
  onOpen: (id: string, actionId?: string) => void,
): Array<T | { id: string; label: string; group: string; onClick: () => void }> {
  const actions = app.quickActions ?? []
  if (!actions.length) return items
  const rows = actions.map((action) => ({
    id: `qa-${action.id}`,
    label: action.label,
    group: 'use',
    onClick: () => onOpen(app.id, action.id),
  }))
  const at = items.findIndex((item) => item.id === 'edit')
  const index = at >= 0 ? at + 1 : 0
  return [...items.slice(0, index), ...rows, ...items.slice(index)]
}

function bytesToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

export function HomeManageSession({
  apps,
  draft = null,
  hasKey,
  onRefresh,
  onOpen,
  onEditApp,
  onGoSettings,
  onOpenSpeechSettings,
  onOpenLibraryPane,
  onOpenLibraryPermissionApp,
  onCastToDisplay,
  children,
}: Props) {
  const t = useT()
  const packApkReady = usePackApkAvailable()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [categoryChipsOpen, setCategoryChipsOpen] = useState(() =>
    loadCategoryChipsOpen(),
  )
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [actionAppId, setActionAppId] = useState<string | null>(null)
  const [deferChrome, setDeferChrome] = useState(false)
  const closeSheet = useCallback(() => {
    clearPendingHomeManageSheetAppId()
    setActionAppId(null)
  }, [])
  const homeManageOn = useSyncExternalStore(
    subscribeHomeManage,
    readHomeManage,
    () => false,
  )
  // The customization conversation belongs to manage mode; the sheet itself
  // ends it when home goes away.
  useEffect(() => {
    if (!homeManageOn) endHomeCustomize('home')
  }, [homeManageOn])

  useLayoutEffect(() => {
    const apply = () => {
      const id = readPendingHomeManageSheetAppId()
      if (!id) return
      clearPendingHomeManageSheetAppId()
      setSelectMode(false)
      setSelectedIds(new Set())
      setActionAppId(id)
      setDeferChrome(true)
    }
    apply()
    return subscribeHomeManage(apply)
  }, [])
  useEffect(() => {
    if (!deferChrome) return
    let timer = 0
    const release = () => {
      if (timer) return
      // After the click that follows pointerup, so the grid does not jump first.
      timer = window.setTimeout(() => setDeferChrome(false), 0)
    }
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
    }
  }, [deferChrome])
  const wasManagingRef = useRef(false)
  useLayoutEffect(() => {
    if (homeManageOn) {
      wasManagingRef.current = true
      return
    }
    if (!wasManagingRef.current) return
    wasManagingRef.current = false
    setActionAppId(null)
    setSelectMode(false)
    setSelectedIds(new Set())
    setDeferChrome(false)
  }, [homeManageOn])
  const [shareScopeAppId, setShareScopeAppId] = useState<string | null>(null)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [iconPickerId, setIconPickerId] = useState<string | null>(null)
  const [purgeIds, setPurgeIds] = useState<string[] | null>(null)
  const [categoryTargetIds, setCategoryTargetIds] = useState<string[] | null>(
    null,
  )
  const [categoryDraft, setCategoryDraft] = useState('')
  const [repositionApp, setRepositionApp] = useState<PocketApp | null>(null)
  const [packTarget, setPackTarget] = useState<PocketApp | null>(null)
  const [exportWebTarget, setExportWebTarget] = useState<PocketApp | null>(null)
  const [createPromptApp, setCreatePromptApp] = useState<PocketApp | null>(null)
  const [repairApp, setRepairApp] = useState<PocketApp | null>(null)
  const [advancedInspect, setAdvancedInspect] = useState(() =>
    loadAdvancedInspect(),
  )
  const favoriteIds = useSyncExternalStore(
    subscribeFavoriteAppIds,
    listFavoriteAppIds,
    listFavoriteAppIds,
  )

  useEffect(() => {
    setAdvancedInspect(loadAdvancedInspect())
    return subscribeAdvancedInspect(() => {
      setAdvancedInspect(loadAdvancedInspect())
    })
  }, [])

  const mineApps = useMemo(() => apps.filter((a) => !isTrialApp(a)), [apps])
  const archivedApps = useMemo(() => filterArchivedApps(mineApps), [mineApps])
  const activeApps = useMemo(
    () => filterLauncherApps(filterActiveApps(mineApps)),
    [mineApps],
  )
  const categoryNames = useMemo(() => listCategoryNames(mineApps), [mineApps])
  const shelfApps = showArchived ? archivedApps : activeApps
  const gridApps = useMemo(() => {
    if (showArchived || categoryFilter === 'all') return shelfApps
    if (categoryFilter === 'uncategorized') {
      return shelfApps.filter((a) => !normalizeCategoryName(a.category))
    }
    return shelfApps.filter(
      (a) => normalizeCategoryName(a.category) === categoryFilter,
    )
  }, [shelfApps, showArchived, categoryFilter])

  const clearSelection = () => setSelectedIds(new Set())
  const exitSelectMode = () => {
    setSelectMode(false)
    clearSelection()
    setActionAppId(null)
  }
  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const enterSelect = (id: string) => {
    closeSheet()
    setSelectMode(true)
    setSelectedIds(new Set([id]))
  }
  const openSheet = (appId: string) => {
    if (selectMode) {
      toggleSelected(appId)
      return
    }
    setActionAppId(appId)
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
          ? t(asDelete ? 'library.toast.removed' : 'library.toast.archived', {
              count: n,
            })
          : t(asDelete ? 'library.toast.removeNone' : 'library.toast.archiveNone'),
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

  const exportApp = async (listed: PocketApp, mode: 'file' | 'clipboard') => {
    if (PERSONAL_WEB) return
    try {
      const app = await getApp(listed.id)
      if (!app) throw new Error(t('errors.home.appNotFound'))
      if (isVoxelWorldApp(app)) {
        const bytes = await readVoxelWorldPackage(app)
        const filename = `${(app.name || 'voxel-world').replace(/[/\\]/g, '_')}.pvox`
        downloadBytes(
          filename,
          bytesToArrayBuffer(bytes),
          'application/vnd.sepzok-voxel',
        )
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

  const runAppsAction = useCallback(
    (app: PocketApp, id: AppsActionSheetId) => {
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
          setActionAppId(null)
          setRepositionApp(app)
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
          if (!shouldOfferPackLightAppApk(app) || !packApkReady) {
            setError(t('library.apps.packApk.unavailable'))
            break
          }
          setPackTarget(app)
          break
        case 'exportWeb':
          if (!shouldOfferExportStaticPwa(app)) {
            setError(t('library.apps.exportWeb.failed'))
            break
          }
          setExportWebTarget(app)
          break
        case 'importBackup':
          void (async () => {
            try {
              const result = await pickAndImportWebPwaBackup(app.id)
              if (!result) return
              setMessage(
                t('library.apps.importBackup.done', {
                  name: app.name,
                  count: result.keyCount,
                }),
              )
            } catch (err) {
              setError(
                recordAndSoftMessage(err, {
                  kind: 'host',
                  tags: ['import-backup'],
                }),
              )
            }
          })()
          break
        case 'castDisplay':
          onCastToDisplay?.(app)
          break
        case 'officialRepair':
          void (async () => {
            try {
              const full = await getApp(app.id)
              if (!full) {
                setError(t('errors.home.appNotFound'))
                return
              }
              setRepairApp(full)
            } catch (err) {
              setError(
                recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }),
              )
            }
          })()
          break
        case 'reportApp':
          void (async () => {
            try {
              const full = await getApp(app.id)
              if (!full) {
                setError(t('errors.home.appNotFound'))
                return
              }
              requestOpenAppReport({ app: full, surface: 'library' })
            } catch (err) {
              setError(
                recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }),
              )
            }
          })()
          break
        case 'createPrompt':
          if (resolveCreatePrompt(app)) setCreatePromptApp(app)
          break
      }
      setActionAppId(null)
    },
    [
      onOpen,
      onEditApp,
      onCastToDisplay,
      packApkReady,
      t,
    ],
  )

  const actionApp = actionAppId
    ? (apps.find((a) => a.id === actionAppId) ?? null)
    : null

  const sheetLabels: AppsManageSheetLabels = useMemo(
    () => ({
      open: t('library.apps.open'),
      edit: t('chrome.apps.edit'),
      delete: t('chrome.apps.delete'),
      category: t('library.apps.action.setCategory'),
      favorite: actionApp && favoriteIds.includes(actionApp.id)
        ? t('chrome.home.favoriteRemove')
        : t('chrome.home.favoriteAdd'),
      shareMine: actionApp ? (shareToMineMenuLabel(actionApp, t) ?? '') : '',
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
      permissions: t('library.apps.action.permissions'),
      inspectCode: t('library.apps.action.inspectCode'),
      inspectData: t('library.apps.action.inspectData'),
      groupUse: t('library.apps.group.use'),
      groupLook: t('library.apps.group.look'),
      groupOrganize: t('library.apps.group.organize'),
      groupShare: t('library.apps.group.share'),
      groupFeedback: t('library.apps.group.feedback'),
      groupInspect: t('library.apps.group.inspect'),
      groupDanger: t('library.apps.group.danger'),
    }),
    [t, actionApp, favoriteIds],
  )

  const idleManageSheetEntry =
    actionApp && !showArchived && !homeManageOn
      ? [
          {
            id: 'enter-home-manage',
            label: t('chrome.dock.manageApps'),
            group: 'organize',
            groupLabel: t('library.apps.group.organize'),
            onClick: () => {
              setActionAppId(null)
              enterHomeManage()
            },
          },
        ]
      : []

  const actionSheetItems =
    actionApp && !showArchived
      ? [
          ...idleManageSheetEntry,
          ...withQuickActionRows(
          buildOrganizeAppActionSheetItems({
          app: actionApp,
          labels: sheetLabels,
          canCastDisplay: Boolean(onCastToDisplay),
          packApkReady,
          allowReposition: true,
          advancedInspect,
          onPermissions: () => {
            onOpenLibraryPermissionApp?.(actionApp.id)
            setActionAppId(null)
          },
          onInspect: (_tab: AdvancedInspectTab) => {
            onOpenLibraryPane?.('inspect-pick')
            setActionAppId(null)
          },
          run: (id) => runAppsAction(actionApp, id),
        }),
          actionApp,
          onOpen,
        ),
        ]
      : actionApp && showArchived
        ? [
            {
              id: 'restore',
              label: t('library.apps.action.restore'),
              onClick: () => {
                void doRestore([actionApp.id])
                setActionAppId(null)
              },
            },
            {
              id: 'purge',
              label: t('library.apps.action.purge'),
              danger: true,
              onClick: () => {
                setPurgeIds([actionApp.id])
                setActionAppId(null)
              },
            },
          ]
        : []

  const mobileHome = isHostUiMobile()
  const assistantAvailable = isHomeCustomizeAvailable()
  const shelfSelectCount = showArchived
    ? archivedApps.length
    : activeApps.length

  const enterMultiSelect = () => {
    setSelectMode(true)
    setSelectedIds(new Set())
  }

  const toggleCategoryChips = () => {
    const next = !categoryChipsOpen
    if (!next && showArchived) {
      setShowArchived(false)
      setCategoryFilter('all')
      exitSelectMode()
    }
    saveCategoryChipsOpen(next)
    setCategoryChipsOpen(next)
  }

  const openOrganizeAssistant = () => {
    requestHomeCustomize({ surface: 'home' })
  }

  const selectCategoryChip = (next: string) => {
    if (next === 'archived') {
      setShowArchived(true)
      setCategoryFilter('archived')
      exitSelectMode()
      return
    }
    if (showArchived) exitSelectMode()
    setShowArchived(false)
    setCategoryFilter(next)
  }

  const chrome = (
    <div className="home-manage-chrome" data-testid="home-manage-chrome">
      {!selectMode ? (
        <p className="home-manage-hint" data-testid="home-manage-hint">
          {t('library.apps.manage.tapIcon')}
        </p>
      ) : null}
      <div className="library-apps-done">
        <button
          type="button"
          className="library-apps-done-btn home-manage-text-btn"
          data-testid="home-manage-done"
          onClick={() => exitHomeManage()}
        >
          {t('library.apps.done')}
        </button>
      </div>
      <div className="home-manage-chrome-actions">
        {selectMode ? (
          <button
            type="button"
            className="home-manage-text-btn"
            data-testid="home-manage-cancel-select"
            aria-pressed
            onClick={() => exitSelectMode()}
          >
            {t('library.apps.cancelSelect')}
          </button>
        ) : shelfSelectCount > 0 ? (
          <button
            type="button"
            className="home-manage-text-btn"
            data-testid="home-manage-multi-select"
            disabled={busy}
            onClick={enterMultiSelect}
          >
            {t('library.apps.multiSelect')}
          </button>
        ) : null}
        <button
          type="button"
          className={`home-manage-text-btn${categoryChipsOpen ? ' is-on' : ''}`}
          data-testid="home-manage-toggle-categories"
          aria-pressed={categoryChipsOpen}
          aria-label={
            categoryChipsOpen
              ? t('library.toolbar.hideCategories')
              : t('library.toolbar.showCategories')
          }
          disabled={busy}
          onClick={toggleCategoryChips}
        >
          {t('library.toolbar.categories')}
        </button>
        {!mobileHome && assistantAvailable ? (
          <button
            type="button"
            className="home-manage-text-btn"
            data-testid="home-manage-organize"
            disabled={busy}
            onClick={openOrganizeAssistant}
          >
            {t('library.toolbar.assistant')}
          </button>
        ) : null}
      </div>
    </div>
  )

  const categoryChips = categoryChipsOpen ? (
      <div
        className="library-category-chips home-manage-category-chips"
        role="tablist"
        aria-label={t('library.category.aria')}
      >
        <button
          type="button"
          role="tab"
          aria-selected={!showArchived && categoryFilter === 'all'}
          className={`library-category-chip${!showArchived && categoryFilter === 'all' ? ' active' : ''}`}
          onClick={() => selectCategoryChip('all')}
        >
          {t('library.category.all')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!showArchived && categoryFilter === 'uncategorized'}
          className={`library-category-chip${!showArchived && categoryFilter === 'uncategorized' ? ' active' : ''}`}
          onClick={() => selectCategoryChip('uncategorized')}
        >
          {t('library.category.uncategorized')}
        </button>
        {categoryNames.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            title={name}
            aria-selected={!showArchived && categoryFilter === name}
            className={`library-category-chip${!showArchived && categoryFilter === name ? ' active' : ''}`}
            onClick={() => selectCategoryChip(name)}
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={showArchived}
          className={`library-category-chip${showArchived ? ' active' : ''}`}
          data-testid="home-manage-archived-chip"
          onClick={() => selectCategoryChip('archived')}
        >
          {t('library.apps.archivedTitle')}
        </button>
      </div>
    ) : null

  const batchBar =
    selectMode && showArchived ? (
      <ArchivedSelectionBar selectedIds={selectedIds} onRestore={doRestore} onPurge={setPurgeIds} />
    ) : selectMode && selectedIds.size > 0 ? (
      <div className="library-batch-bar home-manage-batch-bar">
        <span>{t('library.batch.selected', { count: selectedIds.size })}</span>
        <Button
          size="sm"
          onClick={() => {
            setCategoryTargetIds([...selectedIds])
            setCategoryDraft('')
          }}
        >
          {t('library.apps.action.setCategory')}
        </Button>
        <Button size="sm" onClick={() => void doArchive([...selectedIds])}>
          {t('library.apps.action.archive')}
        </Button>
        <Button
          size="sm"
          onClick={() => void doClearListPreview([...selectedIds])}
        >
          {t('library.apps.action.clearListPreview')}
        </Button>
      </div>
    ) : null

  const overlays = (
    <>
      <HostToast message={message} onDismiss={() => setMessage('')} />
      <HostToast
        message={error}
        tone="error"
        onDismiss={() => setError('')}
      />
      {repositionApp ? (
        <IconRepositionOverlay
          app={repositionApp}
          apps={activeApps}
          draft={draft}
          onClose={() => setRepositionApp(null)}
        />
      ) : null}
      <PackLightAppApkModal
        app={packTarget}
        onClose={() => setPackTarget(null)}
        onError={(msg) => setError(msg)}
        onDelivered={() => void onRefresh()}
        onInstalled={() => void onRefresh()}
      />
      <ExportStaticPwaModal
        app={exportWebTarget}
        onClose={() => setExportWebTarget(null)}
        onError={(msg) => setError(msg)}
        onDone={(msg) => setMessage(msg)}
      />
      {shareScopeAppId && apps.find((a) => a.id === shareScopeAppId) ? (
        <MineShareScopeModal
          app={apps.find((a) => a.id === shareScopeAppId)!}
          onClose={() => setShareScopeAppId(null)}
        />
      ) : null}
      {renameId ? (
        <Modal
          title={t('library.rename.title')}
          busy={busy}
          confirmLabel={t('library.rename.save')}
          onCancel={() => setRenameId(null)}
          onConfirm={() => void doRename()}
        >
          <Field label={t('library.rename.fieldName')}>
            <TextInput
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              autoFocus
              aria-label={t('library.rename.ariaName')}
            />
          </Field>
        </Modal>
      ) : null}
      {iconPickerId ? (
        <AppIconPickerModal
          current={apps.find((app) => app.id === iconPickerId)?.icon}
          busy={busy}
          onCancel={() => setIconPickerId(null)}
          onPick={(icon) => void doSetIcon(icon)}
        />
      ) : null}
      {purgeIds ? (
        <Modal
          title={t('library.purge.title')}
          busy={busy}
          confirmLabel={t('library.purge.confirm')}
          danger
          onCancel={() => setPurgeIds(null)}
          onConfirm={() => void doPurge()}
        >
          <p>{t('library.purge.body', { count: purgeIds.length })}</p>
        </Modal>
      ) : null}
      {categoryTargetIds ? (
        <Modal
          title={t('library.category.modalTitle')}
          busy={busy}
          confirmLabel={t('library.category.modalSave')}
          onCancel={() => {
            setCategoryTargetIds(null)
            setCategoryDraft('')
          }}
          onConfirm={() => void doSetCategory()}
        >
          <Field label={t('library.category.fieldLabel')}>
            <TextInput
              value={categoryDraft}
              onChange={(e) => setCategoryDraft(e.target.value)}
              placeholder={t('library.category.placeholder')}
              autoFocus
              aria-label={t('library.category.ariaName')}
            />
          </Field>
        </Modal>
      ) : null}
      {createPromptApp && resolveCreatePrompt(createPromptApp) ? (
        <Modal
          title={t('library.createPrompt.title')}
          confirmLabel={t('library.createPrompt.copy')}
          cancelLabel={t('library.createPrompt.close')}
          onCancel={() => setCreatePromptApp(null)}
          onConfirm={() => {
            void (async () => {
              const prompt = resolveCreatePrompt(createPromptApp)
              if (!prompt) return
              try {
                await copyToClipboard(prompt)
                setMessage(t('library.toast.createPromptCopied'))
                setCreatePromptApp(null)
              } catch (err) {
                setError(
                  recordAndSoftMessage(err, { kind: 'host', tags: ['library'] }),
                )
              }
            })()
          }}
          actions={
            <Button
              variant="ghost"
              onClick={() => {
                void (async () => {
                  const prompt = resolveCreatePrompt(createPromptApp)
                  if (!prompt) return
                  try {
                    await shareOutbound({
                      text: prompt,
                      title: t('library.toast.shareTitle', {
                        name: createPromptApp.name,
                      }),
                    })
                  } catch (err) {
                    setError(
                      recordAndSoftMessage(err, {
                        kind: 'host',
                        tags: ['library'],
                      }),
                    )
                  }
                })()
              }}
            >
              {t('library.createPrompt.share')}
            </Button>
          }
        >
          <p className="library-create-prompt">
            {resolveCreatePrompt(createPromptApp)}
          </p>
        </Modal>
      ) : null}
      {actionApp && !selectMode ? (
        <ActionSheet
          title={actionApp.name}
          items={actionSheetItems.filter((item) => personalActionAllowed(item.id))}
          lockUntilPointerUp
          onClose={closeSheet}
        />
      ) : null}
      <HomeCustomizeSheet
        surface="home"
        hasKey={hasKey}
        apps={apps}
        onGoSettings={onGoSettings}
        onOpenSpeechSettings={onOpenSpeechSettings}
        onApplied={onRefresh}
      />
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
    </>
  )

  const api: HomeManageSessionApi = {
    showArchived,
    selectMode,
    selectedIds,
    categoryChipsOpen,
    categoryFilter,
    setCategoryFilter,
    categoryNames,
    gridApps,
    activeAppsCount: activeApps.length,
    openSheet,
    closeSheet,
    sheetOpen: actionAppId != null,
    showChrome: !deferChrome,
    toggleSelected,
    enterSelect,
    exitSelectMode,
    chrome,
    overlays,
    batchBar,
    categoryChips,
  }

  return (
    <HomeManageCtx.Provider value={api}>
      {children(api)}
    </HomeManageCtx.Provider>
  )
}
