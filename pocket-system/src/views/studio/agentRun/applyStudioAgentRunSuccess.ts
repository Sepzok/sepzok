import { publishCompletedRun } from '../../../lib/studio/completedRunFiles.ts'
import { resolveContinueUserPrompt } from '../../../lib/agent/continueResume'
import { mergeDiskAndLiveWorkingSet, resolveRunFiles } from '../../../lib/agent/dirtyWorkspace.ts'
import { reloadAppFiles } from '../../../lib/db.ts'
import { newMsg } from '../studioChatHelpers'
import { reportProcessError } from '../../../lib/diagnostics/reportProcessError'
import { addUsage } from '../../../lib/llm/cost.ts'
import { sessionIdentityFromDispatch } from '../../../lib/llm/sessionInspector.ts'
import { buildSessionDiagnostics } from '../../../lib/llm/sessionDiagnostics.ts'
import { applyCreatePlanOnApp, mergePreservedCreatePlan, waitingForCreatePlanConfirm } from '../../../lib/studio/createPlan.ts'
import { stampPlanFilesOnApp } from '../../../lib/studio/planSync.ts'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter.ts'
import { recordLastOfficialCreateSpend, shouldSealOfficialCreateSpend, spendFromCreateUsage } from '../../../lib/studio/createQuotaRisk.ts'
import {
  applyHostFeedbackAsk,
  hasPreviewableCreateLayout,
  hostAskNameCandidates,
  hostFeedbackAskLabels,
  upsertHostFeedbackAskMessage,
} from '../../../lib/studio/createLayout.ts'
import { libraryCategoryFromCreateLabel } from '../../../lib/createGuide/taxonomyBrowse.ts'
import { completeStudioSession, ensureStudioHarnessPointer } from '../../../lib/harness'
import { normalizeCategoryName, rememberCategory } from '../../../lib/libraryOrg'
import { normalizeColorScheme, normalizeThemeColor } from '../../../lib/statusBarTheme'
import { completedAppName } from '../../../lib/agent/tools/firstWriteReveal.ts'
import {
  enqueuePersistChain,
  preferMergedRunFiles,
  resolvePersistedAppIcon,
} from '../../../lib/studioPersist'
import { shouldSuppressCreateReplayAssistantSummary } from '../../../lib/studio/createReplayErrorSurface.ts'
import { isCreateReplayActive } from '../../../lib/studio/replayChatRegistry.ts'

import { studioAgentRunCtx as __ctx } from './studioAgentRunCtx.ts'
import type { PocketApp } from '../../../types'

export async function applyStudioAgentRunSuccess(): Promise<void> {
  const {
    userContent,
    hostRef,
    setAwaitingUser,
    setPreviewFiles,
    setPreviewEntry, liveFilesRef, liveMetaRef,
    setLiveAsk, createSpendOpenRef,
    previewReload, setRuntimeErrors, setAutofixPass, setAutofixNote,
    tr,
    persist, persistChain, appRef, openAskPanel,
    setNameDraft, setError,
    priorContinue,
    result,
    nativeId, runSettings, runTier,
  } = __ctx
  let runCompletedOk = __ctx.runCompletedOk
  let nativeAwaiting = __ctx.nativeAwaiting
  let pausedForAsk = __ctx.pausedForAsk
  let chainedRun = __ctx.chainedRun
  let promoFinished = __ctx.promoFinished
  let surface = __ctx.surface
  let harnessSnap = __ctx.harnessSnap
    const current = appRef.current
    const awaiting = result.endReason === 'awaiting_user'
    const ask = result.workspace.awaitingUser
    let summary = result.assistantSummary
    const previewUsable =
      hasPreviewableCreateLayout(
        nativeId ? liveFilesRef.current : current.files,
      ) && !isEmptyStarterApp(current.files)
    if (
      shouldSuppressCreateReplayAssistantSummary(summary, {
        endReason: result.endReason,
        previewUsable,
      })
    ) {
      summary = tr('studio.endCheck.completeFallback')
    }
    const finishNextSteps =
      result.endReason === 'finished' &&
      result.workspace.finishNextSteps?.length
        ? result.workspace.finishNextSteps
        : undefined
    const last = current.messages[current.messages.length - 1]
    const lastIsSameAssistant =
      last &&
      last.role === 'assistant' &&
      (last.kind === 'assistant' || last.kind === 'chat' || !last.kind) &&
      last.content === summary
    const displayName = result.workspace.meta.name || current.name
    const nextPendingAsk =
      awaiting && ask
        ? applyHostFeedbackAsk(
            {
              question: ask.question,
              options: ask.options,
              purpose: ask.purpose,
              askedAt: Date.now(),
              ...(ask.rows?.length ? { rows: ask.rows } : {}),
            },
            hostFeedbackAskLabels(tr, displayName, {
              names: [
                result.workspace.meta.name,
                ...hostAskNameCandidates({
                  name: current.name,
                  files: result.workspace.files,
                  messages: current.messages,
                }),
              ],
            }),
          )
        : null
    const displayAskQ = nextPendingAsk?.question || ''
    let messages = current.messages
    if (awaiting && ask) {
      pausedForAsk = true
      messages = upsertHostFeedbackAskMessage(messages, {
        agentQuestion: ask.question || '',
        displayQuestion: displayAskQ,
        append: (question) =>
          newMsg('assistant', question, {
            kind: 'ask',
            askOptions: ask.options,
            askPurpose: ask.purpose,
          }),
      })
      setAwaitingUser(true)
      openAskPanel()
    } else if (lastIsSameAssistant) {
      messages = current.messages.map((m, i) =>
        i === current.messages.length - 1
          ? {
              ...m,
              kind: 'chat' as const,
              ...(finishNextSteps ? { nextSteps: finishNextSteps } : {}),
            }
          : m,
      )
      setAwaitingUser(false)
    } else if (!awaiting) {
      messages = [
        ...current.messages,
        newMsg('assistant', summary, {
          kind: 'chat',
          ...(finishNextSteps ? { nextSteps: finishNextSteps } : {}),
        }),
      ]
      setAwaitingUser(false)
    }
    const sessionUsage = result.usage
      ? current.sessionUsage
        ? addUsage(current.sessionUsage, result.usage)
        : result.usage
      : current.sessionUsage
    const sessionIdentity = sessionIdentityFromDispatch(current, {
      model: runSettings.model,
      providerId: runSettings.effortBindings?.[runTier]?.providerId,
    })
    const nextTaskBrief =
      result.workspace.meta.taskBrief === null
        ? null
        : result.workspace.meta.taskBrief !== undefined
          ? result.workspace.meta.taskBrief
          : current.taskBrief
    const nextCreatePlan =
      result.workspace.meta.createPlan === undefined
        ? current.createPlan
        : mergePreservedCreatePlan(
            current.createPlan,
            result.workspace.meta.createPlan ?? undefined,
          )
    setLiveAsk(null)
    const replayIncompleteSuppressed =
      isCreateReplayActive() &&
      previewUsable &&
      shouldSuppressCreateReplayAssistantSummary(result.assistantSummary, {
        endReason: result.endReason,
        previewUsable,
      })
    const nextPendingContinue =
      !awaiting &&
      !replayIncompleteSuppressed &&
      (result.endReason === 'incomplete' ||
        result.endReason === 'effort_cap') &&
      !waitingForCreatePlanConfirm(
        result.workspace.files,
        nextCreatePlan,
      )
        ? {
            reason:
              result.endReason === 'effort_cap'
                ? ('effort_cap' as const)
                : ('incomplete' as const),
            lastUserPrompt: resolveContinueUserPrompt(
              userContent,
              priorContinue,
              messages,
            ),
            lastAssistant: summary.slice(0, 400),
            taskBrief: nextTaskBrief,
            stoppedAt: Date.now(),
          }
        : null
    const nextMessages = applyCreatePlanOnApp(
      { ...current, messages },
      nextCreatePlan,
    ).messages
    let nativeDiskFiles: Record<string, string> | undefined
    if (nativeId) {
      try {
        nativeDiskFiles = await reloadAppFiles(current.id)
      } catch {
        nativeDiskFiles = undefined
      }
    }
    const nextFiles = nativeId
      ? mergeDiskAndLiveWorkingSet(
          nativeDiskFiles || {},
          liveFilesRef.current,
        )
      : resolveRunFiles(
          current.files,
          liveFilesRef.current,
          result.workspace.files,
        )
    if (nativeId) liveFilesRef.current = nextFiles
    const next: PocketApp = stampPlanFilesOnApp({
      ...current,
      name: completedAppName(
        current, nextCreatePlan?.name, result.workspace.meta.name, liveMetaRef.current.name,
        nextFiles[result.workspace.meta.entry || current.entry || 'index.html'],
      ),
      description:
        result.workspace.meta.description || current.description,
      entry: result.workspace.meta.entry || current.entry || 'index.html',
      files: nextFiles,
      taskBrief: nextTaskBrief,
      createPlan: nextCreatePlan,
      appSpec:
        result.workspace.meta.appSpec === null
          ? undefined
          : result.workspace.meta.appSpec !== undefined
            ? result.workspace.meta.appSpec
            : current.appSpec,
      pendingAsk: nextPendingAsk,
      liveAsk: null,
      pendingContinue: nextPendingContinue,
      sessionUsage,
      ...sessionIdentity,
      sessionDiagnostics: buildSessionDiagnostics({
        prev: current.sessionDiagnostics,
        messages,
        pendingContinue: nextPendingContinue,
        pendingAsk: nextPendingAsk,
        endReason: replayIncompleteSuppressed ? 'finished' : result.endReason,
        summary,
        taskBrief: nextTaskBrief,
        harness: harnessSnap
          ? {
              ...harnessSnap,
              ...(result.workspace.lastPreviewHost
                ? { previewHostUsed: result.workspace.lastPreviewHost }
                : {}),
            }
          : harnessSnap,
      }),
      messages: nextMessages,
      role: current.role,
      acceptShare:
        result.workspace.meta.acceptShare === null
          ? undefined
          : result.workspace.meta.acceptShare !== undefined
            ? result.workspace.meta.acceptShare
            : current.acceptShare,
      acceptScan:
        result.workspace.meta.acceptScan === null
          ? undefined
          : result.workspace.meta.acceptScan !== undefined
            ? result.workspace.meta.acceptScan
            : current.acceptScan,
      acceptKeyboard:
        result.workspace.meta.acceptKeyboard === null
          ? undefined
          : result.workspace.meta.acceptKeyboard !== undefined
            ? result.workspace.meta.acceptKeyboard
            : current.acceptKeyboard,
      quickActions:
        result.workspace.meta.quickActions === null
          ? undefined
          : result.workspace.meta.quickActions !== undefined
            ? result.workspace.meta.quickActions
            : current.quickActions,
      packageKey:
        result.workspace.meta.packageKey === null
          ? undefined
          : result.workspace.meta.packageKey !== undefined
            ? result.workspace.meta.packageKey
            : current.packageKey,
      packageVersion:
        result.workspace.meta.packageVersion === null
          ? undefined
          : result.workspace.meta.packageVersion !== undefined
            ? result.workspace.meta.packageVersion
            : current.packageVersion,
      binding: current.binding,
      ports:
        result.workspace.meta.ports === null
          ? undefined
          : result.workspace.meta.ports !== undefined
            ? result.workspace.meta.ports
            : current.ports,
      homeWidget:
        result.workspace.meta.homeWidget === null
          ? undefined
          : result.workspace.meta.homeWidget !== undefined
            ? result.workspace.meta.homeWidget
            : current.homeWidget,
      requestedCapabilities:
        result.workspace.meta.requestedCapabilities === null
          ? undefined
          : result.workspace.meta.requestedCapabilities !== undefined
            ? result.workspace.meta.requestedCapabilities
            : current.requestedCapabilities,
      preferredOrientation:
        result.workspace.meta.preferredOrientation === null ||
        result.workspace.meta.preferredOrientation === 'any'
          ? undefined
          : result.workspace.meta.preferredOrientation !== undefined
            ? result.workspace.meta.preferredOrientation
            : current.preferredOrientation,
      category:
        result.workspace.meta.category === null
          ? undefined
          : result.workspace.meta.category !== undefined
            ? normalizeCategoryName(result.workspace.meta.category) ||
              undefined
            : normalizeCategoryName(current.category) ||
              libraryCategoryFromCreateLabel(
                hostRef.current.getCreateDraft?.()?.categoryLabel,
              ) ||
              undefined,
      themeColor:
        result.workspace.meta.themeColor === null
          ? undefined
          : result.workspace.meta.themeColor !== undefined
            ? normalizeThemeColor(result.workspace.meta.themeColor)
            : current.themeColor,
      colorScheme:
        result.workspace.meta.colorScheme === null
          ? undefined
          : result.workspace.meta.colorScheme !== undefined
            ? normalizeColorScheme(result.workspace.meta.colorScheme)
            : current.colorScheme,
      icon: resolvePersistedAppIcon(
        nextCreatePlan?.icon ??
          (result.workspace.meta.icon !== undefined
            ? result.workspace.meta.icon
            : liveMetaRef.current.icon),
        current.icon,
      ),
    })
    if (createSpendOpenRef.current) {
      const spend = spendFromCreateUsage(sessionUsage)
      if (spend != null) recordLastOfficialCreateSpend(spend)
      if (
        shouldSealOfficialCreateSpend({
          pausedForAsk,
          pendingContinue: nextPendingContinue,
          emptyStarter: isEmptyStarterApp(next.files),
        })
      ) {
        createSpendOpenRef.current = false
      }
    }
    if (next.category) rememberCategory(next.category)
    const stamped = await persist(
      preferMergedRunFiles(appRef.current, {
        ...next,
        harnessSession: ensureStudioHarnessPointer(next.harnessSession),
      }),
      nativeId ? { preserveDiskFiles: true } : undefined,
    )
    const { reportAppSessionStat } = await import('../../../lib/cloud/index.ts')
    reportAppSessionStat(stamped, 'current')
    appRef.current = stamped
    promoFinished = Boolean(result.workspace.finished)
    if (stamped.productRemixReplayId) {
      const remixFiles = stamped.files
      promoFinished =
        promoFinished &&
        hasPreviewableCreateLayout(remixFiles) &&
        !isEmptyStarterApp(remixFiles)
    }
    setNameDraft(stamped.name)
    // Keep overlay on result files so preview does not flash starter while props catch up.
    publishCompletedRun(stamped)
    setPreviewFiles(stamped.files)
    setPreviewEntry(stamped.entry || 'index.html')
    previewReload.flush(nativeId
      ? { appId: stamped.id, entry: stamped.entry || 'index.html' }
      : undefined)
    setRuntimeErrors([])
    setAutofixPass(0)
    setAutofixNote('')
    if (!awaiting) setError('')

    // Rule distillation calls the model and reports stats over the network.
    // It is bookkeeping, not part of the run: awaiting it here kept busy /
    // sendPending true (and the run lease open) long after the agent loop
    // had ended. Run it detached; it only writes the session pointer back
    // onto the same app, through the persist chain.
    const harnessApp = appRef.current
    void (async () => {
      try {
        const { appPatch, evolve } = await completeStudioSession(harnessApp)
        if (evolve.error) {
          console.warn('[pocket] harness evolve', evolve.error)
          reportProcessError(evolve.error, {
            kind: 'harness',
            appId: harnessApp.id,
            appName: harnessApp.name,
            tags: ['harness', 'evolve'],
          })
        }
        persistChain.current = enqueuePersistChain(
          persistChain.current,
          async () => {
            const live = appRef.current
            if (live.id !== harnessApp.id) return
            const stamped = await persist(
              { ...live, ...appPatch },
              nativeId ? { preserveDiskFiles: true } : undefined,
            )
            if (appRef.current.id === stamped.id) appRef.current = stamped
          },
        )
      } catch (harnessErr) {
        console.warn('[pocket] harness complete', harnessErr)
        reportProcessError(harnessErr, {
          kind: 'harness',
          appId: harnessApp.id,
          appName: harnessApp.name,
          tags: ['harness', 'complete'],
        })
      }
    })()
  __ctx.runCompletedOk = runCompletedOk
  __ctx.nativeAwaiting = nativeAwaiting
  __ctx.pausedForAsk = pausedForAsk
  __ctx.chainedRun = chainedRun
  __ctx.promoFinished = promoFinished
  __ctx.surface = surface
  __ctx.harnessSnap = harnessSnap
}
