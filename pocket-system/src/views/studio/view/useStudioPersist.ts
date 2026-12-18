import { useCallback, useRef, useState } from 'react'
import { createPlanActionFlagPatch, type IdeaAppAction } from '../../../lib/createGuide/ideaAppActions.ts'
import {
  applyCreatePlanOnApp,
  applyCreatePlanUpdate,
  hasUsableCreatePlan,
  keepCreateExecuteOnApp,
} from '../../../lib/studio/createPlan.ts'
import { stampPlanFilesOnApp } from '../../../lib/studio/planSync.ts'
import {
  resolveCreatePersistDocument,
  shouldWriteCreatePersist,
  snapshotCreateDraft,
} from '../../../lib/studio/createSave.ts'
import {
  hydrateCreateDraft,
  type CreateDraftSnapshot,
} from '../../../lib/studio/createBrief.ts'
import { createImHint, shouldAppendCreateHint } from '../../../lib/studio/createImTurns.ts'
import { captureLiveAppVersion } from '../../../lib/appVersionHost.ts'
import { hashAppCodeFiles } from '../../../lib/appVersions.ts'
import { putApp } from '../../../lib/db'
import { withRevealedOnLauncher } from '../../../lib/libraryOrg'
import { withNamedForLauncher } from '../../../lib/agent/tools/firstWriteReveal.ts'
import { stampCreateDiscussionPersist } from '../../../lib/lazyCreate'
import { ensureAppCommitted, isStillEphemeralPending } from '../../../lib/lazyCreate'
import { isStudioAgentNativeAvailable } from '../../../lib/studioAgentNative'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter'
import {
  appendMessageToApp,
  enqueuePersistChain,
  markMessageActionTaken,
  patchAppIcon,
  patchAppName,
  replaceMessageInApp,
  preferLiveStudioSnapshot,
} from '../../../lib/studioPersist'
import { applyToolEndToApp } from '../../../lib/chatMessageGroups'
import { normalizeColorScheme, normalizeThemeColor } from '../../../lib/statusBarTheme'
import type { AppIcon, ChatMessage, PocketApp } from '../../../types'

export function useStudioPersist({
  app,
  onAppChange,
  pendingCreate,
  onPendingCreateCommitStart,
  onPendingCreateCommitted,
  onAppsRefresh,
  createDraftRef,
}: {
  app: PocketApp
  onAppChange: (app: PocketApp) => void
  pendingCreate: boolean
  onPendingCreateCommitStart?: (app: PocketApp) => void
  onPendingCreateCommitted?: (app: PocketApp) => void
  onAppsRefresh?: (opts?: { urgent?: boolean }) => void | Promise<void>
  createDraftRef: { current: CreateDraftSnapshot }
}) {
  const lastPersistedDraftRef = useRef<CreateDraftSnapshot | null>(
    app.createPending === true || app.createDraft
      ? hydrateCreateDraft(app.createDraft)
      : null,
  )
  const lastPersistedFilesRef = useRef<Record<string, string>>(app.files || {})
  const lastCodePersistRef = useRef({
    files: app.files || {},
    createPlan: app.createPlan,
    appSpec: app.appSpec,
  })

  const [createSaveBusy, setCreateSaveBusy] = useState(false)
  const [createSaveFailed, setCreateSaveFailed] = useState(false)
  const [createSaveAppId, setCreateSaveAppId] = useState(app.id)
  if (createSaveAppId !== app.id) {
    setCreateSaveAppId(app.id)
    setCreateSaveBusy(false)
    setCreateSaveFailed(false)
  }

  const appRef = useRef(app)

  const liveCreatePlanRef = useRef(app.createPlan)
  liveCreatePlanRef.current = app.createPlan
  const persistChain = useRef(Promise.resolve())
  const dismissPendingAskRef = useRef<() => Promise<void>>(async () => {})

  const nameDraftRef = useRef(app.name)
  const setNameDraftRef = useRef<(name: string) => void>(() => {})
  const setNameDraft = (name: string) => {
    setNameDraftRef.current(name)
  }
  const ideaActionCatalogRef = useRef<IdeaAppAction[]>([])

  /** Once first send commits, never treat session as ephemeral again (prop may lag). */
  const committedRef = useRef(false)
  const pendingCreatePropRef = useRef(pendingCreate)
  const pendingAppIdRef = useRef(app.id)
  if (pendingAppIdRef.current !== app.id) {
    pendingAppIdRef.current = app.id
    committedRef.current = false
    pendingCreatePropRef.current = pendingCreate
  } else if (!committedRef.current) {
    pendingCreatePropRef.current = pendingCreate
  }

  const isEphemeral = () =>
    isStillEphemeralPending({
      pendingProp: pendingCreatePropRef.current,
      committed: committedRef.current,
    })

  const persist = useCallback(
    async (next: PocketApp, opts?: { force?: boolean; preserveDiskFiles?: boolean }) => {
      // Callers often assign `appRef = await persist(...)`. Merge the live plan
      // first so a meta-only next cannot wipe createPlan / drop plans/*.md twins.
      const stamped = stampPlanFilesOnApp(
        keepCreateExecuteOnApp(appRef.current, {
          ...preferLiveStudioSnapshot(appRef.current, next),
          updatedAt: Date.now(),
        }),
      )
      const write = shouldWriteCreatePersist({
        force: opts?.force,
        createPending: stamped.createPending,
        messages: stamped.messages,
      })
      if (isEphemeral() && !write) {
        appRef.current = stamped
        onAppChange(stamped)
        return stamped
      }
      const toWrite = stampPlanFilesOnApp(
        resolveCreatePersistDocument({
          stamped,
          draft: createDraftRef.current,
          ephemeral: isEphemeral(),
          stamp: stampCreateDiscussionPersist,
        }),
      )
      // Disk meta-only write must not wipe in-memory files — create preview
      // occupancy keys off hasPreviewableCreateLayout(app.files).
      appRef.current = toWrite
      onAppChange(toWrite)
      setCreateSaveBusy(true)
      setCreateSaveFailed(false)
      // The store numbers a name another app already holds (「记账」→「记账 2」).
      let storedName = toWrite.name
      try {
        // On installed Android the native agent owns durable bodies. Any Studio
        // persist must stay meta-first + selective flush — including call sites
        // that omit preserveDiskFiles (send / ask / catch).
        const preserveDiskFiles =
          Boolean(opts?.preserveDiskFiles) || isStudioAgentNativeAvailable()
        if (preserveDiskFiles) {
          const { putAppPreserveDiskFiles, writeAppFiles, reloadAppFiles } =
            await import('../../../lib/db.ts')
          const { isPlanDocPath } = await import(
            '../../../lib/studio/planFiles.ts'
          )
          const { codeBodiesToFlushOntoDisk } = await import(
            '../../../lib/agent/dirtyWorkspace.ts'
          )
          storedName = (
            await putAppPreserveDiskFiles({ ...toWrite, files: {} })
          ).name
          const stampedFiles = toWrite.files || {}
          const disk =
            toWrite.id && Object.keys(stampedFiles).length > 0
              ? await reloadAppFiles(toWrite.id)
              : {}
          const toFlush: Record<string, string> = {
            ...codeBodiesToFlushOntoDisk(disk, stampedFiles),
          }
          for (const [path, body] of Object.entries(stampedFiles)) {
            if (isPlanDocPath(path) && typeof body === 'string') {
              toFlush[path] = body
            }
          }
          if (toWrite.id && Object.keys(toFlush).length > 0) {
            await writeAppFiles(toWrite.id, toFlush)
          }
        } else {
          try {
            await captureLiveAppVersion({
              previous: {
                ...appRef.current,
                files: lastCodePersistRef.current.files,
                createPlan: lastCodePersistRef.current.createPlan,
                appSpec: lastCodePersistRef.current.appSpec,
              },
              nextFiles: toWrite.files || {},
            })
          } catch {
            /* sidecar optional when durable tree is not ready */
          }
          storedName = (await putApp(toWrite)).name
        }
        lastPersistedFilesRef.current = toWrite.files || {}
        if (
          hashAppCodeFiles(lastCodePersistRef.current.files) !==
          hashAppCodeFiles(toWrite.files || {})
        ) {
          lastCodePersistRef.current = {
            files: toWrite.files || {},
            createPlan: toWrite.createPlan,
            appSpec: toWrite.appSpec,
          }
        }
        lastPersistedDraftRef.current = snapshotCreateDraft(
          createDraftRef.current,
        )
        if (toWrite.binding?.envId && toWrite.binding.envId !== 'local') {
          try {
            const { writebackBoundEnvironment } = await import(
              '../../../lib/meshBridge.ts'
            )
            await writebackBoundEnvironment(toWrite)
          } catch (writebackErr) {
            console.warn(
              '[studio] env writeback',
              writebackErr instanceof Error
                ? writebackErr.message
                : writebackErr,
            )
          }
        }
        if (storedName === toWrite.name) return toWrite
        const kept = { ...toWrite, name: storedName }
        appRef.current = kept
        onAppChange(kept)
        return kept
      } catch (err) {
        setCreateSaveFailed(true)
        throw err
      } finally {
        setCreateSaveBusy(false)
      }
    },
    [onAppChange],
  )

  const persistLauncherReveal = useCallback(() => {
    persistChain.current = enqueuePersistChain(
      persistChain.current,
      async () => {
        const revealed = withRevealedOnLauncher(
          withNamedForLauncher(appRef.current),
        )
        appRef.current = revealed
        committedRef.current = true
        pendingCreatePropRef.current = false
        onAppChange(revealed)
        const storedApp =
          isStudioAgentNativeAvailable() || isEmptyStarterApp(revealed.files)
            ? await (
                await import('../../../lib/db.ts')
              ).putAppPreserveDiskFiles(revealed)
            : await putApp(revealed)
        // The store numbers a name another app already holds.
        const kept =
          storedApp.name === revealed.name
            ? revealed
            : { ...revealed, name: storedApp.name }
        if (kept !== revealed) {
          appRef.current = kept
          onAppChange(kept)
        }
        onPendingCreateCommitted?.(kept)
        // Disk is current — refresh home catalog now so returning home is instant.
        await onAppsRefresh?.({ urgent: true })
      },
    )
    return persistChain.current
  }, [onAppChange, onAppsRefresh, onPendingCreateCommitted])

  const saveCreateDiscussion = useCallback(() => {
    persistChain.current = enqueuePersistChain(
      persistChain.current,
      async () => {
        const named = patchAppName(appRef.current, nameDraftRef.current)
        appRef.current = named
        const stamped = await persist(named, { force: true })
        appRef.current = stamped
        setNameDraft(stamped.name)
      },
    )
    return persistChain.current
  }, [persist])

  const commitPendingIfNeeded = useCallback(
    async (next: PocketApp) => {
      const stamped = { ...next, updatedAt: Date.now() }
      const { didCommit, app: committed } = await ensureAppCommitted(stamped, {
        pending: isEphemeral() || stamped.createPending === true,
        putApp,
        onCommitStart: onPendingCreateCommitStart,
      })
      if (didCommit) {
        committedRef.current = true
        pendingCreatePropRef.current = false
        onPendingCreateCommitted?.(committed)
      }
      onAppChange(committed)
      return committed
    },
    [onAppChange, onPendingCreateCommitStart, onPendingCreateCommitted],
  )

  const appendTranscript = useCallback(
    (msg: ChatMessage) => {
      persistChain.current = enqueuePersistChain(
        persistChain.current,
        async () => {
          const next = appendMessageToApp(appRef.current, msg)
          // Sync before await so the next chain link sees the accumulated messages
          // even if React still holds a stale `app` prop.
          appRef.current = next
          onAppChange(next)
          const stamped = await persist(next)
          // Later turns (idea placeholder, etc.) may land while putApp runs.
          if (appRef.current.messages !== next.messages) {
            appRef.current = {
              ...appRef.current,
              updatedAt: Math.max(appRef.current.updatedAt, stamped.updatedAt),
            }
            onAppChange(appRef.current)
            return
          }
          appRef.current = stamped
          onAppChange(stamped)
        },
      )
      return persistChain.current
    },
    [onAppChange, persist],
  )

  const persistCreatePlan = (plan: PocketApp['createPlan']) => {
    const next = stampPlanFilesOnApp(applyCreatePlanOnApp(appRef.current, plan))
    appRef.current = next
    onAppChange(next)
    void persist(next)
    return next
  }

  const persistDraftActionFlags = (
    draft: {
      capabilityIds?: readonly string[] | null
      invokeActionKeys?: readonly string[] | null
    },
    mode: 'replace' | 'fill',
  ) => {
    const plan = appRef.current.createPlan
    if (!hasUsableCreatePlan(plan) || !plan) return
    const flags = createPlanActionFlagPatch({
      plan,
      capabilityIds: draft.capabilityIds,
      invokeActionKeys: draft.invokeActionKeys,
      catalog: ideaActionCatalogRef.current,
      mode,
    })
    if (!flags) return
    persistCreatePlan(applyCreatePlanUpdate(plan, flags))
  }

  const persistCreateHint = useCallback(
    (content: string, detail?: string) => {
      const soft = content.trim()
      if (!soft) return
      if (!shouldAppendCreateHint(appRef.current.messages, soft)) return
      void appendTranscript(
        createImHint(
          soft,
          detail && detail !== soft ? { detail } : undefined,
        ),
      )
    },
    [appendTranscript],
  )

  const replaceTranscript = useCallback(
    (
      messageId: string,
      patch: Partial<
        Pick<
          ChatMessage,
          'content' | 'detail' | 'choiceSnapshot' | 'choiceMode' | 'choiceSource'
        >
      >,
    ) => {
      persistChain.current = enqueuePersistChain(
        persistChain.current,
        async () => {
          const next = replaceMessageInApp(appRef.current, messageId, patch)
          if (next === appRef.current) return
          appRef.current = next
          onAppChange(next)
          const stamped = await persist(next)
          if (appRef.current.messages !== next.messages) {
            appRef.current = {
              ...appRef.current,
              updatedAt: Math.max(appRef.current.updatedAt, stamped.updatedAt),
            }
            onAppChange(appRef.current)
            return
          }
          appRef.current = stamped
          onAppChange(stamped)
        },
      )
      return persistChain.current
    },
    [onAppChange, persist],
  )

  const applyToolEndTranscript = useCallback(
    (msg: ChatMessage) => {
      persistChain.current = enqueuePersistChain(
        persistChain.current,
        async () => {
          const next = applyToolEndToApp(appRef.current, msg)
          appRef.current = next
          const stamped = await persist(next)
          appRef.current = stamped
        },
      )
      return persistChain.current
    },
    [persist],
  )

  const persistMessageAction = useCallback(
    (messageId: string, actionId: string) => {
      persistChain.current = enqueuePersistChain(
        persistChain.current,
        async () => {
          const next = markMessageActionTaken(
            appRef.current,
            messageId,
            actionId,
          )
          if (next === appRef.current) return
          appRef.current = next
          const stamped = await persist(next)
          appRef.current = stamped
        },
      )
      return persistChain.current
    },
    [persist],
  )

  /** Persist Agent/user rename through the same chain as transcript (avoids stale putApp). */
  const persistNameViaChain = useCallback(
    (name: string) => {
      persistChain.current = enqueuePersistChain(
        persistChain.current,
        async () => {
          if (appRef.current.nameIsAutomatic === false) return
          const next = patchAppName(appRef.current, name, 'agent')
          if (next === appRef.current) return
          appRef.current = next
          const stamped = await persist(next)
          appRef.current = stamped
        },
      )
      return persistChain.current
    },
    [persist],
  )

  const persistIconViaChain = useCallback(
    (icon: AppIcon | null) => {
      persistChain.current = enqueuePersistChain(
        persistChain.current,
        async () => {
          const next = patchAppIcon(appRef.current, icon)
          if (next === appRef.current) return
          appRef.current = next
          const stamped = await persist(next)
          appRef.current = stamped
        },
      )
      return persistChain.current
    },
    [persist],
  )

  const persistThemeViaChain = useCallback(
    (themeColor?: string, colorScheme?: 'light' | 'dark') => {
      const tc = normalizeThemeColor(themeColor)
      const cs = normalizeColorScheme(colorScheme)
      if (!tc && !cs) return persistChain.current
      persistChain.current = enqueuePersistChain(
        persistChain.current,
        async () => {
          const cur = appRef.current
          const next: PocketApp = {
            ...cur,
            ...(tc ? { themeColor: tc } : {}),
            ...(cs ? { colorScheme: cs } : {}),
            updatedAt: Date.now(),
          }
          if (
            next.themeColor === cur.themeColor &&
            next.colorScheme === cur.colorScheme
          ) {
            return
          }
          appRef.current = next
          const stamped = await persist(next)
          appRef.current = stamped
        },
      )
    return persistChain.current
  },
  [persist],
  )

  const persistTranscriptMessages = useCallback(
    (messages: ChatMessage[]) => {
      if (messages === appRef.current.messages) return
      const next = { ...appRef.current, messages, updatedAt: Date.now() }
      appRef.current = next
      onAppChange(next)
      persistChain.current = enqueuePersistChain(
        persistChain.current,
        async () => {
          const before = appRef.current
          const stamped = await persist(before)
          // Idea placeholder / later turns may land while putApp runs — do not
          // clobber newer in-memory messages with the older stamped doc.
          if (appRef.current.messages !== before.messages) {
            appRef.current = {
              ...appRef.current,
              updatedAt: Math.max(appRef.current.updatedAt, stamped.updatedAt),
            }
            onAppChange(appRef.current)
            return
          }
          appRef.current = stamped
          onAppChange(stamped)
        },
      )
    },
    [onAppChange, persist],
  )
  return {
    lastPersistedDraftRef,
    lastPersistedFilesRef,
    lastCodePersistRef,
    createSaveBusy,
    createSaveFailed,
    appRef,
    liveCreatePlanRef,
    persistChain,
    dismissPendingAskRef,
    nameDraftRef,
    setNameDraftRef,
    ideaActionCatalogRef,
    committedRef,
    persist,
    persistLauncherReveal,
    saveCreateDiscussion,
    commitPendingIfNeeded,
    appendTranscript,
    persistCreatePlan,
    persistDraftActionFlags,
    persistCreateHint,
    replaceTranscript,
    applyToolEndTranscript,
    persistMessageAction,
    persistNameViaChain,
    persistIconViaChain,
    persistThemeViaChain,
    persistTranscriptMessages,
  }
}
