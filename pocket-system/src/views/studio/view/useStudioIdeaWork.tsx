import {
  useRef,
  useEffect,
  useCallback,
} from 'react'
import {
  Notice,
} from '../../../components/Notice'
import {
  themeStartMixIdeaSeed,
} from '../../../lib/createGuide/brainstormKeywords.ts'
import {
  examplesForLucky,
  getExampleById,
  examplePrompt,
  type LuckyPoolId,
} from '../../../lib/createGuide/catalog'
import {
  luckyAgainI18nKey,
  ideaPriorCount,
} from '../../../lib/createGuide/generateIdea.ts'
import {
  invokeActionKeysFromDraft,
} from '../../../lib/createGuide/ideaAppActions.ts'
import {
  ideaCapabilityIdsFromDraft,
  collapseCapabilitySelection,
} from '../../../lib/createGuide/ideaCapabilities'
import {
  ideaCategoriesForGuide,
  topicsForCategories,
  isCustomStoreId,
  topicsForCategory,
  type IdeaCategoryId,
} from '../../../lib/createGuide/topics'
import {
  resolveHostUiKind,
} from '../../../lib/hostUiKind.ts'
import {
  getLocale,
} from '../../../lib/i18n/runtime.ts'
import {
  isStillEphemeralPending,
} from '../../../lib/lazyCreate'
import {
  pushOverlayBack,
} from '../../../lib/overlayBack.ts'
import {
  loadSettings,
} from '../../../lib/settings'
import {
  resolveCreateImCommandSurface,
  resolveCreateImFootCommands,
  createImSurfaceShowsScopeChips,
  type CreateImCommandLabels,
  type CreateImCommandFacts,
} from '../../../lib/studio/createImCommands.ts'
import {
  resolveCreateImBar,
  createImBarActions,
  parseCreateImActionId,
  type CreateImBarAction,
} from '../../../lib/studio/createImIntent.ts'
import {
  resolveCreateImQuickStarts,
} from '../../../lib/studio/createImQuickStarts.ts'
import {
  hasCompletedIdeaCard,
  listAdoptableIdeaCards,
  collectPriorIdeaExclusions,
  shouldCloseIdeaScopeAfterIdea,
  shouldClearIdeaScopeOnDraft,
  parseBriefFollowUps,
  hasCreateConversationProgress,
  shouldShowCreateLuckyLanding,
  shouldShowChatInspireEntry,
  ideaCategoryIdsFromDraft,
  ideaTopicIdsFromDraft,
  canFireLucky,
  isCompletedIdeaCard,
  createImOpUser,
  createImResult,
} from '../../../lib/studio/createImTurns.ts'
import {
  createPreviewBackMode,
} from '../../../lib/studio/createMobileMode.ts'
import {
  studioGenerationBlockReason,
} from '../../../lib/studio/createOffline.ts'
import {
  prefsForSituation,
  classifyCreateSituation,
  CREATE_PREF_DEFS,
  CUSTOM_PREF_VALUE,
} from '../../../lib/studio/createPrefs.ts'
import {
  createPreviewMode as readCreatePreviewMode,
  setCreatePreviewMode,
} from '../../../lib/studio/createPreviewStack.ts'
import {
  isCreateDraftDirty,
  isCreateSaveNameDirty,
  resolveCreateSaveStatus,
} from '../../../lib/studio/createSave.ts'
import {
  shouldOpenCreateProcessOnIdea,
  defaultCreatePage,
  createPageShowsComposer,
} from '../../../lib/studio/createSurfaces.ts'
import {
  shouldShowCreateSheet,
} from '../../../lib/studioPanel'

import {
  StudioChatQuickStarts,
} from '../StudioChatQuickStarts.tsx'
import {
  useStudioIdeaWorkActions,
} from './useStudioIdeaWorkActions.tsx'

export function useStudioIdeaScopeActions(studioBag: Record<string, any>) {
  const {
    app,
    appendTranscript,
    applyIdeaScopeCollapse,
    autoSubmit,
    awaitingUser,
    busy,
    committedRef,
    composerDraftRef,
    createBrief,
    createBriefActive,
    createComposerOpen,
    createDraftRef,
    createDraftTick,
    createPage,
    createPrefsAsk,
    createSaveBusy,
    createSaveFailed,
    draft,
    features,
    hasInspireBoard,
    hasInspireSelection,
    ideaBusy,
    ideaLuckyResetAt,
    ideaScopeMulti,
    ideaScopeOpen,
    ideaScopeOpenRef,
    initialIntent,
    iterateScope,
    keptIdeas,
    lastPersistedDraftRef,
    nameDraft,
    occupancyRef,
    patchCreateDraft,
    pendingCreate,
    persistDraftActionFlags,
    pickerCustomActive,
    previewStack,
    scopeSupplementOpen,
    selectedCreateMsgId,
    sessionActive,
    setCreatePage,
    setIdeaScopeOpen,
    sparkBoard,
    sparkBusy,
    topicGuide,
    tr,
  } = studioBag
  const hasIdeaCard = hasCompletedIdeaCard(app.messages)
  /** Quiet「开始制作」: completed idea not yet adopted. */
  const hasAdoptableIdea = listAdoptableIdeaCards(app.messages).length > 0
  const ideaFresh = collectPriorIdeaExclusions(app.messages, ideaLuckyResetAt)
  const luckyAgainLabel = tr(
    luckyAgainI18nKey(ideaPriorCount(ideaFresh.titles, ideaFresh.goals)),
  )
  const ideaBusyPrevRef = useRef(ideaBusy)
  useEffect(() => {
    const wasIdeaBusy = ideaBusyPrevRef.current
    ideaBusyPrevRef.current = ideaBusy
    if (
      shouldOpenCreateProcessOnIdea({
        ideaBusy,
        wasIdeaBusy,
        hasCompletedIdea: hasIdeaCard,
      })
    ) {
      setCreatePage('process')
    }
    if (
      !shouldCloseIdeaScopeAfterIdea({
        hasIdeaCard,
        ideaScopeOpen,
        ideaBusy,
        wasIdeaBusy,
      })
    ) {
      return
    }
    setIdeaScopeOpen(false)
    ideaScopeOpenRef.current = false
    setCreatePage((cur) =>
      cur === 'idea' ? defaultCreatePage(occupancyRef.current) : cur,
    )
  }, [hasIdeaCard, ideaScopeOpen, ideaBusy])
  const ideaScopeDraftRef = useRef(draft)
  useEffect(() => {
    const prevDraft = ideaScopeDraftRef.current
    ideaScopeDraftRef.current = draft
    if (
      !shouldClearIdeaScopeOnDraft({
        ideaScopeOpen,
        hasIdeaCard,
        draft,
        prevDraft,
      })
    ) {
      return
    }
    setIdeaScopeOpen(false)
    ideaScopeOpenRef.current = false
    setCreatePage((cur) =>
      cur === 'idea' ? defaultCreatePage(occupancyRef.current) : cur,
    )
  }, [draft, hasIdeaCard, ideaScopeOpen, patchCreateDraft])

  const showCreateSheet =
    Boolean(createPrefsAsk) ||
    shouldShowCreateSheet({
      hasMessages: app.messages.length > 0,
      busy,
      createGuidePhase: null,
      intent: initialIntent,
      pendingCreate,
      createBriefActive,
    })

  useEffect(() => {
    if (showCreateSheet) {
      if (readCreatePreviewMode() === 'off') setCreatePreviewMode('im')
      return
    }
    const mode = readCreatePreviewMode()
    if (mode === 'framed' || mode === 'fullscreen') return
    setCreatePreviewMode('off')
    return () => {
      const current = readCreatePreviewMode()
      if (current === 'framed' || current === 'fullscreen') return
      if (!showCreateSheet) setCreatePreviewMode('off')
    }
  }, [showCreateSheet])

  useEffect(() => {
    // Parked / offscreen Studio must not steal system back from Home→Run.
    if (!sessionActive) return
    if (previewStack !== 'framed' && previewStack !== 'fullscreen') return
    return pushOverlayBack(() => {
      setCreatePreviewMode(
        createPreviewBackMode(readCreatePreviewMode(), resolveHostUiKind()),
      )
      return true
    }, 'create-preview', { occludeNativePreview: false })
  }, [previewStack, sessionActive])

  const rawPlaceholder = features.composerPlaceholder
  const resolvedPlaceholder =
    rawPlaceholder === 'chrome.project.composerPlaceholder'
      ? tr(rawPlaceholder)
      : rawPlaceholder
  const composerPlaceholder = awaitingUser
    ? tr('studio.ask.placeholderBrief')
    : resolvedPlaceholder
      ? resolvedPlaceholder
      : pickerCustomActive
        ? tr('chrome.createGuide.picker.customPlaceholder')
        : (() => {
            const block = studioGenerationBlockReason(loadSettings())
            if (!block) return tr('studio.composer.placeholder.online')
            if (block === 'need-login') {
              return tr('studio.composer.placeholder.needLogin')
            }
            return tr('studio.composer.placeholder.offline')
          })()

  void createDraftTick
  const createSaveDirty =
    isCreateDraftDirty(createDraftRef.current, lastPersistedDraftRef.current) ||
    isCreateSaveNameDirty(app.name, nameDraft)
  const createSaveOnDisk =
    app.createPending === true ||
    !isStillEphemeralPending({
      pendingProp: pendingCreate,
      committed: committedRef.current,
    })
  const createSaveStatus = resolveCreateSaveStatus({
    onDisk: createSaveOnDisk,
    dirty: createSaveDirty,
    saving: createSaveBusy,
    failed: createSaveFailed,
  })
  const localeTag = getLocale() === 'en' ? 'en' : 'zh-CN'
  const draftSnap = createDraftRef.current
  const createImBarTarget = resolveCreateImBar(
    app.messages,
    selectedCreateMsgId,
  )
  const createImFollowUps =
    createImBarTarget.kind === 'brief'
      ? parseBriefFollowUps(
          app.messages.find((row) => row.id === createImBarTarget.messageId)
            ?.detail,
        )
      : []
  const createImPrefActions: CreateImBarAction[] = (
    createImBarTarget.kind === 'prefs'
      ? prefsForSituation(
          classifyCreateSituation('', {
            form: draftSnap.answers.form ?? 'app',
            domain: draftSnap.categoryId,
          }),
          { form: draftSnap.answers.form ?? 'app' },
        )
      : CREATE_PREF_DEFS.filter((def) => createImFollowUps.includes(def.id))
  ).flatMap((def) =>
    def.options
      .filter((opt) => opt.id !== CUSTOM_PREF_VALUE)
      .map((opt) => ({
        id: `pref:${def.id}:${opt.id}`,
        label: tr(opt.labelKey),
      })),
  )
  const hasCreateProgress = hasCreateConversationProgress(app.messages)
  const showLuckyLanding = shouldShowCreateLuckyLanding({
    showCreateSheet,
    hasProgress: hasCreateProgress,
    ideaScopeOpen,
    autoSubmit,
    hasIdeaCard,
    ideaBusy,
  })
  const selectedCategoryIds = ideaCategoryIdsFromDraft(draftSnap)
  const selectedTopicIds = ideaTopicIdsFromDraft(draftSnap)
  const selectedCapabilityIds = ideaCapabilityIdsFromDraft({
    capabilityIds: draftSnap.capabilityIds,
  })
  const luckyCanFire = canFireLucky({
    categoryIds: selectedCategoryIds,
    capabilityIds: selectedCapabilityIds,
    invokeActionKeys: draftSnap.invokeActionKeys,
    sparkPicks: draftSnap.sparkPicks,
  })
  const listedCategoryIds = ideaCategoriesForGuide({
    ...topicGuide,
  }).map((c) => c.id)
  const ideaScopeCategoryChips: CreateImBarAction[] = ideaCategoriesForGuide({
    ...topicGuide,
  }).map((c) => ({
    id: `cat:${c.id}`,
    label: localeTag === 'en' ? c.titleEn : c.titleZh,
  }))
  if (ideaScopeOpen && ideaScopeMulti) {
    ideaScopeCategoryChips.push({
      id: 'select_all_cats',
      label: tr('studio.createIm.selectAll'),
      ariaLabel: tr('studio.createIm.selectAllCategories'),
    })
  }
  const ideaScopeTopicList = selectedCategoryIds.length
    ? topicsForCategories(selectedCategoryIds, {
        ...topicGuide,
      })
    : draftSnap.categoryId && !isCustomStoreId(draftSnap.categoryId)
      ? topicsForCategory(draftSnap.categoryId as IdeaCategoryId, {
          ...topicGuide,
        })
      : []
  const ideaScopeTopicChips: CreateImBarAction[] = ideaScopeTopicList.map(
    (topic) => ({
      id: `topic:${topic.id}`,
      label: localeTag === 'en' ? topic.titleEn : topic.titleZh,
    }),
  )
  if (ideaScopeOpen && ideaScopeMulti && selectedCategoryIds.length) {
    ideaScopeTopicChips.push({
      id: 'select_all_topics',
      label: tr('studio.createIm.selectAll'),
      ariaLabel: tr('studio.createIm.selectAllTopics'),
    })
  }
  const selectedMixReady = Boolean(
    themeStartMixIdeaSeed({
      sparkPicks: draftSnap.sparkPicks,
      mixes: sparkBoard.mixes,
    }),
  )
  const briefNotesReady = Boolean(
    (draftSnap.ideaNotes ?? '').trim() ||
      (createPage === 'idea' &&
        !ideaScopeOpen &&
        (draft.trim() || (composerDraftRef.current ?? '').trim())),
  )
  const selectedIdeaReady = app.messages.some(
    (row) => row.id === selectedCreateMsgId && isCompletedIdeaCard(row),
  )
  const iterateComposerVisible = createPageShowsComposer({
    page: createPage,
    opened: createComposerOpen || awaitingUser,
  })
  const createImCommandLabels: CreateImCommandLabels = {
    startMaking: tr('chrome.createGuide.brief.start'),
    pushIdeas: tr('studio.createIm.pushIdeas'),
    pushIdeasAgain: tr('studio.createIm.pushIdeasAgain'),
    lucky: tr('studio.createIm.lucky'),
    luckyAgain: tr('studio.createIm.luckyAgain'),
    discard: tr('studio.createIm.discard'),
    keep: tr('studio.createIm.keep'),
    execute: tr('studio.createIm.execute'),
    kit: tr('studio.createIm.kit'),
    keepList:
      keptIdeas.length > 0
        ? `${tr('studio.createIm.keepList')}（${keptIdeas.length}）`
        : tr('studio.createIm.keepList'),
    closeInspire: tr('studio.createIm.inspireClose'),
    useIdea: tr('studio.createIm.useIdea'),
    forkIdea: tr('studio.createIm.forkIdea'),
    scopeTabs: tr('studio.createIm.scopeTabs'),
    extraNotes: tr('studio.createIm.extraNotes'),
    cancelInput: tr('studio.createIm.cancelInput'),
    iterateConfirm: tr('studio.createIm.iterateConfirm'),
    iterateScope: tr('studio.createIm.iterateScope'),
  }
  const createImCommandFacts: CreateImCommandFacts = {
    page: createPage,
    inspireOpen: ideaScopeOpen,
    supplementOpen: scopeSupplementOpen,
    iterateScope,
    barKind: createImBarTarget.kind,
    hasNotes: briefNotesReady,
    hasSparkParts: sparkBoard.parts.length > 0,
    hasSelectedMix: selectedMixReady,
    hasIdeaCard: hasAdoptableIdea,
    hasInspireBoard,
    hasInspirePreview: hasInspireSelection,
    selectedIdeaReady,
    createComposerOpen,
    iterateComposerVisible,
    luckyCanFire,
    sparkBusy,
  }
  const createImCommandSurface = resolveCreateImCommandSurface(
    createImCommandFacts,
  )
  const createImFootCommands = resolveCreateImFootCommands(
    createImCommandFacts,
    createImCommandLabels,
  )
  /** Iterate foot commands live in the confirm panel, not the action bar. */
  const suppressIterateFootCommands =
    createImCommandSurface === 'iterate_foot'
  const teachingExamples =
    createImCommandSurface === 'choice' &&
    (createImBarTarget.kind === 'category' ||
      createImBarTarget.kind === 'topic')
      ? examplesForLucky(
          draftSnap.categoryId && !isCustomStoreId(draftSnap.categoryId)
            ? (draftSnap.categoryId as LuckyPoolId)
            : 'all',
          {
            ...topicGuide,
            topicId:
              draftSnap.topicId && !isCustomStoreId(draftSnap.topicId)
                ? draftSnap.topicId
                : null,
          },
        ).slice(0, 4)
      : []
  const createImBarActionList = createImSurfaceShowsScopeChips(
    createImCommandSurface,
  )
    ? [
        ...ideaScopeCategoryChips,
        ...ideaScopeTopicChips,
        ...createImFootCommands,
      ]
    : createImCommandSurface === 'choice'
      ? [
          ...createImBarActions(createImBarTarget.kind, {
            categories: ideaScopeCategoryChips,
            topics: ideaScopeTopicChips,
            prefs: createImPrefActions,
            other: tr('chrome.createGuide.picker.other'),
            lucky: tr('studio.createIm.lucky'),
            luckyAgain: luckyAgainLabel,
            useIdea: tr('studio.createIm.useIdea'),
            forkIdea: tr('studio.createIm.forkIdea'),
            reselectPrefs: tr('studio.createIm.reselectPrefs'),
            pickPrefs: tr('studio.createIm.pickPrefs'),
            startMaking: tr('chrome.createGuide.brief.start'),
            scopeTabs: tr('studio.createIm.scopeTabs'),
            briefLoading: Boolean(createBrief?.loading),
          }),
          ...teachingExamples.map((ex) => ({
            id: `example:${ex.id}`,
            label: localeTag === 'en' ? ex.titleEn : ex.titleZh,
            kind: 'form' as const,
          })),
        ]
      : createImFootCommands

  const pickTeachingExample = useCallback(
    (exampleId: string) => {
      const ex = getExampleById(exampleId)
      if (!ex) return
      void appendTranscript(
        createImOpUser(
          'idea',
          getLocale() === 'en' ? ex.titleEn : ex.titleZh,
        ),
      )
      void appendTranscript(
        createImResult(
          'idea',
          examplePrompt(ex, getLocale() === 'en' ? 'en' : 'zh-CN'),
        ),
      )
    },
    [appendTranscript],
  )

  const collapseIdeaScopeMulti = useCallback(() => {
    applyIdeaScopeCollapse()
    const current = ideaCapabilityIdsFromDraft({
      capabilityIds: createDraftRef.current.capabilityIds,
    })
    const nextCaps = collapseCapabilitySelection(current)
    const currentKeys = invokeActionKeysFromDraft({
      invokeActionKeys: createDraftRef.current.invokeActionKeys,
    })
    const nextKeys =
      currentKeys.length > 1 ? currentKeys.slice(-1) : currentKeys
    const capsChanged = nextCaps.join('\0') !== current.join('\0')
    const keysChanged = nextKeys.join('\0') !== currentKeys.join('\0')
    if (!capsChanged && !keysChanged) return
    patchCreateDraft({
      ...(capsChanged ? { capabilityIds: nextCaps } : {}),
      ...(keysChanged ? { invokeActionKeys: nextKeys } : {}),
    })
    persistDraftActionFlags(
      {
        capabilityIds: nextCaps,
        invokeActionKeys: nextKeys,
      },
      'replace',
    )
  }, [applyIdeaScopeCollapse, patchCreateDraft])
  const {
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
  } = useStudioIdeaWorkActions(studioBag)

  const showChatInspireEntry = shouldShowChatInspireEntry({
    showCreateSheet,
    hasProgress: hasCreateProgress,
    ideaScopeOpen,
    autoSubmit,
    iterateScope,
  })
  const emptyCreatePicker =
    features.emptyLead === 'notice' ? (
      <Notice tone="neutral" compact>
        {features.noticeText || ''}
      </Notice>
    ) : showChatInspireEntry ? (
      <div
        className="studio-create-im-brief studio-chat-empty"
        data-testid="create-idea-brief"
      >
        <button
          type="button"
          className="glass-primary"
          data-testid="create-inspire-open"
          disabled={Boolean(busy) || Boolean(ideaBusy)}
          onClick={() => openIdeaScope({ preserve: true })}
        >
          {tr('studio.createIm.inspire')}
        </button>
        <StudioChatQuickStarts
          items={resolveCreateImQuickStarts(ideaScopeCategoryChips)}
          disabled={Boolean(busy) || Boolean(ideaBusy)}
          onPick={(id, label) => {
            openIdeaScope({ preserve: true })
            // 与点灵感范围里的分类同一条意图；dispatch 在同一次渲染稍后挂到 studioBag。
            studioBag.dispatchCreateImIntent({
              ...parseCreateImActionId(id),
              label,
              actionId: id,
            })
          }}
        />
      </div>
    ) : null

  return {
    hasIdeaCard,
    hasAdoptableIdea,
    ideaFresh,
    luckyAgainLabel,
    ideaBusyPrevRef,
    ideaScopeDraftRef,
    showCreateSheet,
    composerPlaceholder,
    emptyCreatePicker,
    createSaveDirty,
    createSaveOnDisk,
    createSaveStatus,
    localeTag,
    draftSnap,
    createImBarTarget,
    createImFollowUps,
    createImPrefActions,
    hasCreateProgress,
    showLuckyLanding,
    selectedCategoryIds,
    selectedTopicIds,
    selectedCapabilityIds,
    luckyCanFire,
    listedCategoryIds,
    ideaScopeCategoryChips,
    ideaScopeTopicList,
    ideaScopeTopicChips,
    selectedMixReady,
    briefNotesReady,
    selectedIdeaReady,
    iterateComposerVisible,
    createImCommandLabels,
    createImCommandFacts,
    createImCommandSurface,
    createImFootCommands,
    suppressIterateFootCommands,
    teachingExamples,
    createImBarActionList,
    pickTeachingExample,
    collapseIdeaScopeMulti,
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
