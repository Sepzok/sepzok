import { offersOfficialLogin, aiGuidance } from '../lib/firstRun/aiGuidance.ts'
/**
 * Light-app idea generation and plan confirm.
 * Talks to the host only through the published create-session runtime.
 */
import { newId } from '../lib/id'
import { ApiConfigError } from '../lib/chatClient'
import { recordAndSoftParts } from '../lib/diagnostics/userFacingError'
import {
  blockedIdeaPointsSnapshot,
  ideaQuotaPointsSnapshot,
} from '../lib/createGuide/ideaPointsGate.ts'
import { getLocale } from '../lib/i18n/runtime.ts'
import { ideaPriorCount } from '../lib/createGuide/generateIdea.ts'
import {
  buildRequestIdeaMessage,
  generateIdeaFromRequest,
  pickHostDirectionNextStep,
} from '../lib/createGuide/ideaFromRequest.ts'
import {
  applyCreatePlanIdentityToApp,
  applyCreatePlanSubmitOnApp,
  applyCreatePrefOrientationOnApp,
  createMakePhase,
  createPlanSubmitPending,
  formatCreatePlanConfirmTranscript,
  formatCreatePlanStartPrompt,
  formatCreatePlanSubmitPrompt,
  formatCreatePlanWriteFirstPrompt,
  hasUsableCreatePlan,
  isCreateExecuteRequested,
  isCreateExecuting,
  isCreatePlanChatConfirmAsk,
  isCreatePlanConfirmed,
  seedCreatePlanOnApp,
  shouldHostMakeCreatePlan,
} from '../lib/studio/createPlan.ts'
import { applyHostAdoptOnApp, applyHostMakeOnApp } from '../lib/studio/studioEvents/index.ts'
import { hydrateCreatePlanFromFiles, stampPlanFilesOnApp } from '../lib/studio/planSync.ts'
import { isEmptyStarterApp } from '../lib/studio/emptyStarter.ts'
import { noteCreateConfirm } from '../lib/studio/createProbe.ts'
import {
  loadCreatePlanAutoMakePref,
  shouldResendCreatePlanMake,
  shouldSendCreatePlanMakeFollowUp,
} from '../lib/studio/createPlanAutoMake.ts'
import {
  adoptMakeChoiceContent,
  buildIdeaCardText,
  buildIdeaPlaceholderCard,
  collectIdeaUserNotes,
  collectPriorIdeaExclusions,
  createChoiceMessage,
  createImHint,
  dropIdeaPlaceholder,
  formatUseIdeaAgentText,
  formatUseIdeaTranscript,
  hasIdeaAdoptAfter,
  ideaTitleFromCard,
  isCompletedIdeaCard,
  isIdeaHistorySkipLabel,
  lastUserChatContent,
  paintStudioUserChat,
  readForegroundComposerText,
  recallTypedCreateBrief,
  rememberTypedCreateBrief,
} from '../lib/studio/createImTurns.ts'
import { ideaFreezeLog, waitAfterPaint } from '../lib/studio/ideaFreezeDebug.ts'
import { isCreateStartMakeAsk, latestCompletedIdea } from '../lib/studio/ideaDiscuss.ts'
import { appendMessageToApp, enqueuePersistChain } from '../lib/studioPersist.ts'
import { alreadyHasSoftError } from '../lib/studio/studioFailHint.ts'
import { shouldHoldCreateNoteFlush } from '../lib/studio/createNoteQueue.ts'
import { isStudioNeedLoginError } from '../lib/studio/createOffline.ts'
import { hasOpenPrompt, studioLoginPromptFields } from '../lib/studio/transcriptPrompts.ts'
import {
  type CreateSessionHost,
  type CreateSessionRuntime,
} from '../lib/studio/createSessionRuntime.ts'
import type { ChatMessage } from '../types'

function newMsg(
  role: ChatMessage['role'],
  content: string,
  extra?: Pick<
    ChatMessage,
    'kind' | 'detail' | 'promptPurpose' | 'actions' | 'askOptions' | 'askPurpose'
  >,
): ChatMessage {
  const kind =
    extra?.kind ??
    (role === 'user' || role === 'assistant' ? ('chat' as const) : undefined)
  const detail = extra?.detail?.trim()
  return {
    id: newId('msg'),
    role,
    content,
    createdAt: Date.now(),
    ...(kind ? { kind } : {}),
    ...(detail ? { detail } : {}),
    ...(extra?.promptPurpose ? { promptPurpose: extra.promptPurpose } : {}),
    ...(extra?.actions?.length ? { actions: extra.actions } : {}),
    ...(extra?.askOptions?.length ? { askOptions: extra.askOptions } : {}),
    ...(extra?.askPurpose ? { askPurpose: extra.askPurpose } : {}),
  }
}

function appendNeedLoginPrompt(
  h: Pick<CreateSessionHost, 'tr' | 'app' | 'appRef'>,
): ChatMessage | null {
  const messages = h.appRef?.current?.messages ?? h.app.messages
  if (hasOpenPrompt(messages, 'setup')) return null
  const guide = offersOfficialLogin() ? null : aiGuidance()
  const fields = studioLoginPromptFields(
    h.tr(guide ? guide.body : 'studio.prompt.needLogin.body'),
    h.tr(guide ? guide.action : 'settings.online.preferCloud.officialLogin'),
  )
  return newMsg('assistant', fields.content, fields)
}

function ideaExclusionsForHost(
  h: Pick<CreateSessionHost, 'getIdeaLuckyResetAt'>,
  messages: ChatMessage[],
) {
  const all = collectPriorIdeaExclusions(messages)
  const fresh = collectPriorIdeaExclusions(messages, h.getIdeaLuckyResetAt?.() ?? 0)
  return {
    titles: all.titles,
    goals: all.goals,
    freshnessPriorCount: ideaPriorCount(fresh.titles, fresh.goals),
  }
}

export function abortCreateIdea(rt: CreateSessionRuntime) {
  rt.ideaAbortRef.current?.abort()
  rt.ideaAbortRef.current = null
  rt.ideaBusyRef.current = false
  rt.setIdeaBusy(false)
}

export async function startCreateIdea(
  rt: CreateSessionRuntime,
  label: string,
  typedDraft?: string,
  opts?: { autoMake?: boolean; adoptSeed?: boolean; previewOnly?: boolean },
) {
  if (rt.ideaBusyRef.current) return
  rt.ideaAbortRef.current?.abort()
  const ac = new AbortController()
  rt.ideaAbortRef.current = ac
  rt.ideaBusyRef.current = true
  const kick = () => {
    void runCreateIdea(rt, label, typedDraft, ac, opts)
  }
  queueMicrotask(kick)
}

async function runCreateIdea(
  rt: CreateSessionRuntime,
  label: string,
  typedDraft: string | undefined,
  ac: AbortController,
  opts?: { autoMake?: boolean; adoptSeed?: boolean; previewOnly?: boolean },
) {
  const h = rt.hostRef.current
  if (ac.signal.aborted) {
    if (rt.ideaAbortRef.current === ac) {
      rt.ideaAbortRef.current = null
      rt.ideaBusyRef.current = false
    }
    return
  }
  rt.setIdeaBusy(true)
  const text = label.trim()
  const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
  const previewOnly = opts?.previewOnly === true
  h.setComposerError('')
  // Flush putApp can hang under e2e load. Do not await the chain — abandon
  // it, paint the idea card sync, then persist with a clobber guard.
  h.persistChain.current = Promise.resolve()
  const prior = ideaExclusionsForHost(h, h.appRef.current.messages)
  const boardEx = h.getInspireBoardExclusions?.()
  if (boardEx) {
    for (const title of boardEx.titles) {
      const t = title.trim()
      if (t && !prior.titles.includes(t)) prior.titles.push(t)
    }
    for (const goal of boardEx.goals) {
      const g = goal.trim()
      if (g && !prior.goals.includes(g)) prior.goals.push(g)
    }
  }
  const historyNotes = collectIdeaUserNotes(h.appRef.current.messages)
  const typed = typedDraft?.trim() || ''
  const opinion =
    typed && !isIdeaHistorySkipLabel(typed) && !historyNotes.includes(typed)
      ? typed
      : undefined
  const willGenerate = !(opts?.adoptSeed === true && text)
  if (willGenerate) {
    const preBlock = blockedIdeaPointsSnapshot('create', h.appRef.current)
    if (preBlock) {
      h.setSparkPointsBlock?.(preBlock)
      if (rt.ideaAbortRef.current === ac) {
        rt.ideaAbortRef.current = null
        rt.ideaBusyRef.current = false
        rt.setIdeaBusy(false)
      }
      return
    }
    h.setSparkPointsBlock?.(null)
  }
  let placeholder: ChatMessage | null = null
  /** Inspire「开始制作」+ autoMake: one user bubble with body, then host-make. */
  const adoptAndMake =
    opts?.adoptSeed === true && opts?.autoMake === true && Boolean(text)
  if (!previewOnly) {
    let next = h.appRef.current
    if (adoptAndMake) {
      const typedNow = readForegroundComposerText()
      if (typedNow) rememberTypedCreateBrief(h.appRef.current.id, typedNow)
      const remembered =
        typed ||
        typedNow ||
        recallTypedCreateBrief(h.appRef.current.id, { allowRecent: true })
      const notes =
        remembered ||
        h.getCreateDraft?.()?.ideaNotes?.trim() ||
        lastUserChatContent(h.appRef.current.messages)
      if (notes) next = paintStudioUserChat(next, notes)
      const choiceContent = adoptMakeChoiceContent({
        label: locale === 'en' ? 'Start making' : '开始制作',
        ideaContent: text,
        locale,
        notes,
      })
      next = appendMessageToApp(
        next,
        createChoiceMessage({ source: 'idea', content: choiceContent }),
      )
      h.appRef.current = next
      h.onAppChange(next)
      h.persistChain.current = enqueuePersistChain(
        h.persistChain.current,
        async () => {
          const before = h.appRef.current
          const stamped = await h.persist(before)
          if (h.appRef.current.messages !== before.messages) {
            h.appRef.current = {
              ...h.appRef.current,
              updatedAt: Math.max(
                h.appRef.current.updatedAt,
                stamped.updatedAt,
              ),
            }
            h.onAppChange(h.appRef.current)
            return
          }
          h.appRef.current = stamped
          h.onAppChange(stamped)
        },
      )
      ideaFreezeLog('inspire-adopt-make', {
        messageCount: h.appRef.current.messages.length,
      })
    } else {
      const choiceContent =
        opts?.adoptSeed === true && text
          ? formatUseIdeaTranscript(
              locale === 'en' ? 'Start making' : '开始制作',
              ideaTitleFromCard(text),
              locale,
            )
          : text
      if (choiceContent && !isIdeaHistorySkipLabel(choiceContent)) {
        next = appendMessageToApp(
          next,
          createChoiceMessage({ source: 'idea', content: choiceContent }),
        )
      }
      placeholder = buildIdeaPlaceholderCard(locale)
      next = appendMessageToApp(next, placeholder)
      h.appRef.current = next
      h.onAppChange(next)
      h.persistChain.current = enqueuePersistChain(
        h.persistChain.current,
        async () => {
          const before = h.appRef.current
          const stamped = await h.persist(before)
          if (h.appRef.current.messages !== before.messages) {
            h.appRef.current = {
              ...h.appRef.current,
              updatedAt: Math.max(
                h.appRef.current.updatedAt,
                stamped.updatedAt,
              ),
            }
            h.onAppChange(h.appRef.current)
            return
          }
          h.appRef.current = stamped
          h.onAppChange(stamped)
        },
      )
      ideaFreezeLog('placeholder', {
        id: placeholder.id,
        content: placeholder.content,
        messageCount: h.appRef.current.messages.length,
      })
    }
  } else {
    // Keep prior inspire ideas; the next card appends when generation finishes.
    ideaFreezeLog('inspire-preview', { messageCount: h.appRef.current.messages.length })
  }
  await waitAfterPaint()
  ideaFreezeLog('after-paint')
  ideaFreezeLog('before-generate')
  const dropPlaceholder = () => {
    if (!placeholder) return h.appRef.current
    const dropped = {
      ...h.appRef.current,
      messages: dropIdeaPlaceholder(h.appRef.current.messages, placeholder.id),
    }
    h.appRef.current = dropped
    h.onAppChange(dropped)
    return dropped
  }
  let failHint: { message: string; detail?: string } | null = null
  let autoMakeOk = false
  let kickAdoptMake: string | null = null
  try {
    // Selected brainstorm mix card: keep that title+body; do not regenerate.
    if (opts?.adoptSeed === true && text) {
      if (ac.signal.aborted) {
        if (previewOnly) return
        const dropped = dropPlaceholder()
        void rt.persist(dropped)
        return
      }
      if (previewOnly) {
        h.setInspireIdeaPreview?.(text)
      } else if (adoptAndMake) {
        // User bubble already has adopt + body; start making without「开始做」.
        kickAdoptMake = text
      } else if (placeholder) {
        await h.replaceTranscript(placeholder.id, { content: text })
        autoMakeOk = opts?.autoMake === true
      }
    } else {
      const draft = h.getCreateDraft?.()
      const notes = draft?.ideaNotes?.trim() || ''
      const request = (opinion || notes || text).trim()
      if (!request) throw new Error('idea_no_request')
      const avoid = [...prior.titles, ...prior.goals]
        .map((row) => row.trim())
        .filter(Boolean)
        .slice(0, 8)
      const requestText = avoid.length
        ? `${request}\n${
            locale === 'en' ? 'Do not repeat these ideas:' : '不要重复这些想法：'
          }\n${avoid.join('\n')}`
        : request
      const idea = await generateIdeaFromRequest({
        locale,
        request: requestText,
        signal: ac.signal,
        createSessionAppId: h.appRef.current.id,
      })
      if (ac.signal.aborted) {
        if (previewOnly) return
        const dropped = dropPlaceholder()
        void rt.persist(dropped)
        return
      }
      if (previewOnly) {
        h.setInspireIdeaPreview?.(buildIdeaCardText(idea.title, idea.goal))
      } else if (placeholder) {
        const picked = pickHostDirectionNextStep({
          locale,
          salt: Date.now(),
          usedText: `${idea.title}\n${idea.goal}`,
        })
        dropPlaceholder()
        await h.appendTranscript(
          buildRequestIdeaMessage({
            locale,
            title: idea.title,
            goal: idea.goal,
            openIdeaLabel: h.tr('studio.createIm.openIdeaTool'),
            nextSteps: picked.nextSteps,
            directionOffer: picked.offer ?? undefined,
          }),
        )
      }
      autoMakeOk = opts?.autoMake === true && !previewOnly
    }
  } catch (err) {
    if (
      ac.signal.aborted ||
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError')
    ) {
      if (!previewOnly) {
        const dropped = dropPlaceholder()
        void rt.persist(dropped)
      }
      return
    }
    if (isStudioNeedLoginError(err)) {
      if (previewOnly) {
        h.setComposerError(h.tr(offersOfficialLogin() ? 'studio.prompt.needLogin.body' : aiGuidance().body))
        return
      }
      const dropped = dropPlaceholder()
      const loginMsg = appendNeedLoginPrompt({ ...h, app: dropped })
      if (loginMsg) {
        const hinted = appendMessageToApp(dropped, loginMsg)
        h.appRef.current = hinted
        h.onAppChange(hinted)
        void rt.persist(hinted)
      } else {
        void rt.persist(dropped)
      }
      return
    }
    const quotaSnap = await ideaQuotaPointsSnapshot(err)
    if (quotaSnap) {
      h.setSparkPointsBlock?.(quotaSnap)
      if (previewOnly) {
        h.setComposerError('')
        return
      }
      const dropped = dropPlaceholder()
      void rt.persist(dropped)
      return
    }
    const parts = recordAndSoftParts(err, {
      kind: 'agent_loop',
      appId: h.app.id,
      appName: h.app.name,
      tags: ['create-idea'],
      record: !(err instanceof ApiConfigError),
    })
    if (previewOnly) {
      h.setComposerError(parts.message)
      return
    }
    const dropped = dropPlaceholder()
    if (!alreadyHasSoftError(dropped.messages, parts.message)) {
      failHint = {
        message: parts.message,
        detail: parts.detail,
      }
    } else {
      void rt.persist(dropped)
    }
  } finally {
    if (rt.ideaAbortRef.current === ac) {
      rt.ideaAbortRef.current = null
      rt.ideaBusyRef.current = false
      rt.setIdeaBusy(false)
    }
  }
  if (failHint) {
    const hinted = appendMessageToApp(
      h.appRef.current,
      createImHint(
        failHint.message,
        failHint.detail ? { detail: failHint.detail } : undefined,
      ),
    )
    h.appRef.current = hinted
    h.onAppChange(hinted)
    void rt.persist(hinted)
    return
  }
  // Inspire adopt+make: one user bubble, then the agent writes the plan.
  // Remembered auto start seals make. Ask / manual leave the plan foot in charge.
  if (kickAdoptMake && !ac.signal.aborted) {
    const autoStart = loadCreatePlanAutoMakePref().mode === 'auto'
    confirmCreatePlan(rt, {
      ideaContent: kickAdoptMake,
      hostMake: autoStart,
      skipConfirmTranscript: true,
    })
    return
  }
  // Start making: host-make execute (no ideaContent → not「就用这个」adopt).
  if (autoMakeOk && !ac.signal.aborted) {
    confirmCreatePlan(rt)
  }
}
export function confirmCreatePlan(
  rt: CreateSessionRuntime,
  opts?: {
  ideaContent?: string
  resume?: boolean
  adoptIdea?: boolean
  hostMake?: boolean
  skipConfirmTranscript?: boolean
}): boolean {
const h = rt.hostRef.current
const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
const trimmedIdeaContent = opts?.ideaContent?.trim() ?? ''
const idea =
  (trimmedIdeaContent
    ? h.appRef.current.messages.find(
        (row) =>
          isCompletedIdeaCard(row) &&
          row.content.trim() === trimmedIdeaContent,
      )
    : undefined) ?? latestCompletedIdea(h.appRef.current.messages)
const ideaContent =
  trimmedIdeaContent ||
  idea?.content ||
  lastUserChatContent(h.appRef.current.messages)
noteCreateConfirm(h.appRef.current.id)
const already = isCreatePlanConfirmed(h.appRef.current.createPlan)
const pending = createPlanSubmitPending(h.appRef.current.createPlan)
const hostMake =
  opts?.hostMake === true ||
  shouldHostMakeCreatePlan({
    ideaContent: trimmedIdeaContent,
    alreadyConfirmed: already,
    alreadyExecuting: isCreateExecuteRequested(h.appRef.current.createPlan),
    adoptIdea: Boolean(opts?.adoptIdea),
  })

// Host make preference owns start — drop leftover start-make chips so the
// start prompt is not held forever behind awaitingUser.
const leftoverAsk = h.appRef.current.pendingAsk
const leftoverLive = rt.liveAskRef.current || h.appRef.current.liveAsk
const dropStartAsk = (
  ask:
    | {
        optionActions?: string[]
        purpose?: string
        question?: string
        options?: string[]
      }
    | null
    | undefined,
) =>
  Boolean(
    ask &&
      (isCreateStartMakeAsk(ask.optionActions, ask.purpose || 'choice') ||
        isCreatePlanChatConfirmAsk(ask)),
  )
if (dropStartAsk(leftoverAsk) || dropStartAsk(leftoverLive)) {
  h.appRef.current = {
    ...h.appRef.current,
    pendingAsk: null,
    liveAsk: null,
  }
  rt.setAwaitingUser(false)
  rt.setLiveAsk(null)
}

const applyConfirmed = () => {
  let next = hostMake
    ? seedCreatePlanOnApp(h.appRef.current, {
        text: ideaContent,
        recap: rt.lastBriefRecapRef.current,
      })
    : applyHostAdoptOnApp(h.appRef.current, ideaContent)
  const fromFiles = hydrateCreatePlanFromFiles(next.files, next.createPlan)
  if (fromFiles && fromFiles !== next.createPlan) {
    next = { ...next, createPlan: fromFiles }
  }
  if (already && pending) {
    next = applyCreatePlanIdentityToApp(next, next.createPlan)
    next = applyCreatePlanSubmitOnApp(
      next,
      h.tr('studio.createPlan.submitted'),
    )
  } else if (hostMake) {
    next = applyHostMakeOnApp(next)
  }
  const draft = h.getCreateDraft?.()
  next = applyCreatePrefOrientationOnApp(next, draft?.answers?.orientation)
  next = stampPlanFilesOnApp(next)
  if (next !== h.appRef.current) {
    h.appRef.current = next
    h.onAppChange(next)
    void h.persist(next)
  }
  return next
}

const sendResume = (
  next: typeof h.appRef.current,
  adoptTitle?: string,
) => {
  if (opts?.resume === false) return true
  const followRev = next.createPlan?.revision ?? 0
  const needFollow = shouldSendCreatePlanMakeFollowUp({
    usable: hasUsableCreatePlan(next.createPlan),
    executing: isCreateExecuting(next.createPlan),
    confirmed: isCreatePlanConfirmed(next.createPlan),
    emptyStarter: isEmptyStarterApp(next.files),
    awaitingPlanThenMake: rt.writeFirstAwaitingRevisionRef.current != null,
    sentRevision: rt.makeFollowUpSentRevisionRef.current,
    revision: followRev,
  })
  const phase = createMakePhase({
    files: next.files,
    plan:
      hydrateCreatePlanFromFiles(next.files, next.createPlan) ||
      next.createPlan,
    makeRequested: rt.writeFirstAwaitingRevisionRef.current != null,
  })
  const retryMake = shouldResendCreatePlanMake({
    phase,
    alreadyConfirmed: already,
    pendingSubmit: pending,
    followUpDue: needFollow,
  })
  if (already && !pending && !needFollow && !retryMake) return true
  const prompt =
    already && pending
      ? formatCreatePlanSubmitPrompt(next.createPlan)
      : needFollow || hostMake
        ? formatCreatePlanStartPrompt(
            hydrateCreatePlanFromFiles(next.files, next.createPlan) ||
              next.createPlan,
          )
        : [
            formatUseIdeaAgentText(ideaContent, locale),
            formatCreatePlanWriteFirstPrompt(next.createPlan),
          ]
            .filter(Boolean)
            .join('\n')
  if (!prompt) return true
  const sendingWriteFirst =
    hostMake &&
    !needFollow &&
    !hasUsableCreatePlan(
      hydrateCreatePlanFromFiles(next.files, next.createPlan) ||
        next.createPlan,
    )
  if (opts?.skipConfirmTranscript !== true && !needFollow) {
    const usable = hasUsableCreatePlan(next.createPlan)
    const title = adoptTitle?.trim() ?? ''
    void h.appendTranscript(
      createChoiceMessage({
        source: title ? 'idea' : already ? 'plan' : 'brief',
        content: formatCreatePlanConfirmTranscript({
          adoptTitle: title,
          usable,
          executing: isCreateExecuting(next.createPlan),
          submitting: already && pending,
          locale,
        }),
      }),
    )
  }
  if (
    shouldHoldCreateNoteFlush({
      busy: rt.busyRef.current,
      awaitingUser: rt.awaitingUserRef.current,
    })
  ) {
    if (needFollow || retryMake) rt.pendingContinueMakingRef.current = prompt
    else rt.pendingCreatePlanSubmitRef.current = prompt
    if (sendingWriteFirst) rt.markWriteFirstAwaiting(followRev)
    return true
  }
  if (needFollow || (hasUsableCreatePlan(next.createPlan) && hostMake)) {
    rt.lockMakeFollowUp(followRev)
  } else if (sendingWriteFirst) {
    rt.markWriteFirstAwaiting(followRev)
  }
  void rt.send({
    text: prompt,
    skipUserMessage: true,
    skipCustomWrap: true,
    skipBrief: true,
    asModify: already,
  })
  return true
}

if (idea && !hasIdeaAdoptAfter(h.appRef.current.messages, idea.id)) {
  return sendResume(
    applyConfirmed(),
    ideaTitleFromCard(ideaContent),
  )
}
return sendResume(applyConfirmed())
}

export function confirmHostMake(rt: CreateSessionRuntime): boolean {
  return confirmCreatePlan(rt, { hostMake: true })
}

export { confirmCreatePlanAfterReplay } from '../lib/studio/confirmCreatePlanAfterReplay.ts'
