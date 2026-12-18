import {
  mixIdeaCardText,
  replaceInspireSpotCard,
  inspireBoardBatchMixes,
  sparkDirectionPicks,
  mixIdeaCardParts,
} from '../../../lib/createGuide/brainstormKeywords.ts'
import { formatIdeaAppActionHints } from '../../../lib/createGuide/ideaAppActions.ts'
import { getLocale } from '../../../lib/i18n/runtime.ts'
import { newId } from '../../../lib/id.ts'
import {
  recallTypedCreateBrief,
  ideaTitleFromCard,
  ideaGoalFromCard,
} from '../../../lib/studio/createImTurns.ts'

export function useStudioRunInput(studioBag: Record<string, any>) {
  const {
    activeEffortTier,
    allowHeavyProjects,
    app,
    appRef,
    appendTranscript,
    applyToolEndTranscript,
    chatOpenRef,
    commitPendingIfNeeded,
    createDraftRef,
    createGuidePhase,
    discardedIdeaTitlesRef,
    draft,
    draftImages,
    effortPreferenceRef,
    features,
    focusAskComposer,
    ideaActionCatalog,
    ideaLuckyResetAtRef,
    inspireBoardCardsRef,
    inspirePickRef,
    onAppChange,
    onCreateGuideBuildDone,
    onCreateGuideSent,
    openAskPanel,
    panelStateRef,
    patchCreateDraft,
    persist,
    persistChain,
    persistIconViaChain,
    persistNameViaChain,
    persistThemeViaChain,
    pickerCustomActive,
    pluginHost,
    replaceTranscript,
    sessionActive,
    setActiveEffortTier,
    setAppAccessPrompt,
    setComposerError,
    setDismissBusyNote,
    setDraft,
    setDraftImages,
    setError,
    setInspireBoardCards,
    setInspirePick,
    setNameDraft,
    setPanelState,
    setPromptFilledHint,
    setSparkBoard,
    setSparkError,
    setSparkPointsBlock,
    settings,
    shrinkPanelToHud,
    sparkBoardRef,
    stowCurrentPanel,
    tr,
    typedBriefRef,
    userPinnedChatRef,
    surfaceAllow,
  } = studioBag
return {
    onGoSettings: studioBag.onGoSettings,
    app,
    settings,
    tr,
    persist,
    commitPendingIfNeeded,
    appendTranscript,
    replaceTranscript,
    applyToolEndTranscript,
    persistNameViaChain,
    persistIconViaChain,
    persistThemeViaChain,
    persistChain,
    appRef,
    shrinkPanelToHud,
    openAskPanel,
    focusAskComposer,
    stowCurrentPanel,
    setPanelState,
    panelStateRef,
    userPinnedChatRef,
    chatOpenRef,
    onAppChange,
    draft,
    setDraft,
    draftImages,
    setDraftImages,
    setComposerError,
    pickerCustomActive,
    allowHeavyProjects,
    surfaceAllow,
    createGuidePhase,
    onCreateGuideSent,
    onCreateGuideBuildDone,
    setPromptFilledHint,
    setNameDraft,
    setError,
    setAppAccessPrompt,
    setDismissBusyNote,
    sessionActive,
    allowCreateOnboarding: features.showCreateGuide,
    getCreateDraft: () => {
      const draft = createDraftRef.current
      const hasUserChat = (appRef.current.messages || []).some(
        (message) =>
          message.role === 'user' &&
          (!message.kind || message.kind === 'chat') &&
          Boolean(message.content?.trim()),
      )
      const brief =
        typedBriefRef.current.trim() ||
        recallTypedCreateBrief(app.id, { allowRecent: !hasUserChat })
      if (brief && !(draft.ideaNotes ?? '').trim()) {
        return { ...draft, ideaNotes: brief }
      }
      return draft
    },
    getIdeaLuckyResetAt: () => ideaLuckyResetAtRef.current,
    patchCreateDraft,
    getInspireIdeaPreview: () => {
      const pick = inspirePickRef.current?.trim() || ''
      if (!pick) return null
      for (const row of inspireBoardCardsRef.current) {
        if (row.source === 'lucky' && row.id === pick) return row.text
        if (row.source === 'batch' && row.mix === pick) {
          return mixIdeaCardText({ mix: row.mix, idea: row.idea }) || null
        }
      }
      return null
    },
    setInspireIdeaPreview: (content) => {
      const text = content?.trim() || ''
      if (!text) return
      const cards = replaceInspireSpotCard(text, () => newId('lucky'))
      const added = cards[0]
      if (!added || added.source !== 'lucky') return
      inspireBoardCardsRef.current = cards
      setInspireBoardCards(cards)
      inspirePickRef.current = added.id
      setInspirePick(added.id)
      const mixes = inspireBoardBatchMixes(cards)
      sparkBoardRef.current = {
        parts: sparkBoardRef.current.parts,
        mixes,
      }
      setSparkBoard(sparkBoardRef.current)
      patchCreateDraft({
        sparkPicks: sparkDirectionPicks({
          sparkPicks: createDraftRef.current.sparkPicks,
          mixes,
        }),
      })
    },
    getInspireMixes: () =>
      inspireBoardBatchMixes(inspireBoardCardsRef.current),
    getInspireBoardExclusions: () => {
      const titles: string[] = []
      const goals: string[] = []
      for (const row of inspireBoardCardsRef.current) {
        if (row.source === 'lucky') {
          const t = ideaTitleFromCard(row.text)
          const g = ideaGoalFromCard(row.text)
          if (t) titles.push(t)
          if (g) goals.push(g)
          continue
        }
        const card = mixIdeaCardParts({ mix: row.mix, idea: row.idea })
        if (!card) continue
        if (card.title) titles.push(card.title)
        if (card.body) goals.push(card.body)
      }
      titles.push(...discardedIdeaTitlesRef.current)
      return { titles, goals }
    },
    getCreatePrefHints: () => studioBag.prefHintsFromDraft(),
    getCreateActionHints: () =>
      formatIdeaAppActionHints({
        locale: getLocale() === 'en' ? 'en' : 'zh-CN',
        provideActions: (createDraftRef.current.capabilityIds ?? []).includes(
          'provide_actions',
        ),
        invokeKeys: createDraftRef.current.invokeActionKeys ?? [],
        catalog: ideaActionCatalog,
      }),
    setSparkPointsBlock: (snapshot) => {
      setSparkPointsBlock(snapshot)
      if (snapshot) setSparkError('')
    },
    effortPreferenceRef,
    activeEffortTier,
    setActiveEffortTier,
    pluginHost,
}
}
