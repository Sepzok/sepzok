import { useCallback, useEffect, useRef, useState } from 'react'
import { getApp, listApps } from '../lib/db'
import { installOrUpdateFromPackage } from '../lib/appsDedupe'
import {
  normalizePreferredOrientation,
  parsePackage,
} from '../lib/exportImport'
import { parseInstallableLightAppPackage } from '../lib/openApp/parse.ts'
import { assertExternalFileImportAllowed } from '../lib/fileImport/external.ts'
import {
  formatUserImportResultMessage,
  linkInstallForbiddenMessage,
} from '../lib/packageImportPolicy'
import {
  deliverOsShareToPort,
  listOsSharePortCandidates,
} from '../lib/scene/router'
import type { PortPayload } from '../lib/scene/types'
import {
  clearDisplayQuery,
  clearImportQuery,
  clearOpenQuery,
  readDisplayQuery,
  readImportQuery,
  readOpenQuery,
} from '../lib/packageLinks'
import { navigateToCastDisplay, setDisplayCastIntent } from '../lib/castBridge.ts'
import {
  armShareBrainstorm,
  composeAppFromShare,
} from '../lib/shareCompose'
import {
  classifySharePayload,
  clearShareQuery,
  consumeNativeSharePayload,
  listShareCandidates,
  readShareQuery,
  setPendingShareForApp,
  toLightAppSharePayload,
  type NativeSharePayload,
  type ShareCandidate,
} from '../lib/shareTarget'
import {
  ensureHostEntryForShortcutOpen,
  shortcutOpenHistoryModes,
  type PocketHistoryExtras,
} from '../lib/navHistory'
import { markShortcutLaunchSession } from '../lib/lastSession'
import { markOnboardingDone, setLastAppId } from '../lib/settings'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { reportShellDebug } from '../lib/diagnostics/shellDebug'
import type { AppPresentation } from '../lib/appSurface'
import type { PickedImage } from '../lib/pickImageFiles'
import type { AppView, PocketApp } from '../types'
import type { useT } from '../lib/i18n/react'

type Translate = ReturnType<typeof useT>

export function useShareRouting(opts: {
  navigateView: (
    next: AppView,
    mode?: 'push' | 'replace',
    extras?: PocketHistoryExtras,
  ) => void
  setActiveId: (id: string | null) => void
  setActiveApp: (app: PocketApp | null) => void
  attachPrimarySlot: (app: PocketApp, slotRef?: string) => void
  refreshApps: () => Promise<void>
  setAppPresentation: (next: AppPresentation) => void
  openStudio: (
    app: PocketApp,
    openOpts?: {
      openChat?: boolean
      seedDraft?: string
      seedImages?: PickedImage[]
      autoSubmit?: boolean
      skipGuidePick?: boolean
    },
  ) => void
  t: Translate
}) {
  const {
    navigateView,
    setActiveId,
    setActiveApp,
    attachPrimarySlot,
    refreshApps,
    setAppPresentation,
    openStudio,
    t,
  } = opts

  const [bootMessage, setBootMessage] = useState('')
  const [bootError, setBootError] = useState('')
  const [shareCandidates, setShareCandidates] = useState<ShareCandidate[] | null>(
    null,
  )
  const [pendingShareNative, setPendingShareNative] =
    useState<NativeSharePayload | null>(null)
  const importOnce = useRef(false)
  const openOnce = useRef(false)
  const displayOnce = useRef(false)
  const shareOnce = useRef(false)

  useEffect(() => {
    if (importOnce.current) return
    const source = readImportQuery()
    if (!source) return
    importOnce.current = true
    clearImportQuery()
    markOnboardingDone()
    setBootMessage('')
    setBootError(linkInstallForbiddenMessage())
    navigateView('library', 'replace')
  }, [navigateView])

  useEffect(() => {
    if (displayOnce.current) return
    const raw = readDisplayQuery()
    if (!raw) return
    displayOnce.current = true
    clearDisplayQuery()
    markOnboardingDone()
    setDisplayCastIntent({ path: 'cloud', code: raw })
    navigateToCastDisplay(navigateView, 'replace')
  }, [navigateView])

  useEffect(() => {
    if (openOnce.current) return
    const openId = readOpenQuery()
    if (!openId) return
    openOnce.current = true
    markShortcutLaunchSession()
    clearOpenQuery()
    markOnboardingDone()
    setBootError('')
    void (async () => {
      try {
        const app = await getApp(openId)
        if (!app) {
          setBootError(t('chrome.boot.openAppNotFound', { id: openId }))
          navigateView('library', 'replace')
          return
        }
        setLastAppId(openId)
        setActiveId(openId)
        setActiveApp(app)
        attachPrimarySlot(app)
        ensureHostEntryForShortcutOpen()
        const modes = shortcutOpenHistoryModes()
        setAppPresentation('workbench')
        navigateView('run', modes.underlayer, {
          presentation: 'workbench',
          appId: openId,
        })
        setAppPresentation('standalone')
        navigateView('run', modes.standalone, {
          presentation: 'standalone',
          appId: openId,
        })
        reportShellDebug({
          phase:
            normalizePreferredOrientation(app.preferredOrientation) ===
            'landscape'
              ? 'landscape_open'
              : 'open_standalone',
          appId: openId,
          tags: ['deep-link'],
          data: {
            preferredOrientation: app.preferredOrientation ?? 'any',
            via: 'open-query',
          },
        })
      } catch (err) {
        setBootError(
          recordAndSoftMessage(err, {
            kind: 'host',
            tags: ['boot', 'deep-link'],
          }),
        )
        navigateView('library', 'replace')
      }
    })()
  }, [navigateView, attachPrimarySlot, setActiveApp, setActiveId, setAppPresentation, t])

  const openComposeFromShare = useCallback(
    async (native: NativeSharePayload) => {
      setBootError('')
      setBootMessage(
        native.url
          ? t('prompts.share.boot.readingPage')
          : t('prompts.share.boot.preparingCompose'),
      )
      try {
        const { app, openBrainstorm } = await composeAppFromShare(native)
        await refreshApps()
        setBootMessage('')
        setPendingShareNative(null)
        setShareCandidates(null)
        setLastAppId(app.id)
        if (openBrainstorm) armShareBrainstorm(app.id)
        openStudio(app, {
          seedDraft: '',
          openChat: true,
          autoSubmit: false,
          skipGuidePick: true,
        })
      } catch (err) {
        setBootMessage('')
        setBootError(
          recordAndSoftMessage(err, {
            kind: 'share',
            tags: ['share', 'compose'],
          }),
        )
        navigateView('library', 'replace')
      }
    },
    [
      openStudio,
      refreshApps,
      t,
    ],
  )

  const openAppFromShare = useCallback(
    (appId: string, native: NativeSharePayload) => {
      setPendingShareForApp(appId, toLightAppSharePayload(native))
      setPendingShareNative(null)
      setShareCandidates(null)
      setBootMessage('')
      setBootError('')
      setLastAppId(appId)
      setActiveId(appId)
      navigateView('run', 'replace')
    },
    [navigateView, setActiveId],
  )

  const routeBusinessShare = useCallback(
    async (native: NativeSharePayload) => {
      const all = await listApps()
      const mime = native.mimeType || 'text/plain'
      const portCandidates = listOsSharePortCandidates(all, mime)
      if (portCandidates.length === 1) {
        const c = portCandidates[0]
        const light = toLightAppSharePayload(native)
        const payload: PortPayload = {
          type: 'sharePayload',
          mimeType: light.mimeType,
          text: light.text,
          url: light.url,
          image: light.image,
        }
        setPendingShareForApp(c.appId, light)
        await deliverOsShareToPort(c.appId, c.portId, payload)
        return
      }
      const candidates = listShareCandidates(all, mime)
      if (candidates.length === 1) {
        const only = candidates[0]
        if (only.kind === 'hostCompose') {
          await openComposeFromShare(native)
        } else {
          openAppFromShare(only.appId, native)
        }
        return
      }
      setPendingShareNative(native)
      setShareCandidates(candidates)
      setBootMessage('')
      navigateView('scene', 'replace')
    },
    [navigateView, openAppFromShare, openComposeFromShare],
  )

  useEffect(() => {
    if (shareOnce.current) return
    if (!readShareQuery()) return
    shareOnce.current = true
    clearShareQuery()
    const raw = consumeNativeSharePayload()
    if (!raw) {
      setBootError(t('prompts.share.boot.noPayload'))
      navigateView('library', 'replace')
      return
    }
    const classified = classifySharePayload(raw)
    markOnboardingDone()
    setBootError('')
    void (async () => {
      try {
        if (classified.kind === 'error') {
          throw new Error(classified.message)
        }
        if (classified.kind === 'import') {
          throw new Error(linkInstallForbiddenMessage())
        }
        if (classified.kind === 'package') {
          assertExternalFileImportAllowed()
          setBootMessage(t('prompts.share.boot.importingPackage'))
          const pkg = parseInstallableLightAppPackage(classified.raw, parsePackage)
          const { app, skipped } = await installOrUpdateFromPackage(pkg)
          await refreshApps()
          setBootMessage(formatUserImportResultMessage(app.name, skipped))
          setLastAppId(app.id)
          setActiveId(app.id)
          navigateView('run', 'replace')
          return
        }
        await routeBusinessShare(classified.payload)
      } catch (err) {
        setBootMessage('')
        setBootError(
          recordAndSoftMessage(err, {
            kind: 'share',
            tags: ['share', 'boot'],
          }),
        )
        navigateView('library', 'replace')
      }
    })()
  }, [navigateView, refreshApps, routeBusinessShare, setActiveId, t])

  return {
    bootMessage,
    setBootMessage,
    bootError,
    setBootError,
    shareCandidates,
    setShareCandidates,
    pendingShareNative,
    setPendingShareNative,
    openComposeFromShare,
    openAppFromShare,
  }
}
