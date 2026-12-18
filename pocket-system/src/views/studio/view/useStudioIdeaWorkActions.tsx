import {
  useEffect,
  useCallback,
  useRef,
} from 'react'
import {
  replaceInspireSpotCard,
  collectBrainstormLabels,
  detectMedicalSceneIntent,
  brainstormImageDataUrls,
  sparkDirectionPicks,
  remixAnchoredMixes,
  mixLabels,
  fetchMixIdeasWithRefill,
  prependInspireBatchCards,
  inspireBoardBatchMixes,
  toggleSparkPick,
  type BrainstormMix,
} from '../../../lib/createGuide/brainstormKeywords.ts'
import {
  invokeActionKeysFromDraft,
} from '../../../lib/createGuide/ideaAppActions.ts'
import {
  ideaCapabilityIdsFromDraft,
  shouldRestoreIdeaScopeMulti,
  ideaCapabilityLabel,
} from '../../../lib/createGuide/ideaCapabilities'
import { ideaDirectionScopeLabels } from '../../../lib/createGuide/ideaDirectionScope.ts'
import { sampleDirectionParts } from '../../../lib/createGuide/directionTaxonomy/index.ts'
import {
  generateIdeaPrimaryRound,
  resolveDirectionScopeLabels,
} from '../../../lib/createGuide/ideaPrimaryRound.ts'
import { buildIdeaCardText } from '../../../lib/studio/createImTurns.ts'
import {
  ideaGoalFromCard,
  ideaTitleFromCard,
  resolveIdeaRefreshPrimary,
} from '../../../lib/studio/createImIdeaCards.ts'
import { isMinicpmOnDeviceModel } from '../../../lib/llm/ondevice/catalog.ts'
import { loadSettings } from '../../../lib/settings.ts'
import { withResolvedModel } from '../../../lib/llm/resolveEffortModel.ts'
import { studioWriteTier } from '../../../lib/llm/slotPrefs.ts'
import { loadEffortPreference } from '../../../lib/agent/effortTier.ts'
import {
  formatIdeaScopeSteerUserText,
  ideaScopePickGroups,
  iterateScopeConfirmBody,
} from '../../../lib/createGuide/ideaScopePicks.ts'
import {
  storeCategoryLabel,
  storeTopicLabel,
} from '../../../lib/createGuide/topics'
import {
  getLocale,
} from '../../../lib/i18n/runtime.ts'
import {
  blockedIdeaPointsSnapshot,
  ideaQuotaPointsSnapshot,
} from '../../../lib/createGuide/ideaPointsGate.ts'
import { softErrorMessage } from '../../../lib/diagnostics/userFacingError.ts'
import {
  newId,
} from '../../../lib/id.ts'
import {
  consumeShareBrainstorm,
} from '../../../lib/shareCompose.ts'
import {
  ideaCategoryIdsFromDraft,
  ideaTopicIdsFromDraft,
} from '../../../lib/studio/createImTurns.ts'
import {
  formatCreatePlanQuoteUserText,
} from '../../../lib/studio/createPlanQuote.ts'
import {
  classifyCreateSituation,
} from '../../../lib/studio/createPrefs.ts'
import {
  waitAfterPaint,
  ideaFreezeLog,
} from '../../../lib/studio/ideaFreezeDebug.ts'
import {
  requireSessionActions,
} from '../../../lib/studio/sessionActions.ts'

export function useStudioIdeaWorkActions(studioBag: Record<string, any>) {
  const {
    app,
    appRef,
    applyIdeaScopeCollapse,
    clearInspireSelection,
    composerDraftRef,
    createDraftRef,
    createPage,
    createPlanQuoteRef,
    discardedIdeaTitlesRef,
    draftImages,
    ideaActionCatalogRef,
    ideaDirectionScopeRef,
    ideaScopeMultiRef,
    ideaScopeOpenRef,
    ideaScopeTab,
    inspireBoardCardsRef,
    inspirePickRef,
    iterateScope,
    iterateScopeRef,
    patchCreateDraft,
    pluginHost,
    scrollInspireIdeasToTop,
    setCreateComposerMode,
    setCreateComposerOpen,
    setCreatePage,
    setIdeaScopeCapGroupId,
    setIdeaScopeMulti,
    setIdeaScopeOpen,
    setIdeaScopePrefDimId,
    setIdeaScopeTab,
    setIdeaSpotMix,
    setInspireBoardCards,
    setInspirePick,
    setMedicalConfirmPending,
    setScopeSupplementOpen,
    selectedCreateMsgIdRef,
    setSelectedCreateMsgId,
    setSparkAddEditing,
    setSparkBoard,
    setSparkBurst,
    setSparkBusy,
    setSparkCustomDraft,
    setSparkError,
    setSparkPointsBlock,
    sparkAbortRef,
    sparkBoardRef,
    sparkCustomDraft,
    sparkMixSaltRef,
    topicGuide,
    tr,
  } = studioBag
  const openIdeaScope = useCallback(
    (opts?: { preserve?: boolean; selectedMsgId?: string | null }) => {
      setIdeaScopeOpen(true)
      ideaScopeOpenRef.current = true
      setScopeSupplementOpen(false)
      setCreatePage('idea')
      if (opts?.preserve) {
        const multi = shouldRestoreIdeaScopeMulti({
          categoryIds: ideaCategoryIdsFromDraft(createDraftRef.current),
          topicIds: ideaTopicIdsFromDraft(createDraftRef.current),
          capabilityIds: createDraftRef.current.capabilityIds,
          invokeActionKeys: createDraftRef.current.invokeActionKeys,
        })
        setIdeaScopeMulti(multi)
        ideaScopeMultiRef.current = multi
      } else {
        setIdeaScopeMulti(false)
        ideaScopeMultiRef.current = false
        applyIdeaScopeCollapse()
      }
      if (iterateScopeRef.current) {
        setIdeaScopeMulti(true)
        ideaScopeMultiRef.current = true
        setIdeaScopeTab('capability')
      } else {
        setIdeaScopeTab('theme')
      }
      setIdeaScopeCapGroupId(null)
      setIdeaScopePrefDimId(null)
      setCreateComposerOpen(false)
      setCreateComposerMode('chat')
      const selectedMsgId = opts?.selectedMsgId ?? null
      setSelectedCreateMsgId(selectedMsgId)
      selectedCreateMsgIdRef.current = selectedMsgId
    },
    [applyIdeaScopeCollapse],
  )

  const closeIdeaScope = useCallback(() => {
    setIdeaScopeOpen(false)
    ideaScopeOpenRef.current = false
    inspireBoardCardsRef.current = []
    setInspireBoardCards([])
    clearInspireSelection()
    setCreateComposerMode('notes')
    setCreateComposerOpen(true)
    setSelectedCreateMsgId(null)
  }, [clearInspireSelection])

  const sparkContextLabels = useCallback(() => {
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const draft = createDraftRef.current
    const caps = ideaCapabilityIdsFromDraft({
      capabilityIds: draft.capabilityIds,
    })
      .map((id) => ideaCapabilityLabel(id, locale))
      .map((label) => label.trim())
      .filter(Boolean)
    const byKey = new Map<string, string>(
      ideaActionCatalogRef.current.map((row) => [row.key, row.label.trim()]),
    )
    const actions = invokeActionKeysFromDraft({
      invokeActionKeys: draft.invokeActionKeys,
    })
      .map((key) => byKey.get(key) ?? '')
      .map((label) => label.trim())
      .filter(Boolean)
    return [...caps, ...actions]
  }, [])

  const onIdeaDirectionScopeChange = useCallback((scopeIds: string[]) => {
    ideaDirectionScopeRef.current = scopeIds
  }, [])

  const paintIdeaSpot = useCallback(
    (text: string) => {
      const cards = replaceInspireSpotCard(text, () => newId('lucky'))
      const added = cards[0]
      inspireBoardCardsRef.current = cards
      setInspireBoardCards(cards)
      if (added && added.source === 'lucky') {
        inspirePickRef.current = added.id
        setInspirePick(added.id)
      } else {
        inspirePickRef.current = null
        setInspirePick(null)
      }
    },
    [],
  )

  const lastPrimaryRef = useRef('')

  const runNextIdeaSpot = useCallback((opts?: { changeDirection?: boolean }) => {
    const draft = createDraftRef.current
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    sparkMixSaltRef.current = (sparkMixSaltRef.current + 1) >>> 0
    const salt = (Date.now() ^ sparkMixSaltRef.current) >>> 0
    if (opts?.changeDirection) {
      ideaDirectionScopeRef.current = []
    }
    const { primary: scopePrimary, manualSecondaries } =
      resolveDirectionScopeLabels(ideaDirectionScopeRef.current, locale)
    const spot = inspireBoardCardsRef.current.find(
      (row) => row.source === 'lucky',
    )
    const spotText = spot && spot.source === 'lucky' ? spot.text : ''
    const draftNotes = draft.ideaNotes?.trim() || ''
    const fromCard = opts?.changeDirection
      ? null
      : resolveIdeaRefreshPrimary({
          scopePrimary,
          spotText,
          notes: draftNotes,
        })
    let primary = fromCard?.primary ?? ''
    if (!primary) {
      const prevPrimary = lastPrimaryRef.current.trim().toLowerCase()
      const candidates = sampleDirectionParts({
        locale,
        count: 6,
        allowMedical: false,
        salt,
      })
      primary =
        candidates.find((row) => row.trim().toLowerCase() !== prevPrimary) ??
        candidates[0] ??
        ''
    }
    if (!primary) {
      setSparkError(tr('studio.createIm.brainstormFail'))
      return
    }
    const scopeLabels = ideaDirectionScopeLabels(
      ideaDirectionScopeRef.current,
      locale,
    )
    const { categoryLabels, topicLabels } = collectBrainstormLabels({
      categoryIds: ideaCategoryIdsFromDraft(draft),
      topicIds: ideaTopicIdsFromDraft(draft),
      categoryCustom: draft.categoryCustom,
      topicCustom: draft.topicCustom,
      labelForCategory: (id) => storeCategoryLabel(id, locale),
      labelForTopic: (id) => storeTopicLabel(id, locale, undefined, topicGuide),
    })
    const notes = fromCard
      ? fromCard.notes
      : [ideaGoalFromCard(spotText), draftNotes].filter(Boolean).join('\n')
    const medicalIntent = detectMedicalSceneIntent(
      notes,
      scopeLabels,
      [primary],
      categoryLabels,
      topicLabels,
      draft.categoryCustom,
      draft.topicCustom,
    )
    if (medicalIntent && draft.medicalSceneConfirmed !== true) {
      setMedicalConfirmPending('brainstorm')
      return
    }
    const preBlock = blockedIdeaPointsSnapshot('create', appRef.current)
    if (preBlock) {
      setSparkError('')
      setSparkPointsBlock(preBlock)
      return
    }
    setSparkPointsBlock(null)
    requireSessionActions(pluginHost).abortIdea()
    sparkAbortRef.current?.abort()
    const ac = new AbortController()
    sparkAbortRef.current = ac
    setSparkBusy(true)
    setSparkError('')
    const current = inspireBoardCardsRef.current[0]
    if (current?.source === 'lucky') {
      const title = ideaTitleFromCard(current.text)
      if (title) discardedIdeaTitlesRef.current.push(title)
    }
    paintIdeaSpot('')
    setIdeaSpotMix('')
    void (async () => {
      await waitAfterPaint()
      ideaFreezeLog('after-paint')
      ideaFreezeLog('before-generate')
      if (ac.signal.aborted) return
      try {
        const write = withResolvedModel(
          loadSettings(),
          studioWriteTier(loadEffortPreference()),
        )
        const allowRandomJudge = !isMinicpmOnDeviceModel(write.model)
        const idea = await generateIdeaPrimaryRound({
          locale,
          primaryLabel: primary,
          manualSecondaries,
          notes: notes || undefined,
          signal: ac.signal,
          createSessionAppId: appRef.current.id,
          allowRandomJudge,
          sampleSalt: salt,
        })
        if (ac.signal.aborted) return
        const text = buildIdeaCardText(idea.title, idea.goal)
        paintIdeaSpot(text)
        if (idea.manualFusionFailed) {
          setSparkError(tr('studio.createIm.brainstormFail'))
        }
        lastPrimaryRef.current = primary
        setIdeaSpotMix(primary)
        patchCreateDraft({
          sparkPicks: sparkDirectionPicks({
            sparkPicks: [...scopeLabels],
            mixes: [{ mix: primary, idea: idea.goal, title: idea.title }],
          }),
        })
      } catch (err) {
        if (ac.signal.aborted) return
        const quotaSnap = await ideaQuotaPointsSnapshot(err)
        if (quotaSnap) {
          setSparkError('')
          setSparkPointsBlock(quotaSnap)
          return
        }
        setSparkPointsBlock(null)
        setSparkError(softErrorMessage(err))
      } finally {
        if (sparkAbortRef.current === ac) sparkAbortRef.current = null
        if (!ac.signal.aborted) setSparkBusy(false)
      }
    })()
  }, [
    draftImages,
    paintIdeaSpot,
    patchCreateDraft,
    topicGuide,
    setSparkPointsBlock,
    tr,
  ])

  const changeIdeaDirection = useCallback(() => {
    runNextIdeaSpot({ changeDirection: true })
  }, [runNextIdeaSpot])

  const runBrainstorm = useCallback(() => {
    runNextIdeaSpot()
  }, [runNextIdeaSpot])

  useEffect(() => {
    if (createPage !== 'idea' || iterateScope) return
    if (ideaScopeTab === 'theme') setIdeaScopeTab('capability')
  }, [createPage, iterateScope, ideaScopeTab])

  useEffect(() => {
    if (!consumeShareBrainstorm(app.id)) return
    const notes = (createDraftRef.current.ideaNotes ?? '').trim()
    if (!notes) return
    if (
      sparkBoardRef.current.parts.length ||
      sparkBoardRef.current.mixes.length
    ) {
      return
    }
    runBrainstorm()
  }, [app.id, runBrainstorm])

  const remixSparkMixes = useCallback(() => {
    const board = sparkBoardRef.current
    const picks = new Set(
      (createDraftRef.current.sparkPicks ?? [])
        .map((word) => word.trim())
        .filter(Boolean),
    )
    const chosen = board.parts.filter((word) => picks.has(word))
    if (
      !chosen.length &&
      sparkMixSaltRef.current === 0 &&
      board.mixes.length
    ) {
      sparkMixSaltRef.current = 1
      setSparkBurst((n) => n + 1)
      return
    }
    const salt = sparkMixSaltRef.current + 1
    const remixed = remixAnchoredMixes({
      parts: board.parts,
      anchors: chosen.length ? chosen : board.parts,
      context: sparkContextLabels(),
      exclude: mixLabels(board.mixes),
      salt,
    })
    if (!remixed.length) return
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const draft = createDraftRef.current
    const { categoryLabels, topicLabels } = collectBrainstormLabels({
      categoryIds: ideaCategoryIdsFromDraft(draft),
      topicIds: ideaTopicIdsFromDraft(draft),
      categoryCustom: draft.categoryCustom,
      topicCustom: draft.topicCustom,
      labelForCategory: (id) => storeCategoryLabel(id, locale),
      labelForTopic: (id) => storeTopicLabel(id, locale, undefined, topicGuide),
    })
    const anchors = chosen.length ? chosen : []
    const notes = draft.ideaNotes?.trim() || ''
    const medicalIntent = detectMedicalSceneIntent(
      notes,
      anchors,
      categoryLabels,
      topicLabels,
      draft.categoryCustom,
      draft.topicCustom,
    )
    if (medicalIntent && draft.medicalSceneConfirmed !== true) {
      setMedicalConfirmPending('remix')
      return
    }
    const remixBlock = blockedIdeaPointsSnapshot('create', appRef.current)
    if (remixBlock) {
      setSparkError('')
      setSparkPointsBlock(remixBlock)
      return
    }
    setSparkPointsBlock(null)
    const allowMedical =
      medicalIntent && draft.medicalSceneConfirmed === true
    sparkMixSaltRef.current = salt
    sparkAbortRef.current?.abort()
    const ac = new AbortController()
    sparkAbortRef.current = ac
    clearInspireSelection()
    setSparkBusy(true)
    setSparkError('')
    queueMicrotask(() => scrollInspireIdeasToTop())
    const categoryIds = ideaCategoryIdsFromDraft(draft)
    const formBias = draft.sparkFormBias
    const ideaStyle = draft.sparkIdeaStyle
    const images = brainstormImageDataUrls({
      files: appRef.current.files,
      draftImages,
    })
    void fetchMixIdeasWithRefill({
      locale,
      parts: board.parts,
      mixes: remixed,
      categoryLabels,
      topicLabels,
      categoryIds,
      anchors,
      context: sparkContextLabels(),
      notes: notes || undefined,
      formBias,
      ideaStyle,
      allowMedical,
      images,
      signal: ac.signal,
      createSessionAppId: appRef.current.id,
      onPartial: (partial) => {
        if (ac.signal.aborted) return
        const nextCards = prependInspireBatchCards(
          inspireBoardCardsRef.current,
          partial.mixes,
          () => newId('batch'),
        )
        inspireBoardCardsRef.current = nextCards
        setInspireBoardCards(nextCards)
        const boardMixes = inspireBoardBatchMixes(nextCards)
        const next = { parts: board.parts, mixes: boardMixes }
        sparkBoardRef.current = next
        setSparkBoard(next)
        setSparkBurst((n) => n + 1)
        queueMicrotask(() => scrollInspireIdeasToTop())
        const firstMix = boardMixes[0]?.mix?.trim() || ''
        if (firstMix) {
          const words = sparkDirectionPicks({
            sparkPicks: createDraftRef.current.sparkPicks,
            mixes: boardMixes,
          })
          patchCreateDraft({ sparkPicks: [...words, firstMix] })
          inspirePickRef.current = firstMix
          setInspirePick(firstMix)
        }
      },
    })
      .then((mixes) => {
        if (ac.signal.aborted) return
        const nextCards = prependInspireBatchCards(
          inspireBoardCardsRef.current,
          mixes,
          () => newId('batch'),
        )
        inspireBoardCardsRef.current = nextCards
        setInspireBoardCards(nextCards)
        const boardMixes = inspireBoardBatchMixes(nextCards)
        const next = { parts: board.parts, mixes: boardMixes }
        sparkBoardRef.current = next
        setSparkBoard(next)
        setSparkBurst((n) => n + 1)
        queueMicrotask(() => scrollInspireIdeasToTop())
        const firstMix = boardMixes[0]?.mix?.trim() || ''
        if (firstMix) {
          const words = sparkDirectionPicks({
            sparkPicks: createDraftRef.current.sparkPicks,
            mixes: boardMixes,
          })
          patchCreateDraft({ sparkPicks: [...words, firstMix] })
          inspirePickRef.current = firstMix
          setInspirePick(firstMix)
        }
        if (!mixes.length) {
          setSparkError(tr('studio.createIm.brainstormFail'))
        }
      })
      .catch(async (err) => {
        if (ac.signal.aborted) return
        const quotaSnap = await ideaQuotaPointsSnapshot(err)
        if (quotaSnap) {
          setSparkError('')
          setSparkPointsBlock(quotaSnap)
          return
        }
        setSparkPointsBlock(null)
        setSparkError(softErrorMessage(err))
      })
      .finally(() => {
        if (sparkAbortRef.current === ac) setSparkBusy(false)
      })
  }, [
    clearInspireSelection,
    draftImages,
    patchCreateDraft,
    scrollInspireIdeasToTop,
    setSparkPointsBlock,
    sparkContextLabels,
    topicGuide,
    tr,
  ])

  const toggleSparkWord = useCallback(
    (word: string) => {
      const mixes = inspireBoardBatchMixes(inspireBoardCardsRef.current)
      const withoutMix = sparkDirectionPicks({
        sparkPicks: createDraftRef.current.sparkPicks,
        mixes,
      })
      patchCreateDraft({
        sparkPicks: toggleSparkPick(withoutMix, word),
      })
      const pick = inspirePickRef.current?.trim() || ''
      // Direction toggle clears mix selection only; lucky card pick stays.
      if (pick && mixes.some((row) => row.mix === pick)) {
        inspirePickRef.current = null
        setInspirePick(null)
      }
    },
    [patchCreateDraft],
  )

  const selectInspirePreview = useCallback(
    (cardId: string) => {
      const id = cardId.trim()
      if (!id) return
      const row = inspireBoardCardsRef.current.find(
        (card) => card.source === 'lucky' && card.id === id,
      )
      if (!row || row.source !== 'lucky') return
      const kept = sparkDirectionPicks({
        sparkPicks: createDraftRef.current.sparkPicks,
        mixes: sparkBoardRef.current.mixes,
      })
      patchCreateDraft({ sparkPicks: kept })
      inspirePickRef.current = id
      setInspirePick(id)
    },
    [patchCreateDraft],
  )

  const selectInspireMix = useCallback(
    (mix: string) => {
      const label = mix.trim()
      if (!label) return
      const words = sparkDirectionPicks({
        sparkPicks: createDraftRef.current.sparkPicks,
        mixes: sparkBoardRef.current.mixes,
      })
      patchCreateDraft({ sparkPicks: [...words, label] })
      inspirePickRef.current = label
      setInspirePick(label)
    },
    [patchCreateDraft],
  )

  const clearSparkDirection = useCallback(() => {
    const partKeys = new Set(
      sparkBoardRef.current.parts
        .map((word) => word.trim().toLowerCase())
        .filter(Boolean),
    )
    const next = { parts: [] as string[], mixes: sparkBoardRef.current.mixes }
    sparkBoardRef.current = next
    setSparkBoard(next)
    patchCreateDraft({
      sparkPicks: (createDraftRef.current.sparkPicks ?? []).filter(
        (word) => !partKeys.has(word.trim().toLowerCase()),
      ),
    })
    setSparkError('')
    setSparkPointsBlock(null)
    setSparkAddEditing(false)
    setSparkCustomDraft('')
  }, [patchCreateDraft, setSparkPointsBlock])

  const clearSparkIdeas = useCallback(() => {
    const keptPicks = sparkDirectionPicks({
      sparkPicks: createDraftRef.current.sparkPicks,
      mixes: sparkBoardRef.current.mixes,
    })
    const next = { parts: sparkBoardRef.current.parts, mixes: [] as BrainstormMix[] }
    sparkBoardRef.current = next
    setSparkBoard(next)
    inspireBoardCardsRef.current = []
    setInspireBoardCards([])
    inspirePickRef.current = null
    setInspirePick(null)
    patchCreateDraft({ sparkPicks: keptPicks })
    requireSessionActions(pluginHost).abortIdea()
  }, [patchCreateDraft])

  const addCustomSparkWord = useCallback(() => {
    const word = sparkCustomDraft.trim()
    if (!word) return
    setSparkBoard((prev) => {
      const parts = prev.parts.includes(word)
        ? prev.parts
        : [...prev.parts, word]
      const next = { ...prev, parts }
      sparkBoardRef.current = next
      return next
    })
    const cur = createDraftRef.current.sparkPicks ?? []
    const already = cur.some((row) => row.trim() === word)
    if (!already) {
      patchCreateDraft({
        sparkPicks: toggleSparkPick(cur, word),
      })
    }
    setSparkCustomDraft('')
    setSparkAddEditing(false)
  }, [patchCreateDraft, sparkCustomDraft])

  const iterateSteerInput = useCallback(() => {
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const composer = composerDraftRef.current
    const quoted = createPlanQuoteRef.current
    return quoted
      ? formatCreatePlanQuoteUserText(quoted, composer, locale)
      : composer
  }, [])

  const formatIterateSteer = useCallback((userText: string) => {
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const snap = createDraftRef.current
    return formatIdeaScopeSteerUserText(
      ideaScopePickGroups({
        locale,
        categoryIds: ideaCategoryIdsFromDraft(snap),
        topicIds: ideaTopicIdsFromDraft(snap),
        categoryLabel: snap.categoryLabel,
        topicLabel: snap.topicLabel,
        capabilityIds: ideaCapabilityIdsFromDraft({
          capabilityIds: snap.capabilityIds,
        }),
        invokeActionKeys: snap.invokeActionKeys,
        actionCatalog: ideaActionCatalogRef.current,
        answers: snap.answers,
        customs: snap.customs,
        situation: classifyCreateSituation('', {
          form: snap.answers.form ?? 'app',
          domain: snap.categoryId,
        }),
        form: snap.answers.form ?? 'app',
        sparkPicks: snap.sparkPicks,
        ...topicGuide,
        tr,
      }),
      iterateScopeConfirmBody(snap.ideaNotes ?? '', userText),
      locale,
    ).trim()
  }, [topicGuide, tr])

  return {
    openIdeaScope,
    closeIdeaScope,
    sparkContextLabels,
    onIdeaDirectionScopeChange,
    paintIdeaSpot,
    runNextIdeaSpot,
    changeIdeaDirection,
    runBrainstorm,
    remixSparkMixes,
    toggleSparkWord,
    selectInspirePreview,
    selectInspireMix,
    clearSparkDirection,
    clearSparkIdeas,
    addCustomSparkWord,
    iterateSteerInput,
    formatIterateSteer,
  }
}
