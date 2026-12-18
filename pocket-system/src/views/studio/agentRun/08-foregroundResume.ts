import { completedAppName } from '../../../lib/agent/tools/firstWriteReveal.ts'
import { publishCompletedRun } from '../../../lib/studio/completedRunFiles.ts'
import { useEffect } from 'react'
import { mergeDiskAndLiveWorkingSet } from '../../../lib/agent/dirtyWorkspace.ts'
import { preferMergedRunFiles } from '../../../lib/studioPersist'
import { reloadAppFiles } from '../../../lib/db.ts'
import { reportShellDebug } from '../../../lib/diagnostics/shellDebug'
import { followStudioAgentNative, studioAgentStatus, subscribeStudioAgentNative } from '../../../lib/studioAgentNative'
import { applyNativeSnapshotAsk, applyStudioAgentEvent } from '../../../lib/studio/applyAgentEvent.ts'
import { clearStudioRunLease, readStudioRunLease } from '../../../lib/studioRunLease'
import { classifyForegroundRun, ownStudioLeaseNativeRunId, pendingContinueFromKilledLease, planNativeForegroundCatchup, shouldClearStudioRunLease } from '../../../lib/studioRunResume'
import { acquireTaskKeepAlive, releaseTaskKeepAlive, sweepOrphanTaskKeepAlive, syncTaskKeepAliveOnForeground } from '../../../lib/taskKeepAlive'
import { STUDIO_AGENT_FOREGROUND_KIND } from '../../../lib/studioAgentIds.assembled.ts'
import { studioKeepAliveUpdateMeta } from '../../../lib/studioKeepAliveNotify'
import { applyHostFeedbackAsk, hostAskNameCandidates, hostFeedbackAskLabels } from '../../../lib/studio/createLayout.ts'
import { hudBusyMainKey } from '../../../lib/studioHudPlain'
import { PHASE_PROGRESS_ANCHORS, softProgressPercent } from '../../../lib/studioWaitProgress'
import type { PocketApp } from '../../../types'

export function useStudioForeground(scope: any) {

  const {
    appRef,
    setPreviewEntry,
    previewReload,
    nativeFollowActiveRef,
    buildEventPorts,
    nativeRunIdRef,
    setAwaitingUser,
    setBusy,
    keepAliveRef,
    tr,
    setKeepAliveActive,
    abortRef,
    liveFilesRef,
    persist,
    setPreviewFiles,
    onAppChange,
    setHudPhase,
    busyRef,
    busyStartedAtRef,
    hostRef,
    app,
  } = scope

  useEffect(() => {
    sweepOrphanTaskKeepAlive()
    const applyForeground = async () => {
      if (document.hidden) return
      const lease = readStudioRunLease()
      const ownNativeId = ownStudioLeaseNativeRunId(lease, appRef.current.id)
      let nativeAlive = false
      if (ownNativeId && scope.studioBackend.available) {
        const st = studioAgentStatus(ownNativeId)
        nativeAlive = st?.phase === 'running' || st?.phase === 'awaiting_user'
        if (st?.entry || st?.name) {
          if (st.entry) setPreviewEntry(st.entry)
          previewReload.flush({
            appId: appRef.current.id,
            entry: st.entry || appRef.current.entry || 'index.html',
          })
        }
        const finished = st?.phase === 'done'
        if (finished && (nativeFollowActiveRef.current || busyStartedAtRef.current != null)) return
        const plan = planNativeForegroundCatchup({
          nativePhase: st?.phase,
          alreadyFollowing: nativeFollowActiveRef.current,
          lastAppliedSeq: lease.lastAppliedSeq ?? 0,
        })
        const startFollow =
          plan.startFollow && !nativeFollowActiveRef.current
        if (startFollow) nativeFollowActiveRef.current = true
        const ports = buildEventPorts()
        if (st && (st.liveAsk || st.pendingAsk)) {
          applyNativeSnapshotAsk(st, ports)
        }
        if (st?.phase === 'awaiting_user') {
          nativeRunIdRef.current = ownNativeId
          setAwaitingUser(true)
        }
        // The new follower replays its own history and owns terminal publication.
        if (plan.catchUp && !startFollow) {
          try {
            const snap = subscribeStudioAgentNative(
              ownNativeId,
              plan.afterSeq,
            )
            for (const ev of snap.events) {
              if (ev.type === 'done') continue
              applyStudioAgentEvent(ev, {
                ...ports,
                lastAppliedSeq: readStudioRunLease()?.lastAppliedSeq ?? 0,
              })
            }
            applyNativeSnapshotAsk(snap, {
              ...ports,
              lastAppliedSeq: readStudioRunLease()?.lastAppliedSeq ?? 0,
            })
          } catch {
            /* subscribe failed; follow may still attach */
          }
        }
        if (startFollow) {
          nativeRunIdRef.current = ownNativeId
          if (!finished) {
            setBusy(true)
            releaseTaskKeepAlive(keepAliveRef.current)
            keepAliveRef.current = acquireTaskKeepAlive(
              STUDIO_AGENT_FOREGROUND_KIND,
              studioKeepAliveUpdateMeta({
                awaitingUser: false,
                hudLine: tr(hudBusyMainKey('thinking', null)),
                waitEtaLabel: '',
                progressPercent: softProgressPercent(PHASE_PROGRESS_ANCHORS.thinking),
              }),
            )
            setKeepAliveActive(Boolean(keepAliveRef.current.token))
          }
          if (!abortRef.current || abortRef.current.signal.aborted) {
            abortRef.current = new AbortController()
          }
          const followSignal = abortRef.current.signal
          const followHandle = finished ? null : keepAliveRef.current
          const followAppId = appRef.current.id
          const stillOwnsRun = () =>
            !followSignal.aborted && appRef.current.id === followAppId &&
            ownStudioLeaseNativeRunId(readStudioRunLease(), followAppId) === ownNativeId
          void followStudioAgentNative({
            runId: ownNativeId,
            afterSeq: plan.afterSeq,
            appId: appRef.current.id,
            signal: followSignal,
            onEvent: (event) => {
              if (!stillOwnsRun()) return
              applyStudioAgentEvent(event, {
                ...buildEventPorts(),
                lastAppliedSeq: readStudioRunLease()?.lastAppliedSeq ?? 0,
              })
            },
          })
            .then(async (result) => {
              if (!stillOwnsRun()) return
              let nativeDiskFiles: Record<string, string> | undefined
              try {
                nativeDiskFiles = await reloadAppFiles(appRef.current.id)
              } catch {
                nativeDiskFiles = undefined
              }
              if (!stillOwnsRun()) return
              const nextFiles = mergeDiskAndLiveWorkingSet(
                nativeDiskFiles || {},
                liveFilesRef.current,
              )
              const next = {
                ...appRef.current,
                files: nextFiles,
                entry: result.workspace.meta.entry || appRef.current.entry,
                name: completedAppName(
                  appRef.current, result.workspace.meta.createPlan?.name, result.workspace.meta.name,
                  undefined, nextFiles[result.workspace.meta.entry || appRef.current.entry || 'index.html'],
                ),
                liveAsk: result.workspace.liveAsk ?? appRef.current.liveAsk,
                pendingAsk:
                  result.endReason === 'awaiting_user'
                    ? result.workspace.awaitingUser
                      ? applyHostFeedbackAsk(
                          {
                            question: result.workspace.awaitingUser.question,
                            options: result.workspace.awaitingUser.options,
                            purpose: result.workspace.awaitingUser.purpose,
                            askedAt: Date.now(),
                            ...(result.workspace.awaitingUser.rows?.length
                              ? { rows: result.workspace.awaitingUser.rows }
                              : {}),
                          },
                          hostFeedbackAskLabels(
                            tr,
                            result.workspace.meta.name || appRef.current.name,
                            {
                              names: [
                                result.workspace.meta.name,
                                ...hostAskNameCandidates({
                                  name: appRef.current.name,
                                  files: nextFiles,
                                  messages: appRef.current.messages,
                                }),
                              ],
                            },
                          ),
                        )
                      : appRef.current.pendingAsk
                    : appRef.current.pendingAsk,
              }
              try {
                const stamped = await persist(
                  preferMergedRunFiles(appRef.current, next),
                  {
                    preserveDiskFiles: true,
                  },
                )
                if (!stillOwnsRun()) return
                appRef.current = stamped
                liveFilesRef.current = stamped.files
                publishCompletedRun(stamped)
                setPreviewFiles(stamped.files)
                setPreviewEntry(stamped.entry || 'index.html')
                previewReload.flush({ appId: stamped.id, entry: stamped.entry || 'index.html' })
              } catch {
                if (!stillOwnsRun()) return
                appRef.current = next
                onAppChange(next)
                liveFilesRef.current = next.files
                publishCompletedRun(next)
                setPreviewFiles(next.files)
                setPreviewEntry(next.entry || 'index.html')
                previewReload.flush({ appId: next.id, entry: next.entry || 'index.html' })
              }
              if (result.endReason === 'awaiting_user') {
                setAwaitingUser(true)
              } else {
                clearStudioRunLease()
                nativeRunIdRef.current = null
              }
              setBusy(false)
              setHudPhase(null)
            })
            .catch((error) => {
              if (!stillOwnsRun()) return
              console.error('Unable to resume Studio run', error)
              setBusy(false)
              setHudPhase(null)
            })
            .finally(() => {
              releaseTaskKeepAlive(followHandle)
              if (keepAliveRef.current === followHandle) {
                keepAliveRef.current = null
                setKeepAliveActive(false)
              }
              nativeFollowActiveRef.current = false
            })
        }
        if (finished) return
      }
      const fate = classifyForegroundRun({
        busy: busyRef.current,
        leaseAppId: lease?.appId ?? null,
        studioAppId: appRef.current.id,
        hasPendingContinue: Boolean(appRef.current.pendingContinue),
        nativeRunAlive: nativeAlive,
        runSettling: busyStartedAtRef.current != null,
      })
      if (fate === 'settling') return
      if (fate === 'alive') {
        const next = syncTaskKeepAliveOnForeground(keepAliveRef.current)
        if (next && next !== keepAliveRef.current) {
          keepAliveRef.current = next
          setKeepAliveActive(Boolean(next.token))
        }
        reportShellDebug({
          phase: 'keepalive_resume',
          message: 'alive',
          appId: appRef.current.id,
          data: { fate },
        })
        return
      }
      if (fate === 'killed' && lease) {
        const pending = pendingContinueFromKilledLease(appRef.current, lease)
        const nextApp: PocketApp = {
          ...appRef.current,
          pendingContinue: pending,
        }
        try {
          const stamped = await persist(
            nextApp,
            scope.studioBackend.available
              ? { preserveDiskFiles: true }
              : undefined,
          )
          appRef.current = stamped
        } catch {
          appRef.current = nextApp
          onAppChange(nextApp)
        }
        hostRef.current.setDismissBusyNote(tr('studio.hud.killedWhileBusy'))
      }
      if (shouldClearStudioRunLease(fate)) {
        clearStudioRunLease()
        reportShellDebug({
          phase: 'keepalive_resume',
          message: fate,
          appId: appRef.current.id,
          data: { fate },
        })
      }
    }
    void applyForeground()
    const onVis = () => {
      if (!document.hidden) void applyForeground()
    }
    const onPageShow = () => {
      void applyForeground()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [app.id, persist, onAppChange, tr])

}
