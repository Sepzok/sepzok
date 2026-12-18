import { useCallback, useEffect, useRef } from 'react'
import { freshRuntimeErrorPayloads, recordPreviewRuntimeErrors } from '../../../lib/diagnostics/issueJournal'
import { hasApiKey, loadSettings } from '../../../lib/settings'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter.ts'
import { isCreateReplayActive } from '../../../lib/studio/replayChatRegistry.ts'
import { formatRuntimeErrors } from '../../../lib/runtime'
import {
  AUTOFIX_MAX_SAME_ERROR,
  AUTOFIX_MAX_TOTAL,
  NO_AUTOFIX_ATTEMPTS,
  autofixAttemptsFor,
  isMissingEntryBootError,
  recordAutofixAttempt,
  runtimeErrorClusterKey,
  seriousRuntimeErrors,
  shouldScheduleAutofix,
  type AutofixAttempts,
} from '../../../lib/studio/autofixGate'
import type { RuntimeErrorPayload } from '../../../types'
import { tZh } from '../../../lib/i18n/runtime.ts'

export function useStudioAutofixClusterReset(scope: any) {

  const {
    dismissedAutofixClusterRef,
    autofixTargetClusterRef,
    app,
  } = scope

  useEffect(() => {
    dismissedAutofixClusterRef.current = ''
    autofixTargetClusterRef.current = ''
  }, [app.id])

}

export function useStudioAutoRepair(scope: any) {

  const {
    setRuntimeErrors,
    seenPreviewErrorsRef,
    appRef,
    runtimeErrors,
    busy,
    awaitingUserRef,
    autofixBusy,
    suppressAutofixUntilRef,
    autofixPass,
    settings,
    dismissedAutofixClusterRef,
    setAutofixNote,
    tr,
    previewReload,
    busyRef,
    autofixTargetClusterRef,
    setAutofixPass,
    runAgent,
    hostRef,
    app,
  } = scope

  // Session truth for caps: UI `autofixPass` is cleared after a successful run,
  // so only this ref keeps same-error + total counts across runs.
  const attemptsRef = useRef<AutofixAttempts>(NO_AUTOFIX_ATTEMPTS)

  useEffect(() => {
    attemptsRef.current = NO_AUTOFIX_ATTEMPTS
  }, [app.id])

  const onErrors = useCallback((errors: RuntimeErrorPayload[]) => {
    setRuntimeErrors(errors)
    // Journal console + resource rows too (same policy as light apps); the
    // seen-set drops repeated RunnerFrame re-flushes so counts stay accurate.
    const fresh = freshRuntimeErrorPayloads(
      seenPreviewErrorsRef.current,
      errors,
      `studio:${appRef.current.id}`,
    )
    if (!fresh.length) return
    recordPreviewRuntimeErrors(fresh, {
      appId: appRef.current.id,
      appName: appRef.current.name,
    })
  }, [])

  const entryRecoveredRef = useRef('')

  useEffect(() => {
    const serious = seriousRuntimeErrors(runtimeErrors)
    const live = appRef.current
    const entry = live.entry || 'index.html'
    const hasEntry = Boolean(live.files?.[entry] || live.files?.['index.html'])
    const bodiesMissing = Object.keys(live.files || {}).length === 0
    // Preview mounts before catalog hydrate and does not rebuild on files
    // alone. A missing-entry boot with bodies already in memory is stale.
    if (serious.length && isMissingEntryBootError(serious)) {
      if (hasEntry) {
        const token = `${live.id}:${entry}`
        if (entryRecoveredRef.current !== token) {
          entryRecoveredRef.current = token
          previewReload.flush()
          setRuntimeErrors([])
        }
        return
      }
      if (bodiesMissing) return
    }
    const clusterKey = runtimeErrorClusterKey(runtimeErrors, live.id)
    const attempts = autofixAttemptsFor(attemptsRef.current, clusterKey)
    const totalAttempts = attemptsRef.current.total
    const replayActive = isCreateReplayActive()
    const gate = {
      seriousCount: serious.length,
      busy,
      awaitingUser: awaitingUserRef.current,
      autofixBusy: autofixBusy.current,
      now: Date.now(),
      suppressUntil: suppressAutofixUntilRef.current,
      autofixPass: attempts,
      maxAutofix: AUTOFIX_MAX_SAME_ERROR,
      totalAutofixPass: totalAttempts,
      maxAutofixTotal: AUTOFIX_MAX_TOTAL,
      hasApiKey: hasApiKey(settings),
      clusterKey,
      dismissedClusterKey: dismissedAutofixClusterRef.current,
      emptyStarter: isEmptyStarterApp(live.files),
      bodiesMissing,
      createReplayActive: replayActive,
    }
    if (!shouldScheduleAutofix(gate)) {
      if (
        serious.length &&
        !replayActive &&
        !busy &&
        !awaitingUserRef.current &&
        !autofixBusy.current &&
        clusterKey !== dismissedAutofixClusterRef.current
      ) {
        if (totalAttempts >= AUTOFIX_MAX_TOTAL) {
          setAutofixNote(
            tr('studio.autofix.maxTotalReached', { max: AUTOFIX_MAX_TOTAL }),
          )
        } else if (attempts >= AUTOFIX_MAX_SAME_ERROR) {
          setAutofixNote(
            tr('studio.autofix.maxReached', { max: AUTOFIX_MAX_SAME_ERROR }),
          )
        }
      }
      return
    }

    const timer = window.setTimeout(async () => {
      const again = {
        ...gate,
        now: Date.now(),
        busy: busyRef.current,
        suppressUntil: suppressAutofixUntilRef.current,
        autofixBusy: autofixBusy.current,
        awaitingUser: awaitingUserRef.current,
        dismissedClusterKey: dismissedAutofixClusterRef.current,
        hasApiKey: hasApiKey(loadSettings()),
        totalAutofixPass: attemptsRef.current.total,
        autofixPass: autofixAttemptsFor(attemptsRef.current, clusterKey),
      }
      if (!shouldScheduleAutofix(again)) return
      autofixBusy.current = true
      autofixTargetClusterRef.current = clusterKey
      attemptsRef.current = recordAutofixAttempt(attemptsRef.current, clusterKey)
      const totalPass = attemptsRef.current.total
      setAutofixPass(totalPass)
      setAutofixNote(
        tr('studio.autofix.running', {
          pass: totalPass,
          max: AUTOFIX_MAX_TOTAL,
        }),
      )
      const report = formatRuntimeErrors(serious)
      // LLM-bound: always zh-CN (UI notes above still use tr())
      const prompt = tZh('studio.autofix.userPrompt', { report })
      try {
        const result = await runAgent(prompt, appRef.current, undefined, {
          userMessageDetail: report,
        })
        // result.ok means the turn ended, including “同一处连续失败”.
        // The success path already cleared the running note. Do not claim
        // the repair finished until the preview stops reporting the error.
        if (!result.ok) setAutofixNote('')
      } finally {
        autofixBusy.current = false
      }
    }, 1200)

    return () => window.clearTimeout(timer)
  }, [runtimeErrors, busy, autofixPass, settings, runAgent, tr])

  const manualFix = async () => {
    const h = hostRef.current
    if (!runtimeErrors.length) {
      h.setError(h.tr('studio.error.noRuntimeErrors'))
      return
    }
    attemptsRef.current = NO_AUTOFIX_ATTEMPTS
    setAutofixPass(0)
    const report = formatRuntimeErrors(runtimeErrors)
    await runAgent(tZh('studio.autofix.manualPrompt', { report }), h.app, undefined, {
      userMessageDetail: report,
    })
  }

  return { onErrors, manualFix }
}
