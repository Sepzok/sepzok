import { useCallback } from 'react'
import {
  themeStartMixIdeaSeed,
  mixIdeaCardText,
} from '../../../lib/createGuide/brainstormKeywords.ts'
import {
  invokeActionKeysFromDraft,
  parseIdeaAppActionChipId,
  applyInvokeActionPick,
} from '../../../lib/createGuide/ideaAppActions.ts'
import {
  ideaCapabilityIdsFromDraft,
  applyCapabilityScopePick,
  ideaCapabilityLane,
  ideaCapabilityComboById,
  type IdeaCapabilityId,
} from '../../../lib/createGuide/ideaCapabilities'
import {
  writeKeptIdeas,
  keepIdeaSpot,
  loadKeptIdeas,
} from '../../../lib/createGuide/ideaKeep.ts'
import { defaultFormForDomain } from '../../../lib/createGuide/taxonomyCore.ts'
import {
  ideaCategoriesForGuide,
  storeCategoryLabel,
  topicsForCategories,
  storeTopicLabel,
  isCustomStoreId,
  CUSTOM_STORE_ID,
  type IdeaCategoryId,
} from '../../../lib/createGuide/topics'
import { shouldOfferCloudSetupAtCreate } from '../../../lib/intlSetup/cloudSetup.ts'
import { shouldConfirmPlanOnStartMaking } from '../../../lib/studio/createImCommands.ts'
import type { ResolvedCreateImIntent } from '../../../lib/studio/createImIntent.ts'
import {
  listAdoptableIdeaCards,
  resolveUseIdeaMessage,
  ideaTitleFromCard,
  ideaGoalFromCard,
  pruneTopicIdsForCategories,
  ideaTopicIdsFromDraft,
  ideaCategoryIdsFromDraft,
  hasCompletedIdeaCard,
  resolveLuckyTap,
  canFireLucky,
  readForegroundComposerText,
  recallTypedCreateBrief,
  rememberTypedCreateBrief,
  shouldCloseIdeaScopeOnIntent,
  applyScopePick,
} from '../../../lib/studio/createImTurns.ts'
import { hasUsableCreatePlan } from '../../../lib/studio/createPlan.ts'
import type { CREATE_PREF_DEFS } from '../../../lib/studio/createPrefs.ts'
import { defaultCreatePage } from '../../../lib/studio/createSurfaces.ts'
import { requireSessionActions } from '../../../lib/studio/sessionActions.ts'

export function useStudioCreateImDispatch(studioBag: Record<string, any>) {
  const {
    appRef,
    appendTranscript,
    applyIdeaScopeCollapse,
    clearInspireSelection,
    closeIdeaScope,
    composerDraftRef,
    confirmCreateBrief,
    createComposerModeRef,
    createComposerOpenRef,
    createDraftRef,
    createPage,
    flushScopeChoices,
    formatIterateSteer,
    ideaScopeMultiRef,
    ideaScopeOpenRef,
    inspireBoardCardsRef,
    inspirePickRef,
    iterateScopeRef,
    iterateSteerInput,
    localeTag,
    occupancyRef,
    onForkCreate,
    openIdeaScope,
    patchCreateDraft,
    persistDraftActionFlags,
    pickTeachingExample,
    pluginHost,
    prefHintsFromDraft,
    rememberIdeaLuckyScope,
    runBrainstorm,
    runNextIdeaSpot,
    scrollInspireIdeasToTop,
    selectedCreateMsgIdRef,
    send,
    setCloudSetupOpen,
    setCreateComposerMode,
    setCreateComposerOpen,
    setCreatePage,
    setCreatePlanQuote,
    setDraft,
    setIdeaBenchOverlay,
    setIdeaScopeCapGroupId,
    setIdeaScopeOpen,
    setIdeaScopePrefDimId,
    setIdeaScopeTab,
    setInspireBoardCards,
    setInspirePick,
    setKeptIdeas,
    setScopeSupplementOpen,
    setSelectedCreateMsgId,
    setSparkBusy,
    sparkAbortRef,
    sparkBoardRef,
    topicGuide,
    tr,
    typedBriefRef,
  } = studioBag

  const dispatchCreateImIntent = useCallback(
    (resolved: ResolvedCreateImIntent) => {
      if (resolved.actionId.startsWith('example:')) {
        pickTeachingExample(resolved.actionId.slice('example:'.length))
        setSelectedCreateMsgId(null)
        return
      }
      // Idea-phase「开始制作」always uses start_create. Legacy start_making id /
      // typed alias only confirms when a usable plan already exists.
      const effectiveActionId =
        resolved.intent === 'start_making' &&
        resolved.actionId !== 'start_create' &&
        !shouldConfirmPlanOnStartMaking(
          hasUsableCreatePlan(appRef.current.createPlan),
        )
          ? 'start_create'
          : resolved.actionId
      if (effectiveActionId === 'start_create') {
        if (iterateScopeRef.current) {
          setSelectedCreateMsgId(null)
          return
        }
        // Typed「开始制作」with a session idea → same as use_idea (confirm to make).
        const adoptable = listAdoptableIdeaCards(appRef.current.messages)
        if (adoptable.length) {
          const idea = resolveUseIdeaMessage(
            appRef.current.messages,
            selectedCreateMsgIdRef.current,
          )
          if (idea) {
            requireSessionActions(pluginHost).confirmPlan({ ideaContent: idea.content })
          }
          setSelectedCreateMsgId(null)
          return
        }
        // No idea yet: ask for one from notes. Do not auto-make from scope leftovers.
        const liveNotes =
          createComposerModeRef.current === 'notes' ||
          (createPage === 'idea' && !ideaScopeOpenRef.current)
            ? composerDraftRef.current.trim()
            : ''
        const notesOnly =
          (createDraftRef.current.ideaNotes ?? '').trim() || liveNotes
        if (liveNotes && liveNotes !== (createDraftRef.current.ideaNotes ?? '').trim()) {
          patchCreateDraft({ ideaNotes: liveNotes })
        }
        if (!notesOnly) {
          setSelectedCreateMsgId(null)
          return
        }
        flushScopeChoices()
        setDraft('')
        composerDraftRef.current = ''
        // Idea page: land the brief on the spot card; user confirms to make.
        if (createPage === 'idea') {
          if (!ideaScopeOpenRef.current) {
            openIdeaScope({ preserve: true })
          }
          runNextIdeaSpot()
          setSelectedCreateMsgId(null)
          return
        }
        void requireSessionActions(pluginHost).startIdea(notesOnly)
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'push_ideas' || resolved.actionId === 'diverge_ideas') {
        runNextIdeaSpot()
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'open_kit') {
        setIdeaBenchOverlay((cur) => (cur === 'kit' ? 'none' : 'kit'))
        setIdeaScopeTab('capability')
        setIdeaScopeOpen(true)
        ideaScopeOpenRef.current = true
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'open_keeps') {
        setIdeaBenchOverlay((cur) => (cur === 'keeps' ? 'none' : 'keeps'))
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'reshuffle_cloud') {
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'keep_idea') {
        const pick = inspirePickRef.current?.trim() || ''
        const row = inspireBoardCardsRef.current.find(
          (card) => card.source === 'lucky' && card.id === pick,
        )
        const text = row && row.source === 'lucky' ? row.text : ''
        const title = ideaTitleFromCard(text)
        const body = ideaGoalFromCard(text)
        if (title) {
          const draft = createDraftRef.current
          const next = writeKeptIdeas(
            keepIdeaSpot(loadKeptIdeas(), {
              title,
              body,
              mix:
                [...(draft.sparkPicks ?? [])]
                  .reverse()
                  .find((row) => row.includes('+'))
                  ?.trim() ||
                (draft.sparkPicks ?? []).at(-1)?.trim() ||
                '',
              kit: {
                capabilityIds: ideaCapabilityIdsFromDraft({
                  capabilityIds: draft.capabilityIds,
                }),
                invokeActionKeys: invokeActionKeysFromDraft({
                  invokeActionKeys: draft.invokeActionKeys,
                }),
                sparkFormBias: draft.sparkFormBias,
                sparkIdeaStyle: draft.sparkIdeaStyle,
              },
            }),
          )
          setKeptIdeas(next)
        }
        runNextIdeaSpot()
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'close_inspire') {
        closeIdeaScope()
        return
      }
      if (resolved.actionId === 'use_direction') {
        const mixSeed = themeStartMixIdeaSeed({
          sparkPicks: createDraftRef.current.sparkPicks,
          mixes: sparkBoardRef.current.mixes,
        })
        if (mixSeed) {
          patchCreateDraft({ ideaNotes: mixSeed })
          setDraft(mixSeed)
          composerDraftRef.current = mixSeed
        }
        closeIdeaScope()
        return
      }
      if (resolved.actionId === 'supplement_scope') {
        setScopeSupplementOpen((cur) => !cur)
        setSelectedCreateMsgId(null)
        return
      }
      if (
        resolved.actionId === 'idea_scope' ||
        resolved.intent === 'reselect_scope'
      ) {
        openIdeaScope({ preserve: true })
        return
      }
      if (resolved.intent === 'pick_cap_group') {
        const groupId = resolved.actionId.startsWith('capgroup:')
          ? resolved.actionId.slice('capgroup:'.length)
          : ''
        setIdeaScopeCapGroupId((cur) => (cur === groupId ? null : groupId || null))
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'pick_pref_dim') {
        const dimId = resolved.actionId.startsWith('prefdim:')
          ? resolved.actionId.slice('prefdim:'.length)
          : ''
        setIdeaScopePrefDimId((cur) => (cur === dimId ? null : dimId || null))
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'pick_capability') {
        const pickId = resolved.comboId || resolved.capabilityId
        if (!pickId) {
          setSelectedCreateMsgId(null)
          return
        }
        const nextCaps = applyCapabilityScopePick(
            ideaCapabilityIdsFromDraft({
              capabilityIds: createDraftRef.current.capabilityIds,
            }),
            pickId,
            (ideaScopeOpenRef.current || iterateScopeRef.current) &&
              ideaScopeMultiRef.current,
          )
        patchCreateDraft({
          capabilityIds: nextCaps,
        })
        persistDraftActionFlags(
          {
            capabilityIds: nextCaps,
            invokeActionKeys: createDraftRef.current.invokeActionKeys,
          },
          'replace',
        )
        if (ideaCapabilityLane(pickId) === 'network') {
          const combo = ideaCapabilityComboById(pickId)
          const selected = combo
            ? combo.members.every((m) => nextCaps.includes(m))
            : nextCaps.includes(pickId as IdeaCapabilityId)
          if (selected && shouldOfferCloudSetupAtCreate()) {
            setCloudSetupOpen(true)
          }
        }
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'pick_action') {
        const key = parseIdeaAppActionChipId(resolved.actionId)
        if (!key) {
          setSelectedCreateMsgId(null)
          return
        }
        const nextKeys = applyInvokeActionPick(
            createDraftRef.current.invokeActionKeys ?? [],
            key,
            (ideaScopeOpenRef.current || iterateScopeRef.current) &&
              ideaScopeMultiRef.current,
          )
        patchCreateDraft({
          invokeActionKeys: nextKeys,
        })
        persistDraftActionFlags(
          {
            capabilityIds: createDraftRef.current.capabilityIds,
            invokeActionKeys: nextKeys,
          },
          'replace',
        )
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'open_input') {
        setCreateComposerMode('chat')
        setCreateComposerOpen(true)
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'cancel_input') {
        setCreateComposerOpen(false)
        setCreateComposerMode('chat')
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'extra_notes') {
        if (
          createComposerOpenRef.current &&
          createComposerModeRef.current === 'notes'
        ) {
          setCreateComposerOpen(false)
          setCreateComposerMode('chat')
          setSelectedCreateMsgId(null)
          return
        }
        const existing = (createDraftRef.current.ideaNotes ?? '').trim()
        setCreateComposerMode('notes')
        setCreateComposerOpen(true)
        if (existing) {
          setDraft(existing)
          composerDraftRef.current = existing
        }
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'iterate_confirm') {
        if (!iterateScopeRef.current) {
          setSelectedCreateMsgId(null)
          return
        }
        const text = formatIterateSteer(iterateSteerInput())
        setSelectedCreateMsgId(null)
        if (!text) return
        if (createDraftRef.current.ideaNotes?.trim()) {
          patchCreateDraft({ ideaNotes: '' })
        }
        setIdeaScopeOpen(false)
        ideaScopeOpenRef.current = false
        setCreatePage((cur) =>
          cur === 'idea' ? defaultCreatePage(occupancyRef.current) : cur,
        )
        setCreateComposerOpen(false)
        setCreateComposerMode('chat')
        setCreatePlanQuote(null)
        void send({ text })
        return
      }
      if (resolved.actionId === 'select_all_cats') {
        if (!ideaScopeMultiRef.current) {
          setSelectedCreateMsgId(null)
          return
        }
        const listed = ideaCategoriesForGuide({
          ...topicGuide,
        }).map((c) => c.id)
        const primary = listed[0] ?? null
        const catsPatch = {
          categoryIds: listed,
          categoryId: primary,
          categoryLabel: primary
            ? storeCategoryLabel(primary, localeTag)
            : '',
          topicIds: pruneTopicIdsForCategories(
            ideaTopicIdsFromDraft(createDraftRef.current),
            listed,
            topicGuide,
          ),
          answers: {
            ...createDraftRef.current.answers,
            form: defaultFormForDomain(primary),
          },
        }
        rememberIdeaLuckyScope(catsPatch)
        patchCreateDraft(catsPatch)
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.actionId === 'select_all_topics') {
        if (!ideaScopeMultiRef.current) {
          setSelectedCreateMsgId(null)
          return
        }
        const cats = ideaCategoryIdsFromDraft(createDraftRef.current)
        const listed = topicsForCategories(cats, {
          ...topicGuide,
        }).map((topic) => topic.id)
        const last = listed[listed.length - 1] ?? null
        const topicsPatch = {
          topicIds: listed,
          topicId: last,
          topicLabel: last
            ? storeTopicLabel(last, localeTag, undefined, topicGuide)
            : '',
        }
        rememberIdeaLuckyScope(topicsPatch)
        patchCreateDraft(topicsPatch)
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'lucky') {
        if (iterateScopeRef.current) {
          setSelectedCreateMsgId(null)
          return
        }
        if (createPage === 'idea') {
          runNextIdeaSpot()
          setSelectedCreateMsgId(null)
          return
        }
        const hasCard = hasCompletedIdeaCard(appRef.current.messages)
        const luckyTap = resolveLuckyTap({
          ideaScopeOpen: ideaScopeOpenRef.current,
          canFire: canFireLucky({
            categoryIds: ideaCategoryIdsFromDraft(createDraftRef.current),
            capabilityIds: ideaCapabilityIdsFromDraft({
              capabilityIds: createDraftRef.current.capabilityIds,
            }),
            invokeActionKeys: createDraftRef.current.invokeActionKeys,
            sparkPicks: createDraftRef.current.sparkPicks,
          }),
          hasIdeaCard:
            hasCard || inspireBoardCardsRef.current.length > 0,
        })
        if (luckyTap === 'open') {
          openIdeaScope()
          return
        }
        if (luckyTap === 'idle') {
          setSelectedCreateMsgId(null)
          return
        }
        const text = resolved.label.trim()
        flushScopeChoices()
        // Inspire single idea: newest on top; do not append session.
        if (ideaScopeOpenRef.current) {
          sparkAbortRef.current?.abort()
          sparkAbortRef.current = null
          setSparkBusy(false)
          clearInspireSelection()
          queueMicrotask(() => scrollInspireIdeasToTop())
          void requireSessionActions(pluginHost).startIdea(text, undefined, { previewOnly: true })
        } else {
          void requireSessionActions(pluginHost).startIdea(text)
        }
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'use_idea') {
        // Board adopt must run before shouldCloseIdeaScopeOnIntent — that helper
        // clears ideaScopeOpenRef and jumps to process, which used to skip adopt.
        const pick = inspirePickRef.current?.trim() || ''
        let seed: string | null = null
        if (pick) {
          for (const row of inspireBoardCardsRef.current) {
            if (row.source === 'lucky' && row.id === pick) {
              seed = row.text
              break
            }
            if (row.source === 'batch' && row.mix === pick) {
              seed =
                mixIdeaCardText({ mix: row.mix, idea: row.idea }) || null
              break
            }
          }
        }
        if (seed) {
          inspireBoardCardsRef.current = []
          setInspireBoardCards([])
          inspirePickRef.current = null
          setInspirePick(null)
          setIdeaScopeOpen(false)
          ideaScopeOpenRef.current = false
          setScopeSupplementOpen(false)
          setCreatePage('process')
          const brief =
            readForegroundComposerText() ||
            typedBriefRef.current.trim() ||
            recallTypedCreateBrief(appRef.current.id, { allowRecent: true })
          if (brief) {
            typedBriefRef.current = brief
            rememberTypedCreateBrief(appRef.current.id, brief)
          }
          void requireSessionActions(pluginHost).startIdea(seed, brief || undefined, {
            autoMake: true,
            adoptSeed: true,
          })
          setSelectedCreateMsgId(null)
          return
        }
        if (pick) {
          // Selection present but card missing — do not adopt a session idea.
          setSelectedCreateMsgId(null)
          return
        }
        const idea = resolveUseIdeaMessage(
          appRef.current.messages,
          selectedCreateMsgIdRef.current,
        )
        if (idea) {
          requireSessionActions(pluginHost).confirmPlan({ ideaContent: idea.content })
        }
        if (shouldCloseIdeaScopeOnIntent('use_idea')) {
          setIdeaScopeOpen(false)
          ideaScopeOpenRef.current = false
          setCreatePage((cur) =>
            cur === 'idea' ? defaultCreatePage(occupancyRef.current) : cur,
          )
        }
        setSelectedCreateMsgId(null)
        return
      }
      if (shouldCloseIdeaScopeOnIntent(resolved.intent)) {
        setIdeaScopeOpen(false)
        ideaScopeOpenRef.current = false
        setCreatePage((cur) =>
          cur === 'idea' ? defaultCreatePage(occupancyRef.current) : cur,
        )
      }
      if (resolved.intent === 'start_making') {
        // Usable plan only — idea-phase start was rewritten to start_create above.
        requireSessionActions(pluginHost).confirmPlan()
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'fork_idea') {
        const pick = inspirePickRef.current?.trim() || ''
        let seed: string | null = null
        if (pick) {
          for (const row of inspireBoardCardsRef.current) {
            if (row.source === 'lucky' && row.id === pick) {
              seed = row.text
              break
            }
            if (row.source === 'batch' && row.mix === pick) {
              seed =
                mixIdeaCardText({ mix: row.mix, idea: row.idea }) || null
              break
            }
          }
        }
        if (seed) {
          onForkCreate?.({ seedDraft: seed })
          setSelectedCreateMsgId(null)
          return
        }
        const idea = resolveUseIdeaMessage(
          appRef.current.messages,
          selectedCreateMsgIdRef.current,
        )
        if (idea) onForkCreate?.({ seedDraft: idea.content })
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'reselect_prefs') {
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'pick_category' && resolved.categoryId) {
        if (
          (ideaScopeOpenRef.current || iterateScopeRef.current) &&
          !isCustomStoreId(resolved.categoryId)
        ) {
          const next = applyScopePick(
            ideaCategoryIdsFromDraft(createDraftRef.current),
            resolved.categoryId,
            ideaScopeMultiRef.current,
          )
          const pruned = pruneTopicIdsForCategories(
            ideaTopicIdsFromDraft(createDraftRef.current),
            next,
            topicGuide,
          )
          const primary = next[next.length - 1] ?? null
          const catPick = {
            categoryIds: next,
            topicIds: pruned,
            categoryId: primary,
            topicId: pruned[pruned.length - 1] ?? null,
            categoryLabel: primary
              ? storeCategoryLabel(primary, localeTag)
              : '',
            topicLabel: pruned.length
              ? storeTopicLabel(
                  pruned[pruned.length - 1],
                  localeTag,
                  undefined,
                  topicGuide,
                )
              : '',
            answers: {
              ...createDraftRef.current.answers,
              form: defaultFormForDomain(primary),
            },
            ...(next.some((id) => defaultFormForDomain(id) === 'game')
              ? { sparkFormBias: 'game' as const }
              : {}),
          }
          rememberIdeaLuckyScope(catPick)
          patchCreateDraft(catPick)
          setSelectedCreateMsgId(null)
          return
        }
        const form = defaultFormForDomain(
          isCustomStoreId(resolved.categoryId)
            ? null
            : (resolved.categoryId as IdeaCategoryId),
        )
        const categoryLabel = storeCategoryLabel(resolved.categoryId, localeTag)
        const catPick = {
          categoryId: resolved.categoryId,
          categoryIds: isCustomStoreId(resolved.categoryId)
            ? []
            : [resolved.categoryId],
          topicId: null,
          topicIds: [] as string[],
          categoryLabel,
          answers: { ...createDraftRef.current.answers, form },
          ...(!isCustomStoreId(resolved.categoryId) &&
          defaultFormForDomain(resolved.categoryId) === 'game'
            ? { sparkFormBias: 'game' as const }
            : {}),
        }
        rememberIdeaLuckyScope(catPick)
        patchCreateDraft(catPick)
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'pick_topic' && resolved.topicId) {
        if (
          (ideaScopeOpenRef.current || iterateScopeRef.current) &&
          !isCustomStoreId(resolved.topicId)
        ) {
          const next = applyScopePick(
            ideaTopicIdsFromDraft(createDraftRef.current),
            resolved.topicId,
            ideaScopeMultiRef.current,
          )
          const last = next[next.length - 1] ?? null
          const topicPick = {
            topicIds: next,
            topicId: last,
            topicLabel: last
              ? storeTopicLabel(
                  last,
                  localeTag,
                  undefined,
                  topicGuide,
                )
              : '',
          }
          rememberIdeaLuckyScope(topicPick)
          patchCreateDraft(topicPick)
          setSelectedCreateMsgId(null)
          return
        }
        const topicLabel = storeTopicLabel(
          resolved.topicId,
          localeTag,
          undefined,
          topicGuide,
        )
        const topicPick = {
          topicId: resolved.topicId,
          topicIds: [resolved.topicId],
          topicLabel,
        }
        rememberIdeaLuckyScope(topicPick)
        patchCreateDraft(topicPick)
        setSelectedCreateMsgId(null)
        return
      }
      if (
        resolved.intent === 'pick_pref' &&
        resolved.prefId &&
        resolved.prefValue
      ) {
        const prefId = resolved.prefId as (typeof CREATE_PREF_DEFS)[number]['id']
        patchCreateDraft({
          answers: {
            ...createDraftRef.current.answers,
            [prefId]: resolved.prefValue,
          },
        })
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'other') {
        const currentCategoryId = createDraftRef.current.categoryId
        const topicOther =
          resolved.topicId === CUSTOM_STORE_ID ||
          resolved.actionId === 'topic:custom'
        const otherLabel = tr('chrome.createGuide.picker.other')
        if (topicOther && currentCategoryId && !isCustomStoreId(currentCategoryId)) {
          const otherPick = {
            topicId: CUSTOM_STORE_ID,
            topicIds: [CUSTOM_STORE_ID],
            topicCustom: '',
            topicLabel: otherLabel,
          }
          rememberIdeaLuckyScope(otherPick)
          patchCreateDraft(otherPick)
        } else {
          const otherPick = {
            categoryId: CUSTOM_STORE_ID,
            topicId: CUSTOM_STORE_ID,
            categoryIds: [CUSTOM_STORE_ID],
            topicIds: [CUSTOM_STORE_ID],
            categoryCustom: '',
            topicCustom: '',
            categoryLabel: otherLabel,
            topicLabel: otherLabel,
          }
          rememberIdeaLuckyScope(otherPick)
          patchCreateDraft(otherPick)
        }
        setSelectedCreateMsgId(null)
        return
      }
      if (resolved.intent === 'brief') {
        const text = resolved.label.trim()
        if (text) void send({ text })
      }
    },
    [
      appendTranscript, applyIdeaScopeCollapse, confirmCreateBrief, openIdeaScope,
      closeIdeaScope, runBrainstorm, runNextIdeaSpot, patchCreateDraft, createPage,
      flushScopeChoices, formatIterateSteer, iterateSteerInput, localeTag, onForkCreate,
      pickTeachingExample, rememberIdeaLuckyScope, prefHintsFromDraft,
      scrollInspireIdeasToTop, send, topicGuide, tr,
    ],
  )

  return dispatchCreateImIntent
}
