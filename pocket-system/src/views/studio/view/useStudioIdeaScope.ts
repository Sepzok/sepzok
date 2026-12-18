import {
  useState,
  useRef,
  useCallback,
  useEffect,
} from 'react'
import type { PointsGateSnapshot } from '../../../lib/cloud/pointsGate.ts'
import {
  inspireBoardBatchMixes,
  sparkDirectionPicks,
  type InspireBoardCard,
  type BrainstormMix,
} from '../../../lib/createGuide/brainstormKeywords.ts'
import {
  listIdeaAppActions,
  draftPatchFromCreatePlan,
  type IdeaAppAction,
  applyInvokeActionPick,
} from '../../../lib/createGuide/ideaAppActions.ts'
import {
  applyCapabilityPick,
  ideaCapabilityIdsFromDraft,
} from '../../../lib/createGuide/ideaCapabilities'
import {
  loadKeptIdeas,
  type KeptIdea,
} from '../../../lib/createGuide/ideaKeep.ts'
import type { IdeaScopePick } from '../../../lib/createGuide/ideaScopePicks.ts'
import { defaultFormForDomain } from '../../../lib/createGuide/taxonomyCore.ts'
import {
  storeCategoryLabel,
  storeTopicLabel,
} from '../../../lib/createGuide/topics'
import { listApps } from '../../../lib/db'
import { getLocale } from '../../../lib/i18n/runtime.ts'
import { shouldOfferLinkedSetupAtCreate } from '../../../lib/linkedBridge.ts'
import {
  ideaCategoryIdsFromDraft,
  pruneTopicIdsForCategories,
  ideaTopicIdsFromDraft,
  collapseIdeaScopeSelection,
} from '../../../lib/studio/createImTurns.ts'
import {
  hasUsableCreatePlan,
  isCreateExecuting,
} from '../../../lib/studio/createPlan.ts'
import { CREATE_PREF_DEFS } from '../../../lib/studio/createPrefs.ts'
import { createStageShowsIterateScope } from '../../../lib/studio/createSurfaces.ts'

export function useStudioIdeaScopeState(studioBag: Record<string, any>) {
  const {
    app,
    composerDraftRef,
    createDraftRef,
    createPage,
    ideaActionCatalogRef,
    patchCreateDraft,
    setDraft,
  } = studioBag
  const [ideaScopeAppId, setIdeaScopeAppId] = useState(app.id)
  /** Inspire panel open (找灵感). Default closed — quiet brief screen. */
  const [ideaScopeOpen, setIdeaScopeOpen] = useState(false)
  /** Unified inspire board (newest first): lucky cards + batch mixes. */
  const [inspireBoardCards, setInspireBoardCards] = useState<InspireBoardCard[]>(
    [],
  )
  const inspireBoardCardsRef = useRef(inspireBoardCards)
  inspireBoardCardsRef.current = inspireBoardCards
  /** Any-depth direction scope ids from the idea workbench. */
  const ideaDirectionScopeRef = useRef<string[]>([])
  const [ideaBenchOverlay, setIdeaBenchOverlay] = useState<
    'none' | 'kit' | 'keeps'
  >('none')
  const [keptIdeas, setKeptIdeas] = useState<KeptIdea[]>(() => loadKeptIdeas())
  const discardedIdeaTitlesRef = useRef<string[]>([])
  /** Recent LLM-pick mix keys (sorted) for this Studio session. */
  const llmPickComboKeysRef = useRef<string[]>([])
  const [ideaSpotMix, setIdeaSpotMix] = useState('')
  const inspireIdeasPaneRef = useRef<HTMLDivElement | null>(null)
  const scrollInspireIdeasToTop = useCallback(() => {
    const pane = inspireIdeasPaneRef.current
    if (pane) pane.scrollTop = 0
    const lower = pane?.closest('.studio-create-im-scope-lower')
    if (lower instanceof HTMLElement) lower.scrollTop = 0
  }, [])
  /** Board selection: lucky card id or mix label. */
  const [inspirePick, setInspirePick] = useState<string | null>(null)
  const inspirePickRef = useRef(inspirePick)
  inspirePickRef.current = inspirePick
  const hasInspireBoard = inspireBoardCards.length > 0
  const hasInspireSelection = (() => {
    const pick = inspirePick?.trim() || ''
    if (!pick) return false
    return inspireBoardCards.some(
      (row) =>
        (row.source === 'lucky' && row.id === pick) ||
        (row.source === 'batch' && row.mix === pick),
    )
  })()
  const clearInspireSelection = useCallback(() => {
    inspirePickRef.current = null
    setInspirePick(null)
    const mixes = inspireBoardBatchMixes(inspireBoardCardsRef.current)
    patchCreateDraft({
      sparkPicks: sparkDirectionPicks({
        sparkPicks: createDraftRef.current.sparkPicks,
        mixes,
      }),
    })
  }, [patchCreateDraft])
  /** Supplement scope tabs on the brief screen without opening inspire. */
  const [scopeSupplementOpen, setScopeSupplementOpen] = useState(false)
  const [sparkBoard, setSparkBoard] = useState<{
    parts: string[]
    mixes: BrainstormMix[]
  }>({ parts: [], mixes: [] })
  const [sparkBusy, setSparkBusy] = useState(false)
  const [sparkError, setSparkError] = useState('')
  const [sparkPointsBlock, setSparkPointsBlock] =
    useState<PointsGateSnapshot | null>(null)
  const [sparkBurst, setSparkBurst] = useState(0)
  const [sparkCustomDraft, setSparkCustomDraft] = useState('')
  const [sparkAddEditing, setSparkAddEditing] = useState(false)
  const sparkBoardRef = useRef(sparkBoard)
  sparkBoardRef.current = sparkBoard
  const sparkMixSaltRef = useRef(0)
  const sparkAbortRef = useRef<AbortController | null>(null)
  const [ideaScopeMulti, setIdeaScopeMulti] = useState(false)
  const [ideaScopeTab, setIdeaScopeTab] = useState<
    'theme' | 'capability' | 'actions' | 'prefs'
  >('theme')
  const [linkedSetupOpen, setLinkedSetupOpen] = useState(false)
  const [cloudSetupOpen, setCloudSetupOpen] = useState(false)
  const [ideaScopeCapGroupId, setIdeaScopeCapGroupId] = useState<string | null>(
    null,
  )
  const [ideaScopePrefDimId, setIdeaScopePrefDimId] = useState<string | null>(
    null,
  )
  useEffect(() => {
    if (!ideaScopeOpen || ideaScopeTab !== 'actions') return
    let cancelled = false
    void shouldOfferLinkedSetupAtCreate().then((offer) => {
      if (!cancelled && offer) setLinkedSetupOpen(true)
    })
    return () => {
      cancelled = true
    }
  }, [ideaScopeOpen, ideaScopeTab])
  const [ideaActionCatalog, setIdeaActionCatalog] = useState<IdeaAppAction[]>(
    [],
  )
  ideaActionCatalogRef.current = ideaActionCatalog
  const [createComposerOpen, setCreateComposerOpen] = useState(false)
  const [createComposerMode, setCreateComposerMode] = useState<'notes' | 'chat'>(
    'chat',
  )
  const createComposerOpenRef = useRef(false)
  const createComposerModeRef = useRef<'notes' | 'chat'>('chat')
  createComposerOpenRef.current = createComposerOpen
  createComposerModeRef.current = createComposerMode
  const ideaScopeOpenRef = useRef(false)
  const ideaScopeMultiRef = useRef(false)
  const iterateScopeRef = useRef(false)
  if (ideaScopeAppId !== app.id) {
    setIdeaScopeAppId(app.id)
    setIdeaScopeOpen(false)
    setScopeSupplementOpen(false)
    setIdeaScopeMulti(false)
    setIdeaScopeTab('theme')
    setIdeaScopeCapGroupId(null)
    setIdeaScopePrefDimId(null)
    setCreateComposerOpen(false)
    setCreateComposerMode('chat')
    ideaScopeOpenRef.current = false
    ideaScopeMultiRef.current = false
    setSparkBoard({ parts: [], mixes: [] })
    inspireBoardCardsRef.current = []
    setInspireBoardCards([])
    inspirePickRef.current = null
    setInspirePick(null)
    ideaDirectionScopeRef.current = []
    setIdeaBenchOverlay('none')
    discardedIdeaTitlesRef.current = []
    llmPickComboKeysRef.current = []
    setIdeaSpotMix('')
    setSparkCustomDraft('')
    setSparkAddEditing(false)
    setSparkPointsBlock(null)
  }
  ideaScopeOpenRef.current = ideaScopeOpen
  ideaScopeMultiRef.current = ideaScopeMulti
  const iterateScope = createStageShowsIterateScope({
    hasPlan: hasUsableCreatePlan(app.createPlan),
    making: isCreateExecuting(app.createPlan),
  })
  iterateScopeRef.current = iterateScope
  useEffect(() => {
    let cancelled = false
    void listApps().then((apps) => {
      if (cancelled) return
      setIdeaActionCatalog(listIdeaAppActions(apps, app.id))
    })
    return () => {
      cancelled = true
    }
  }, [app.id, ideaScopeOpen])
  useEffect(() => {
    if (createPage !== 'idea' || ideaScopeOpen || iterateScope) return
    setCreateComposerMode('notes')
    setCreateComposerOpen(true)
    const existing = (createDraftRef.current.ideaNotes ?? '').trim()
    if (existing && !(composerDraftRef.current ?? '').trim()) {
      setDraft(existing)
      composerDraftRef.current = existing
    }
  }, [app.id, createPage, ideaScopeOpen, iterateScope])
  useEffect(() => {
    const patch = draftPatchFromCreatePlan(app.createPlan, createDraftRef.current)
    if (!patch) return
    patchCreateDraft(patch)
  }, [app.createPlan, patchCreateDraft])
  return {
    ideaScopeAppId,
    setIdeaScopeAppId,
    ideaScopeOpen,
    setIdeaScopeOpen,
    inspireBoardCards,
    setInspireBoardCards,
    inspireBoardCardsRef,
    ideaDirectionScopeRef,
    ideaBenchOverlay,
    setIdeaBenchOverlay,
    keptIdeas,
    setKeptIdeas,
    discardedIdeaTitlesRef,
    llmPickComboKeysRef,
    ideaSpotMix,
    setIdeaSpotMix,
    inspireIdeasPaneRef,
    scrollInspireIdeasToTop,
    inspirePick,
    setInspirePick,
    inspirePickRef,
    hasInspireBoard,
    hasInspireSelection,
    clearInspireSelection,
    scopeSupplementOpen,
    setScopeSupplementOpen,
    sparkBoard,
    setSparkBoard,
    sparkBusy,
    setSparkBusy,
    sparkError,
    setSparkError,
    sparkPointsBlock,
    setSparkPointsBlock,
    sparkBurst,
    setSparkBurst,
    sparkCustomDraft,
    setSparkCustomDraft,
    sparkAddEditing,
    setSparkAddEditing,
    sparkBoardRef,
    sparkMixSaltRef,
    sparkAbortRef,
    ideaScopeMulti,
    setIdeaScopeMulti,
    ideaScopeTab,
    setIdeaScopeTab,
    linkedSetupOpen,
    setLinkedSetupOpen,
    cloudSetupOpen,
    setCloudSetupOpen,
    ideaScopeCapGroupId,
    setIdeaScopeCapGroupId,
    ideaScopePrefDimId,
    setIdeaScopePrefDimId,
    ideaActionCatalog,
    setIdeaActionCatalog,
    createComposerOpen,
    setCreateComposerOpen,
    createComposerMode,
    setCreateComposerMode,
    createComposerOpenRef,
    createComposerModeRef,
    ideaScopeOpenRef,
    ideaScopeMultiRef,
    iterateScopeRef,
    iterateScope,
  }
}

export function useStudioIdeaScopePicks(studioBag: Record<string, any>) {
  const {
    createDraftRef,
    localeTag,
    patchCreateDraft,
    persistDraftActionFlags,
    rememberIdeaLuckyScope,
    setIdeaScopeCapGroupId,
    setIdeaScopePrefDimId,
    setIdeaScopeTab,
    topicGuide,
  } = studioBag
  const jumpIdeaScopePick = useCallback((pick: IdeaScopePick) => {
    setIdeaScopeTab(pick.jump.tab)
    if (pick.jump.tab === 'capability') {
      setIdeaScopeCapGroupId(pick.jump.capGroupId ?? null)
    }
    if (pick.jump.tab === 'prefs' && pick.jump.prefDimId) {
      setIdeaScopePrefDimId(pick.jump.prefDimId)
    }
  }, [])

  const clearIdeaScopePick = useCallback(
    (pick: IdeaScopePick) => {
      const clear = pick.clear
      if (!clear) return
      if (clear.type === 'purpose-cat') {
        const next = ideaCategoryIdsFromDraft(createDraftRef.current).filter(
          (id) => id !== clear.id,
        )
        const pruned = pruneTopicIdsForCategories(
          ideaTopicIdsFromDraft(createDraftRef.current),
          next,
          topicGuide,
        )
        const primary = next[next.length - 1] ?? null
        const catClear = {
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
        }
        rememberIdeaLuckyScope(catClear)
        patchCreateDraft(catClear)
        return
      }
      if (clear.type === 'purpose-topic') {
        const next = ideaTopicIdsFromDraft(createDraftRef.current).filter(
          (id) => id !== clear.id,
        )
        const last = next[next.length - 1] ?? null
        const topicClear = {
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
        rememberIdeaLuckyScope(topicClear)
        patchCreateDraft(topicClear)
        return
      }
      if (clear.type === 'spark') {
        patchCreateDraft({
          sparkPicks: (createDraftRef.current.sparkPicks ?? []).filter(
            (word) => word.trim() !== clear.id,
          ),
        })
        return
      }
      if (clear.type === 'capability') {
        const nextCaps = applyCapabilityPick(
            ideaCapabilityIdsFromDraft({
              capabilityIds: createDraftRef.current.capabilityIds,
            }),
            clear.id,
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
        return
      }
      if (clear.type === 'action') {
        const nextKeys = applyInvokeActionPick(
            createDraftRef.current.invokeActionKeys ?? [],
            clear.id,
            true,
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
        return
      }
      const def = CREATE_PREF_DEFS.find((row) => row.id === clear.id)
      if (!def) return
      patchCreateDraft({
        answers: {
          ...createDraftRef.current.answers,
          [def.id]: def.defaultValue,
        },
      })
    },
    [
      localeTag,
      patchCreateDraft,
      rememberIdeaLuckyScope,
      topicGuide,
    ],
  )
  return { jumpIdeaScopePick, clearIdeaScopePick }
}

export function useStudioIdeaScopeCollapse(studioBag: Record<string, any>) {
  const { createDraftRef, patchCreateDraft, topicGuide } = studioBag
  const applyIdeaScopeCollapse = useCallback(() => {
    const collapsed = collapseIdeaScopeSelection({
      categoryIds: ideaCategoryIdsFromDraft(createDraftRef.current),
      topicIds: ideaTopicIdsFromDraft(createDraftRef.current),
      ...topicGuide,
    })
    const currentCats = ideaCategoryIdsFromDraft(createDraftRef.current)
    const currentTopics = ideaTopicIdsFromDraft(createDraftRef.current)
    if (
      collapsed.categoryIds.join('\0') === currentCats.join('\0') &&
      collapsed.topicIds.join('\0') === currentTopics.join('\0')
    ) {
      return
    }
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const primary = collapsed.categoryIds[0] ?? null
    const lastTopic = collapsed.topicIds[0] ?? null
    patchCreateDraft({
      categoryIds: collapsed.categoryIds,
      topicIds: collapsed.topicIds,
      categoryId: primary,
      topicId: lastTopic,
      categoryLabel: primary ? storeCategoryLabel(primary, locale) : '',
      topicLabel: lastTopic
        ? storeTopicLabel(lastTopic, locale, undefined, topicGuide)
        : '',
      answers: {
        ...createDraftRef.current.answers,
        form: defaultFormForDomain(primary),
      },
    })
  }, [topicGuide, patchCreateDraft])
  return { applyIdeaScopeCollapse }
}
