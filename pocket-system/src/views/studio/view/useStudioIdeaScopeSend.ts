import { studioGenerationBlockReason } from '../../../lib/studio/createOffline.ts'
import { isReplayExemptFromCreateQuota } from '../../../lib/studio/planCreateSendGate.ts'
import { loadSettings } from '../../../lib/settings.ts'
import { useEffect } from 'react'
import type { ChatMessage } from '../../../types.ts'
import { runRequestIdeaFromComposer } from '../../../lib/createGuide/ideaFromRequest.ts'
import { fuseIdeaDirections } from '../../../lib/createGuide/ideaFusion.ts'
import { defaultCompleteIdea } from '../../../lib/createGuide/generateIdea.ts'
import {
  adoptLegacyDirectionOffer,
  legacyDirectionLabel,
} from '../../../lib/createGuide/ideaDirectionSuggestion.ts'
import { ideaAppActionChipId } from '../../../lib/createGuide/ideaAppActions.ts'
import {
  IDEA_CAPABILITY_COMBOS,
  listedIdeaCapabilities,
} from '../../../lib/createGuide/ideaCapabilities'
import { matchCreateImIntent } from '../../../lib/studio/createImIntent.ts'
import {
  rememberTypedCreateBrief,
  paintStudioUserChat,
  dropLastMatchingUserChat,
  shouldMatchCreateImIntentOnSend,
  resolveUseIdeaFromComposer,
  looksLikeAdoptIdeaText,
} from '../../../lib/studio/createImTurns.ts'
import { defaultCreatePage } from '../../../lib/studio/createSurfaces.ts'
import { waitAfterPaint } from '../../../lib/studio/ideaFreezeDebug.ts'
import { requireSessionActions } from '../../../lib/studio/sessionActions.ts'
import {
  createImHint,
  dropIdeaPlaceholder,
  ideaGoalFromCard,
  ideaPlaceholderTitle,
  ideaTitleFromCard,
  isCompletedIdeaCard,
  isIdeaCardPlaceholder,
  lastUserChatContent,
} from '../../../lib/studio/createImTurns.ts'
import { planIdeaCardWrite } from '../../../lib/studio/ideaDiscuss.ts'
import { softErrorMessage } from '../../../lib/diagnostics/userFacingError.ts'

const ideaHandoffClaimed = new Set<string>()
const directionFusionInFlight = new Set<string>()

export async function runDirectionIdeaSupplement(opts: {
  locale: 'zh-CN' | 'en'
  appId: string
  idea: Pick<ChatMessage, 'id' | 'content' | 'nextSteps' | 'actions'>
  messages: readonly ChatMessage[]
  directionLabel: string
  failLabel: string
  abortIdea: () => void
  replaceTranscript: (id: string, patch: { content: string }) => Promise<void>
  appendTranscript: (msg: ChatMessage) => Promise<void>
  onSparkClear?: () => void
  onSparkFail?: (message: string) => void
  complete: NonNullable<Parameters<typeof fuseIdeaDirections>[0]['complete']>
}): Promise<boolean> {
  const appKey = opts.appId.trim()
  if (!appKey || directionFusionInFlight.has(appKey)) return false
  directionFusionInFlight.add(appKey)
  const savedContent = opts.idea.content
  const failVisible = async (message?: string) => {
    const text = (message ?? opts.failLabel).trim() || opts.failLabel
    opts.onSparkFail?.(text)
    await opts.replaceTranscript(opts.idea.id, { content: savedContent })
    await opts.appendTranscript(createImHint(text))
  }
  opts.abortIdea()
  await opts.replaceTranscript(opts.idea.id, {
    content: ideaPlaceholderTitle(opts.locale),
  })
  try {
    const title = ideaTitleFromCard(savedContent)
    const goal = ideaGoalFromCard(savedContent)
    const fused = await fuseIdeaDirections({
      locale: opts.locale,
      title,
      goal,
      secondaries: [opts.directionLabel],
      mode: 'required',
      complete: opts.complete,
    })
    if (!fused.ok) {
      await failVisible()
      return false
    }
    const planned = planIdeaCardWrite(
      opts.messages,
      fused.title,
      fused.goal,
    )
    if (planned.action !== 'upsert' || planned.id !== opts.idea.id) {
      await failVisible()
      return false
    }
    opts.onSparkClear?.()
    await opts.replaceTranscript(planned.id, {
      content: planned.message.content,
    })
    return true
  } catch (err) {
    await failVisible(softErrorMessage(err))
    return false
  } finally {
    directionFusionInFlight.delete(appKey)
  }
}

export function useStudioIdeaScopeSend(studioBag: Record<string, any>) {
  const {
    app,
    appRef,
    composerDraftRef,
    createComposerModeRef,
    createComposerOpenRef,
    createImBarActionList,
    createPage,
    dispatchCreateImIntent,
    ideaHandoff,
    initialDraft,
    draftImages,
    flushScopeChoices,
    ideaActionCatalog,
    ideaScopeOpenRef,
    iterateScopeRef,
    iterateSteerInput,
    localeTag,
    occupancyRef,
    onAppChange,
    appendTranscript,
    replaceTranscript,
    persist,
    pluginHost,
    patchCreateDraft,
    selectedCreateMsgIdRef,
    send,
    sessionActive,
    setSparkError,
    setCreateComposerMode,
    setCreateComposerOpen,
    setCreatePage,
    setCreatePlanQuote,
    setDraft,
    setDraftImages,
    setIdeaScopeOpen,
    setSelectedCreateMsgId,
    showCreateSheet,
    typedBriefRef,
    tr,
  } = studioBag

  const kickRequestIdea = (notes: string) => {
    patchCreateDraft({ ideaNotes: notes })
    setCreatePage('process')
    setCreateComposerOpen(false)
    setCreateComposerMode('chat')
    setSelectedCreateMsgId(null)
    requireSessionActions(pluginHost).abortIdea()
    setSparkError('')
    if (!isReplayExemptFromCreateQuota(appRef.current) &&
        studioGenerationBlockReason(loadSettings()) === 'need-login') {
      void send({ text: notes, asIdea: true, skipBrief: true, skipUserMessage: true })
      return
    }
    void runRequestIdeaFromComposer({
      locale: localeTag === 'en' ? 'en' : 'zh-CN',
      request: notes,
      openIdeaLabel: tr('studio.createIm.openIdeaTool'),
      failLabel: tr('studio.createIm.brainstormFail'),
      appId: appRef.current.id,
      appendTranscript,
      replaceTranscript,
      onFail: (message) => {
        setSparkError(message)
        // kickRequestIdea already switched to the conversation page, so spark
        // UI is hidden — put the soft failure into the transcript too.
        void appendTranscript(createImHint(message))
      },
      dropPlaceholder: async (id) => {
        const dropped = dropIdeaPlaceholder(appRef.current.messages, id)
        if (dropped.length === appRef.current.messages.length) return
        const next = { ...appRef.current, messages: dropped }
        appRef.current = next
        onAppChange(next)
        await persist(next)
      },
    })
  }

  useEffect(() => {
    if (sessionActive === false) return
    if (ideaHandoff !== true) return
    const notes = String(initialDraft ?? '').trim()
    if (!notes) return
    const appId = appRef.current.id
    if (ideaHandoffClaimed.has(appId)) return
    if (lastUserChatContent(appRef.current.messages).trim() === notes) {
      setDraft('')
      composerDraftRef.current = ''
      return
    }
    // Claim only after actions are bound. A throw before this used to stick
    // the id, so the error-boundary retry skipped the idea.
    requireSessionActions(pluginHost).abortIdea()
    ideaHandoffClaimed.add(appId)
    setDraft('')
    composerDraftRef.current = ''
    const painted = paintStudioUserChat(appRef.current, notes)
    if (painted !== appRef.current) {
      appRef.current = painted
      onAppChange(painted)
    }
    kickRequestIdea(notes)
  }, [app.id, ideaHandoff, initialDraft, sessionActive])

  const legacyDirectionKey = app.messages
    .map((row) => {
      const hit = (row.nextSteps ?? []).find((step) => legacyDirectionLabel(step))
      return hit ? `${row.id}:${hit}` : ''
    })
    .filter(Boolean)
    .join('|')

  useEffect(() => {
    if (!legacyDirectionKey) return
    const messages = appRef.current.messages
    let changed = false
    const nextMessages = messages.map((row) => {
      const adopted = adoptLegacyDirectionOffer(row)
      if (!adopted) return row
      changed = true
      return adopted
    })
    if (!changed) return
    const next = { ...appRef.current, messages: nextMessages }
    appRef.current = next
    onAppChange(next)
    void persist(next)
  }, [legacyDirectionKey])

  const sendCreateComposer = () => {
    let composerDraft = composerDraftRef.current
    if (!composerDraft.trim() && typeof document !== 'undefined') {
      const field = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"] .studio-create-sheet-foot textarea',
      )
      if (field instanceof HTMLTextAreaElement && field.value.trim()) {
        composerDraft = field.value
        composerDraftRef.current = field.value
        setDraft(field.value)
      }
    }
    if (composerDraft.trim()) {
      typedBriefRef.current = composerDraft.trim()
      rememberTypedCreateBrief(app.id, composerDraft)
    }
    const iterating = iterateScopeRef.current
    if (
      showCreateSheet &&
      createComposerOpenRef.current &&
      createComposerModeRef.current === 'notes'
    ) {
      const notes = composerDraft.trim()
      patchCreateDraft({ ideaNotes: notes })
      setCreatePlanQuote(null)
      // Idea brief: send asks for an idea (same as chat-mode path below).
      // Do not restore-and-bail — that made typed requirements look dead.
      if (createPage === 'idea') {
        if (!notes) return
        setDraft('')
        composerDraftRef.current = ''
        setCreateComposerMode('chat')
        const paintedNotes = paintStudioUserChat(appRef.current, notes)
        if (paintedNotes !== appRef.current) {
          appRef.current = paintedNotes
          onAppChange(paintedNotes)
        }
        flushScopeChoices()
        kickRequestIdea(notes)
        return
      }
      // Process / plan / preview: leave notes mode, then fall through so the
      // typed requirement still sends instead of only closing the surface.
      setCreateComposerMode('chat')
      if (createPage !== 'process') {
        setCreateComposerOpen(false)
      }
      if (!notes && draftImages.length === 0) return
    }
    if (
      showCreateSheet &&
      createPage === 'idea' &&
      !ideaScopeOpenRef.current
    ) {
      const notes = composerDraft.trim()
      if (!notes) return
      patchCreateDraft({ ideaNotes: notes })
      setDraft('')
      composerDraftRef.current = ''
      const paintedBrief = paintStudioUserChat(appRef.current, notes)
      if (paintedBrief !== appRef.current) {
        appRef.current = paintedBrief
        onAppChange(paintedBrief)
      }
      flushScopeChoices()
      kickRequestIdea(notes)
      return
    }
    if (showCreateSheet) {
      const images = draftImages.slice()
      const typed = iterateSteerInput().trim() || composerDraft.trim()
      if (typed) {
        setDraft('')
        composerDraftRef.current = ''
        setDraftImages([])
        setCreatePlanQuote(null)
        const painted = paintStudioUserChat(
          appRef.current,
          typed,
          images.length ? images : undefined,
        )
        if (painted !== appRef.current) {
          appRef.current = painted
          onAppChange(painted)
        }
      }
      const undoTyped = () => {
        if (!typed) return
        const dropped = dropLastMatchingUserChat(appRef.current, typed)
        if (dropped === appRef.current) return
        appRef.current = dropped
        onAppChange(dropped)
      }
      const finishCreateSend = async () => {
        if (typed) await waitAfterPaint()
      const matched = matchCreateImIntent(composerDraft, [
        ...createImBarActionList,
        ...listedIdeaCapabilities().map((cap) => ({
          id: `cap:${cap.id}`,
          label: localeTag === 'en' ? cap.titleEn : cap.titleZh,
        })),
        ...IDEA_CAPABILITY_COMBOS.map((combo) => ({
          id: `combo:${combo.id}`,
          label: localeTag === 'en' ? combo.titleEn : combo.titleZh,
        })),
        ...ideaActionCatalog.flatMap((action) => [
          {
            id: ideaAppActionChipId(action.key),
            label: action.label,
          },
          {
            id: ideaAppActionChipId(action.key),
            label: `${action.appName} ${action.label}`,
          },
        ]),
      ])
      // Command intents stay available while iterating scope; other chips still
      // yield to free-text brief when iterateScope is open.
      const matchBarIntents = shouldMatchCreateImIntentOnSend({
        iterateScope: iterating,
      })
      const clearComposer = () => {
        setDraft('')
        composerDraftRef.current = ''
        setCreatePlanQuote(null)
      }
      if (matched?.intent === 'use_idea') {
        const idea = resolveUseIdeaFromComposer(
          appRef.current.messages,
          selectedCreateMsgIdRef.current,
          composerDraft,
        )
        if (idea) {
          undoTyped()
          selectedCreateMsgIdRef.current = idea.id
          setSelectedCreateMsgId(idea.id)
          dispatchCreateImIntent(matched)
          clearComposer()
          return
        }
        // Matched alias but no adoptable card — keep text for free-text brief.
      }
      if (!matched && looksLikeAdoptIdeaText(composerDraft)) {
        const idea = resolveUseIdeaFromComposer(
          appRef.current.messages,
          selectedCreateMsgIdRef.current,
          composerDraft,
        )
        if (idea) {
          undoTyped()
          selectedCreateMsgIdRef.current = idea.id
          setSelectedCreateMsgId(idea.id)
          dispatchCreateImIntent({
            intent: 'use_idea',
            actionId: 'use_idea',
            label: composerDraft.trim(),
          })
          clearComposer()
          return
        }
      }
      if (
        matched?.intent === 'start_making' ||
        matched?.intent === 'lucky' ||
        matched?.intent === 'fork_idea'
      ) {
        undoTyped()
        dispatchCreateImIntent(matched)
        clearComposer()
        return
      }
      if (matched && matchBarIntents) {
        undoTyped()
        dispatchCreateImIntent(matched)
        clearComposer()
        return
      }
      if (matchBarIntents && ideaScopeOpenRef.current) {
        setIdeaScopeOpen(false)
        ideaScopeOpenRef.current = false
        setCreatePage((cur) =>
          cur === 'idea' ? defaultCreatePage(occupancyRef.current) : cur,
        )
      }
      void (typed
        ? send({
            text: typed,
            images: images.length ? images : undefined,
            skipUserMessage: true,
          })
        : send())
      }
      void finishCreateSend()
      return
    }
    // Plain modify sends stay the user's words (+ plan quote). Do not prefix
    // remembered purpose / capability / prefs — that belongs on iterate_confirm.
    const text = iterateSteerInput().trim() || undefined
    setCreatePlanQuote(null)
    void (text ? send({ text }) : send())
  }
  /**
   * Tap on a follow-up. directionOffer rewrites the idea card in place.
   * Other steps paint a user turn, then send, without bar-intent matching.
   */
  const sendCreateNextStep = (text: string, directionOffer?: string) => {
    const directionLabel = directionOffer?.trim() ?? ''
    if (directionLabel) {
      const locale = localeTag === 'en' ? 'en' : 'zh-CN'
      const ideaRows = [...appRef.current.messages].reverse()
      const idea = ideaRows.find(
        (row) =>
          row.role === 'assistant' &&
          row.kind === 'idea' &&
          isCompletedIdeaCard(row),
      )
      const failLabel = tr('studio.createIm.brainstormFail')
      if (!idea) {
        const pending = ideaRows.find(
          (row) =>
            row.role === 'assistant' &&
            row.kind === 'idea' &&
            isIdeaCardPlaceholder(row.content),
        )
        if (pending) return
        setSparkError(failLabel)
        void appendTranscript(createImHint(failLabel))
        return
      }
      void runDirectionIdeaSupplement({
        locale,
        appId: appRef.current.id,
        idea,
        messages: appRef.current.messages,
        directionLabel,
        failLabel,
        abortIdea: () => requireSessionActions(pluginHost).abortIdea(),
        replaceTranscript,
        appendTranscript,
        onSparkClear: () => setSparkError(''),
        onSparkFail: (message) => setSparkError(message),
        complete: async (call) =>
          defaultCompleteIdea({
            messages: call.messages,
            signal: call.signal,
            temperature: call.temperature,
            appId: appRef.current.id,
          }),
      })
      return
    }
    const typed = text.trim()
    if (!typed) return
    const painted = paintStudioUserChat(appRef.current, typed)
    if (painted !== appRef.current) {
      appRef.current = painted
      onAppChange(painted)
    }
    void waitAfterPaint().then(() => send({ text: typed, skipUserMessage: true }))
  }
  return { sendCreateComposer, sendCreateNextStep }
}
