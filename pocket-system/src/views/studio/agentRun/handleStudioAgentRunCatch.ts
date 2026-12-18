import { lastUsefulAssistantText, resolveContinueUserPrompt, type PendingContinue } from '../../../lib/agent/continueResume'
import { mergeDiskAndLiveWorkingSet } from '../../../lib/agent/dirtyWorkspace.ts'
import { reloadAppFiles } from '../../../lib/db.ts'
import { isStudioNeedLoginError } from '../../../lib/studio/createOffline.ts'
import { recordAndSoftParts } from '../../../lib/diagnostics/userFacingError'
import { shouldSuppressCreateReplayErrorToast } from '../../../lib/studio/createReplayErrorSurface.ts'
import { alreadyHasSoftError } from '../../../lib/studio/studioFailHint.ts'
import { buildSessionDiagnostics } from '../../../lib/llm/sessionDiagnostics.ts'
import { ApiConfigError } from '../../../lib/chatClient'
import { createImHint } from '../../../lib/studio/createImTurns.ts'
import { appendMessageToApp, resolvePersistedAppIcon } from '../../../lib/studioPersist'
import { appendNeedLoginPrompt } from './01-types.ts'

import { studioAgentRunCtx as __ctx } from './studioAgentRunCtx.ts'
import type { PocketApp } from '../../../types'

export async function handleStudioAgentRunCatch(err: unknown): Promise<{ ok: boolean } | null> {
  const {
    scope, userContent,
    hostRef,
    setAwaitingUser,
    setPreviewFiles,
    setPreviewEntry, liveFilesRef, liveEntryRef, liveTaskBriefRef, liveMetaRef,
    setLiveAsk,
    previewReload, pendingRedirectRef, liveAskRef,
    tr,
    persist, persistChain, appRef,
    setError, onAppChange,
    priorContinue,
  } = __ctx
  let runCompletedOk = __ctx.runCompletedOk
  let nativeAwaiting = __ctx.nativeAwaiting
  let pausedForAsk = __ctx.pausedForAsk
  let chainedRun = __ctx.chainedRun
  let promoFinished = __ctx.promoFinished
  let surface = __ctx.surface
  let harnessSnap = __ctx.harnessSnap
    await persistChain.current.catch(() => {})
    const stopped =
      err instanceof DOMException && err.name === 'AbortError'
    const redirecting = Boolean(pendingRedirectRef.current)
    if (!stopped && isStudioNeedLoginError(err)) {
      const loginMsg = appendNeedLoginPrompt(hostRef.current)
      const current = appRef.current
      const withLogin = loginMsg
        ? appendMessageToApp(current, loginMsg)
        : current
      appRef.current = withLogin
      hostRef.current.onAppChange(withLogin)
      void persist(withLogin)
      return { ok: false }
    }
    const failParts = stopped
      ? { message: tr('studio.status.agentStopped'), detail: '' }
      : recordAndSoftParts(err, {
          kind: 'agent_loop',
          appId: appRef.current.id,
          appName: appRef.current.name,
          tags: ['agent-catch'],
          record: !(err instanceof ApiConfigError),
        })
    const message = failParts.message
    const raw = failParts.detail
    const suppressReplayToolNoise = shouldSuppressCreateReplayErrorToast(
      raw || message,
      message,
    )

    const current = appRef.current
    const alreadyInChat = alreadyHasSoftError(current.messages, message)
    const withErrorMsg =
      redirecting || alreadyInChat || suppressReplayToolNoise
        ? current
        : appendMessageToApp(
            current,
            createImHint(message, raw ? { detail: raw } : undefined),
          )

    // Keep any files written before the failure (length truncate / API error).
    let partialFiles = liveFilesRef.current
    if (scope.studioBackend.available && current.id) {
      try {
        const disk = await reloadAppFiles(current.id)
        partialFiles = mergeDiskAndLiveWorkingSet(disk, partialFiles)
        liveFilesRef.current = partialFiles
      } catch {
        /* disk read failed; keep the in-memory set */
      }
    }
    const interruptedContinue: PendingContinue = {
      reason: stopped ? 'aborted' : 'error',
      lastUserPrompt: resolveContinueUserPrompt(
        userContent,
        priorContinue,
        withErrorMsg.messages,
      ),
      lastAssistant:
        lastUsefulAssistantText(withErrorMsg.messages) ||
        message.slice(0, 400),
      taskBrief:
        liveTaskBriefRef.current !== undefined
          ? liveTaskBriefRef.current
          : (withErrorMsg.taskBrief ?? null),
      stoppedAt: Date.now(),
    }
    const live = liveAskRef.current || current.liveAsk
    const promotedAsk =
      stopped && !redirecting && live?.question
        ? {
            question: live.question,
            options: live.options,
            purpose: 'plan' as const,
            acceptLabel: tr('studio.ask.accept'),
            continueEditLabel: tr('studio.ask.continueEdit'),
            askedAt: Date.now(),
          }
        : null
    setLiveAsk(null)
    if (promotedAsk) {
      pausedForAsk = true
      setAwaitingUser(true)
      hostRef.current.openAskPanel()
    }
    const next: PocketApp = {
      ...(partialFiles
        ? {
            ...withErrorMsg,
            files: partialFiles,
            entry:
              liveEntryRef.current ||
              withErrorMsg.entry ||
              'index.html',
            name: liveMetaRef.current.name || withErrorMsg.name,
            description:
              liveMetaRef.current.description || withErrorMsg.description,
          }
        : withErrorMsg),
      icon: resolvePersistedAppIcon(
        liveMetaRef.current.icon,
        withErrorMsg.icon,
      ),
      pendingAsk: promotedAsk ?? withErrorMsg.pendingAsk,
      liveAsk: null,
      pendingContinue: redirecting ? null : interruptedContinue,
      sessionDiagnostics: buildSessionDiagnostics({
        prev: withErrorMsg.sessionDiagnostics,
        messages: withErrorMsg.messages,
        pendingContinue: redirecting ? null : interruptedContinue,
        pendingAsk: promotedAsk,
        summary: message,
        taskBrief:
          liveTaskBriefRef.current !== undefined
            ? liveTaskBriefRef.current
            : (withErrorMsg.taskBrief ?? null),
        harness: harnessSnap,
        extraErrors:
          stopped || redirecting || suppressReplayToolNoise
            ? undefined
            : [
                {
                  at: interruptedContinue.stoppedAt,
                  source: 'agent',
                  text: message,
                  ...(raw && raw !== message ? { raw } : {}),
                },
              ],
      }),
    }

    try {
      const stamped = await persist(
        next,
        scope.studioBackend.available
          ? { preserveDiskFiles: true }
          : undefined,
      )
      appRef.current = stamped
      if (partialFiles) {
        setPreviewFiles(partialFiles)
        setPreviewEntry(stamped.entry || 'index.html')
        previewReload.flush()
      }
    } catch {
      appRef.current = next
      onAppChange(next)
    }
    if (
      !redirecting &&
      !shouldSuppressCreateReplayErrorToast(raw || message, message)
    ) {
      setError(message, raw || undefined)
    }
  __ctx.runCompletedOk = runCompletedOk
  __ctx.nativeAwaiting = nativeAwaiting
  __ctx.pausedForAsk = pausedForAsk
  __ctx.chainedRun = chainedRun
  __ctx.promoFinished = promoFinished
  __ctx.surface = surface
  __ctx.harnessSnap = harnessSnap
  return null
}
