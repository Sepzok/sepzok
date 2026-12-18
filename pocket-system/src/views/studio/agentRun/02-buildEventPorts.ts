import { APP_ACCESS_DENIED } from '../../../lib/appAccess'
import { requireSessionActions } from '../../../lib/studio/sessionActions.ts'
import { mergeDirtyFileMap } from '../../../lib/agent/dirtyWorkspace.ts'
import { readAppFile, releaseCachedFileBodies } from '../../../lib/db.ts'
import { crossingBody } from '../../../lib/studio/workspaceCrossing.ts'
import { slimWorkingSet } from '../../../lib/studio/workingSetRelease.ts'
import { requestHttpGatewaySetup } from '../../../lib/gateway/httpGatewaySetupHost.ts'
import type { HttpGatewayShareDraft } from '../../../lib/gateway/httpGatewayShare.ts'
import { t as i18nT, getLocale } from '../../../lib/i18n/runtime.ts'
import type { ApplyStudioAgentEventPorts } from '../../../lib/studio/applyAgentEvent.ts'
import type { StudioPreviewReloadScheduler } from '../../../lib/studio/previewReloadSchedule.ts'
import { readStudioRunLease, rememberStudioLeaseAppliedSeq } from '../../../lib/studioRunLease'
import { applyCreatePlanIdentityToApp, applyCreatePlanOnApp, formatCreatePlanStartPrompt, hasUsableCreatePlan, isCreatePlanConfirmed, isCreateExecuting } from '../../../lib/studio/createPlan.ts'
import { applyHostMakeOnApp } from '../../../lib/studio/studioEvents/index.ts'
import { hydrateCreatePlanFromFiles, stampPlanFilesOnApp } from '../../../lib/studio/planSync.ts'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter.ts'
import { shouldSendCreatePlanMakeFollowUp } from '../../../lib/studio/createPlanAutoMake.ts'
import { hasIdeaAdoptAfter, lastUserChatContent } from '../../../lib/studio/createImTurns.ts'
import {
  buildRequestIdeaMessage,
  pickHostDirectionNextStep,
} from '../../../lib/createGuide/ideaFromRequest.ts'
import { latestCompletedIdea, planAdoptIdeaPersist, planIdeaCardWrite } from '../../../lib/studio/ideaDiscuss.ts'
import { parseSuggestIdeaCard } from '../../../lib/createGuide/generateIdea.ts'
import { clipShortAppName } from '../../../lib/agent/tools/firstWriteReveal.ts'
import { AUTOFIX_SUPPRESS_MS } from './01-types.ts'

export function createEventPorts(scope: any): ApplyStudioAgentEventPorts {

  const {
    hostRef,
    liveMetaRef,
    liveFilesRef,
    setAgentTurn,
    setHudPhase,
    setLiveAsk,
    setAwaitingUser,
    answerAskRef,
    awaitingUserRef,
    liveEntryRef,
    host,
    setPreviewFiles,
    setPreviewEntry,
    previewReload,
    autoChatCollapsedRef,
    liveTaskBriefRef,
    writeFirstAwaitingRevisionRef,
    makeFollowUpSentRevisionRef,
    pendingContinueMakingRef,
    suppressAutofixUntilRef,
    setRuntimeErrors,
    setAutofixNote,
  } = scope

    const h = hostRef.current
    let dirtyReadSeq = 0
    return {
      lastAppliedSeq: readStudioRunLease()?.lastAppliedSeq ?? 0,
      onAppliedSeq: rememberStudioLeaseAppliedSeq,
      getApp: () => {
        const current = h.appRef.current
        const liveName = liveMetaRef.current.name?.trim()
        return {
          ...current,
          files: liveFilesRef.current ?? current.files,
          name: current.nameIsAutomatic === false ? current.name : liveName || current.name,
        }
      },
      commitApp: (next) => {
        h.appRef.current = next
        h.onAppChange(next)
      },
      persist: async (next) => {
        if (scope.studioBackend.available) {
          return h.persist(next, { preserveDiskFiles: true })
        }
        return h.persist(next)
      },
      appendTranscript: h.appendTranscript,
      applyToolEndTranscript: h.applyToolEndTranscript,
      setError: h.setError,
      setAgentTurn,
      setHudPhase,
      setLiveLlmPreview: () => {},
      setLiveAsk,
      setAwaitingUser,
      openAskPanel: h.openAskPanel,
      openHttpGatewaySetup: (draftJson, question) => {
        let draft: HttpGatewayShareDraft = { baseUrl: '', hint: question }
        try {
          const parsed = JSON.parse(draftJson || '{}') as Record<string, unknown>
          draft = {
            baseUrl:
              typeof parsed.baseUrl === 'string' ? parsed.baseUrl.trim() : '',
            ...(typeof parsed.id === 'string' && parsed.id.trim()
              ? { id: parsed.id.trim() }
              : {}),
            ...(typeof parsed.label === 'string' && parsed.label.trim()
              ? { label: parsed.label.trim() }
              : {}),
            ...(typeof parsed.hint === 'string' && parsed.hint.trim()
              ? { hint: parsed.hint.trim() }
              : question
                ? { hint: question }
                : {}),
          }
        } catch {
          draft = { baseUrl: '', hint: question }
        }
        void requestHttpGatewaySetup(draft, 'agent').then((result) => {
          const answer =
            result.saved === true
              ? i18nT('prompts.httpGateway.agentSaved', {
                  id: result.connectionId,
                })
              : result.reason === 'no_ui'
                ? i18nT('prompts.httpGateway.noUi')
                : i18nT('prompts.httpGateway.cancelledAgent')
          void answerAskRef.current?.(answer)
        })
      },
      tr: h.tr,
      awaitingUser: () => awaitingUserRef.current,
      onHeapCompact: () => {
        if (scope.studioBackend.available) {
          liveFilesRef.current = null
          void releaseCachedFileBodies(h.appRef.current.id, [])
          return
        }
        const open =
          liveEntryRef.current || h.appRef.current.entry || 'index.html'
        const slim = slimWorkingSet(
          liveFilesRef.current ?? h.appRef.current.files,
          open,
        )
        liveFilesRef.current = slim
        const next = { ...h.appRef.current, files: slim }
        h.appRef.current = next
        void releaseCachedFileBodies(next.id, Object.keys(slim))
      },
      onToolEnd: (event) => {
        if (
          event.isError &&
          (event.toolName === 'summarize_installed_app' ||
            event.toolName === 'call_capability') &&
          event.toolResult
        ) {
          try {
            const parsed = JSON.parse(event.toolResult) as {
              error?: string
              scope?: string
              targetAppId?: string
              targetName?: string
            }
            if (
              parsed.error === APP_ACCESS_DENIED &&
              typeof parsed.targetAppId === 'string' &&
              parsed.targetAppId
            ) {
              h.setAppAccessPrompt({
                targetAppId: parsed.targetAppId,
                targetName: parsed.targetName || parsed.targetAppId,
                scope: parsed.scope === 'invoke' ? 'invoke' : 'summarize_code',
              })
            }
          } catch {
            /* ignore non-JSON */
          }
        }
        if (!event.isError && event.toolName === 'suggest_idea' && event.toolResult) {
          const idea = parseSuggestIdeaCard(event.toolResult)
          if (idea) {
            const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
            const picked = pickHostDirectionNextStep({
              locale,
              salt: Date.now(),
              usedText: `${idea.title}\n${idea.goal}`,
            })
            void h.appendTranscript(
              buildRequestIdeaMessage({
                locale,
                title: idea.title,
                goal: idea.goal,
                openIdeaLabel: i18nT('studio.createIm.openIdeaTool'),
                nextSteps: picked.nextSteps,
                directionOffer: picked.offer ?? undefined,
              }),
            )
          }
        }
        if (!event.isError && event.toolName === 'update_idea' && event.toolResult) {
          const idea = parseSuggestIdeaCard(event.toolResult)
          if (idea) {
            const planned = planIdeaCardWrite(
              h.appRef.current.messages,
              idea.title,
              idea.goal,
            )
            if (planned.action === 'upsert') {
              void h.replaceTranscript(planned.id, {
                content: planned.message.content,
              })
            } else {
              void h.appendTranscript(planned.message)
            }
          }
        }
        if (!event.isError && event.toolName === 'adopt_idea') {
          const idea = latestCompletedIdea(h.appRef.current.messages)
          if (idea && !hasIdeaAdoptAfter(h.appRef.current.messages, idea.id)) {
            const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
            void h.appendTranscript(
              planAdoptIdeaPersist({
                ideaContent: idea.content,
                locale,
              }),
            ).then(() => {
              requireSessionActions(host.pluginHost).confirmPlan({
                ideaContent: idea.content,
                resume: false,
                adoptIdea: true,
              })
            })
          } else {
            requireSessionActions(host.pluginHost).confirmPlan({
              ideaContent:
                idea?.content || lastUserChatContent(h.appRef.current.messages),
              resume: false,
              adoptIdea: true,
            })
          }
        }
        if (
          !event.isError &&
          (event.files ||
            event.dirtyPaths?.length ||
            event.deletedPaths?.length ||
            event.toolName === 'set_meta')
        ) {
          const reload = previewReload as StudioPreviewReloadScheduler
          const nativeReload = scope.studioBackend.available
            ? {
                appId: h.appRef.current.id,
                entry:
                  event.entry ||
                  liveEntryRef.current ||
                  h.appRef.current.entry ||
                  'index.html',
              }
            : undefined
          const applyMerged = (files?: Record<string, string>) => {
            const merged = mergeDirtyFileMap(
              liveFilesRef.current ?? h.appRef.current.files,
              {
                files,
                deletedPaths: event.deletedPaths,
              },
            )
            liveFilesRef.current = merged
            if (event.entry) liveEntryRef.current = event.entry
            if (event.name && h.appRef.current.nameIsAutomatic !== false) {
              const nextName = clipShortAppName(event.name)
              if (nextName) liveMetaRef.current.name = nextName
            }
            setPreviewFiles(merged)
            if (event.entry) setPreviewEntry(event.entry)
            reload.schedule(nativeReload)
          }
          if (scope.studioBackend.available) {
            if (event.entry) liveEntryRef.current = event.entry
            if (event.name && h.appRef.current.nameIsAutomatic !== false) {
              const nextName = clipShortAppName(event.name)
              if (nextName) liveMetaRef.current.name = nextName
            }
            if (event.entry) setPreviewEntry(event.entry)
            if (event.dirtyPaths?.length && !event.files) {
              const appId = h.appRef.current.id
              const seq = ++dirtyReadSeq
              void Promise.all(
                event.dirtyPaths.map((path) => readAppFile(appId, path)),
              ).then((bodies) => {
                if (seq !== dirtyReadSeq || h.appRef.current.id !== appId) return
                const files: Record<string, string> = {}
                event.dirtyPaths?.forEach((path, i) => {
                  const body = bodies[i]
                  if (typeof body === 'string') files[path] = crossingBody(path, body)
                })
                applyMerged(files)
              })
            } else if (event.files || event.deletedPaths?.length) {
              dirtyReadSeq += 1
              applyMerged(event.files)
            } else {
              reload.schedule(nativeReload)
            }
          } else if (event.dirtyPaths?.length && !event.files) {
            const appId = h.appRef.current.id
            void Promise.all(
              event.dirtyPaths.map((path) => readAppFile(appId, path)),
            ).then((bodies) => {
              const files: Record<string, string> = {}
              event.dirtyPaths?.forEach((path, i) => {
                const body = bodies[i]
                if (typeof body === 'string') files[path] = crossingBody(path, body)
              })
              applyMerged(files)
            })
          } else {
            applyMerged(event.files)
          }
          if (
            !autoChatCollapsedRef.current &&
            !h.userPinnedChatRef.current &&
            h.chatOpenRef.current
          ) {
            autoChatCollapsedRef.current = true
            h.shrinkPanelToHud()
          }
        }
        if (!event.isError && event.toolName === 'set_meta' && event.name && h.appRef.current.nameIsAutomatic !== false) {
          const nextName = clipShortAppName(event.name)
          if (nextName) {
            h.setNameDraft(nextName)
            void h.persistNameViaChain(nextName)
          }
        }
        if (!event.isError && event.toolName === 'write_file') {
          const nextName = event.name ? clipShortAppName(event.name) : ''
          if (nextName && h.appRef.current.nameIsAutomatic !== false && nextName !== h.appRef.current.name) {
            h.setNameDraft(nextName)
            void h.persistNameViaChain(nextName)
          }
          if (event.icon) {
            liveMetaRef.current.icon = event.icon
          }
        }
        if (
          !event.isError &&
          event.toolName === 'set_meta' &&
          (event.themeColor || event.colorScheme)
        ) {
          void h.persistThemeViaChain(event.themeColor, event.colorScheme)
        }
        if (!event.isError && event.toolName === 'set_icon') {
          const nextIcon = event.icon ?? null
          liveMetaRef.current.icon = nextIcon
          void h.persistIconViaChain(nextIcon)
        }
        if (!event.isError && event.toolName === 'update_task_brief') {
          liveTaskBriefRef.current = event.taskBrief ?? null
          const withBrief = {
            ...h.appRef.current,
            taskBrief: event.taskBrief ?? null,
          }
          h.appRef.current = withBrief
          h.onAppChange(withBrief)
        }
        if (!event.isError && event.createPlan) {
          let withPlan = stampPlanFilesOnApp(
            applyCreatePlanIdentityToApp(
              applyCreatePlanOnApp(h.appRef.current, event.createPlan),
              event.createPlan,
            ),
          )
          // Write-first never sealed execute/confirm (plan was not usable yet).
          // Seal host-make now so the native empty-app write gate sees executing
          // + usable before the layout follow-up runs.
          if (
            shouldSendCreatePlanMakeFollowUp({
              usable: hasUsableCreatePlan(withPlan.createPlan),
              executing: isCreateExecuting(withPlan.createPlan),
              confirmed: isCreatePlanConfirmed(withPlan.createPlan),
              emptyStarter: isEmptyStarterApp(withPlan.files),
              // Write-first often stamped revision 0 before the plan existed;
              // any pending write-first latch must resume make for this usable plan.
              awaitingPlanThenMake:
                writeFirstAwaitingRevisionRef.current != null,
              sentRevision: makeFollowUpSentRevisionRef.current,
              revision: withPlan.createPlan?.revision ?? 0,
            })
          ) {
            withPlan = stampPlanFilesOnApp(applyHostMakeOnApp(withPlan))
            pendingContinueMakingRef.current = formatCreatePlanStartPrompt(
              hydrateCreatePlanFromFiles(withPlan.files, withPlan.createPlan) ||
                withPlan.createPlan,
            )
          }
          h.appRef.current = withPlan
          h.onAppChange(withPlan)
          void h.persist(
            withPlan,
            scope.studioBackend.available
              ? { preserveDiskFiles: true }
              : undefined,
          )
        }
        if (
          event.toolName === 'check_preview' &&
          event.previewCheckOk === true
        ) {
          suppressAutofixUntilRef.current = Date.now() + AUTOFIX_SUPPRESS_MS
          setRuntimeErrors([])
          setAutofixNote('')
        }
      },
    }

}
