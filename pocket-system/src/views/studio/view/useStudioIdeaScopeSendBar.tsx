import { buildIdeaScopeCascade } from './ideaScopeCascade.tsx'
import { useEffect } from 'react'
import { Button } from '../../../components/Button'
import { parseBrainstormFormBias, parseBrainstormIdeaStyle } from '../../../lib/createGuide/brainstormKeywords.ts'
import { parseIdeaAppActionChipId, groupIdeaAppActions, invokeActionKeysFromDraft } from '../../../lib/createGuide/ideaAppActions.ts'
import {
  capabilityComboPressed,
  ideaCapabilityLane,
  isIdeaComboRowCapabilityId,
  ideaComboLanes,
  ideaCombosForLane,
  ideaComboRowCapabilities,
  IDEA_CAPABILITY_GROUPS,
  ideaCapabilityLanesForGroup,
  ideaCapabilitiesForGroup,
  ideaCapabilityLabel,
  ideaCapabilityLabelKey,
} from '../../../lib/createGuide/ideaCapabilities'
import {
  keptIdeaDraftPatch,
  keptIdeaCardText,
  writeKeptIdeas,
  dropKeptIdea,
  loadKeptIdeas,
} from '../../../lib/createGuide/ideaKeep.ts'
import { ideaScopePrefCatalog, ideaScopePrefOptions, ideaScopePickGroups } from '../../../lib/createGuide/ideaScopePicks.ts'
import { isCustomStoreId, storeCategoryLabel } from '../../../lib/createGuide/topics'
import { isCreateImCommandEnabled } from '../../../lib/studio/createImCommands.ts'
import {
  createImControlKind,
  parseCreateImActionId,
  isCreateImChoiceChip,
  type CreateImBarAction,
} from '../../../lib/studio/createImIntent.ts'
import {
  resolveCreateImCategoryCascade,
  createImCascadeParentLabel,
  shouldHideCreateIdeaBar,
  shouldShowCreateImActionBar,
  ideaTitleFromCard,
  ideaGoalFromCard,
} from '../../../lib/studio/createImTurns.ts'
import { hasPreviewableCreateLayout } from '../../../lib/studio/createLayout.ts'
import { CREATE_PREF_DEFS, classifyCreateSituation } from '../../../lib/studio/createPrefs.ts'
import type { IdeaBenchModel } from '../../../lib/studio/createSurfaceBridge.tsx'
import { ideaFreezeLog } from '../../../lib/studio/ideaFreezeDebug.ts'
import { createImListBusy } from '../../../lib/studio/imRows.ts'
import { requireSessionActions } from '../../../lib/studio/sessionActions.ts'

export function useStudioIdeaScopeSendBar(studioBag: Record<string, any>) {
  const {
    busy,
    addCustomSparkWord,
    app,
    clearIdeaScopePick,
    clearSparkDirection,
    clearSparkIdeas,
    collapseIdeaScopeMulti,
    createBrief,
    createComposerMode,
    createComposerOpen,
    createImBarActionList,
    createImBarTarget,
    createImCommandFacts,
    createPage,
    dispatchCreateImIntent,
    draftSnap,
    hasIdeaCard,
    hasInspireBoard,
    ideaActionCatalog,
    ideaBenchOverlay,
    ideaBusy,
    ideaScopeCapGroupId,
    ideaScopeCategoryChips,
    ideaScopeMulti,
    ideaScopeMultiRef,
    ideaScopeOpen,
    ideaScopePrefDimId,
    ideaScopeTab,
    ideaScopeTopicChips,
    ideaScopeTopicList,
    ideaSpotMix,
    inspireBoardCards,
    inspireIdeasPaneRef,
    inspirePick,
    iterateScope,
    iterateSteerInput,
    jumpIdeaScopePick,
    keptIdeas,
    listedCategoryIds,
    localeTag,
    onIdeaDirectionScopeChange,
    changeIdeaDirection,
    patchCreateDraft,
    pluginHost,
    previewCoversList,
    previewFiles,
    scopeSupplementOpen,
    selectInspireMix,
    selectInspirePreview,
    selectedCapabilityIds,
    selectedCategoryIds,
    selectedTopicIds,
    runBrainstorm,
    sendPending,
    setCreateComposerMode,
    setCreateComposerOpen,
    setCreatePage,
    setIdeaBenchOverlay,
    setIdeaScopeMulti,
    setIdeaScopeTab,
    setKeptIdeas,
    setSparkAddEditing,
    setSparkCustomDraft,
    showLuckyLanding,
    sparkAddEditing,
    sparkBoard,
    sparkBurst,
    sparkBusy,
    sparkCustomDraft,
    sparkError,
    sparkPointsBlock,
    onGoSettings,
    suppressIterateFootCommands,
    toggleSparkWord,
    topicGuide,
    tr,
  } = studioBag
const createImWorking = createImListBusy({
    agentBusy: busy,
    ideaBusy,
    briefLoading: Boolean(createBrief?.loading),
    sendPending,
  })
  const { formatIterateSteer } = studioBag


  const renderCreateImAction = (action: CreateImBarAction) => {
    const kind = action.kind ?? createImControlKind(action.id)
    const catId = action.id.startsWith('cat:') ? action.id.slice(4) : ''
    const topicId = action.id.startsWith('topic:') ? action.id.slice(6) : ''
    const capId = action.id.startsWith('cap:') ? action.id.slice(4) : ''
    const comboId = action.id.startsWith('combo:') ? action.id.slice(6) : ''
    const capGroupId = action.id.startsWith('capgroup:')
      ? action.id.slice('capgroup:'.length)
      : ''
    const prefDimId = action.id.startsWith('prefdim:')
      ? action.id.slice('prefdim:'.length)
      : ''
    const prefPick =
      action.id.startsWith('pref:') && action.id.split(':').length >= 3
        ? {
            id: action.id.slice(5, action.id.indexOf(':', 5)),
            value: action.id.slice(action.id.indexOf(':', 5) + 1),
          }
        : null
    const allCatsPressed =
      action.id === 'select_all_cats' &&
      listedCategoryIds.length > 0 &&
      listedCategoryIds.every((id) => selectedCategoryIds.includes(id))
    const listedTopicIds = ideaScopeTopicList.map((topic) => topic.id)
    const allTopicsPressed =
      action.id === 'select_all_topics' &&
      listedTopicIds.length > 0 &&
      listedTopicIds.every((id) => selectedTopicIds.includes(id))
    const actionKey = parseIdeaAppActionChipId(action.id)
    const pressed = ideaScopeOpen
      ? (Boolean(catId) && selectedCategoryIds.includes(catId)) ||
        (Boolean(topicId) && selectedTopicIds.includes(topicId)) ||
        (Boolean(capId) && selectedCapabilityIds.some((id) => id === capId)) ||
        (Boolean(comboId) &&
          capabilityComboPressed(selectedCapabilityIds, comboId)) ||
        (Boolean(capGroupId) && ideaScopeCapGroupId === capGroupId) ||
        (Boolean(prefDimId) && ideaScopePrefDimId === prefDimId) ||
        (Boolean(actionKey) && selectedInvokeKeys.includes(actionKey)) ||
        (prefPick != null &&
          (() => {
            const def = CREATE_PREF_DEFS.find((row) => row.id === prefPick.id)
            if (!def) return false
            return (
              (draftSnap.answers[def.id] ?? def.defaultValue) === prefPick.value
            )
          })()) ||
        allCatsPressed ||
        allTopicsPressed ||
        action.id === 'extra_notes' &&
          createComposerOpen &&
          createComposerMode === 'notes'
      : action.id === `cat:${draftSnap.categoryId ?? ''}` ||
        action.id === `topic:${draftSnap.topicId ?? ''}` ||
        (action.id === 'other' && isCustomStoreId(draftSnap.categoryId)) ||
        (action.id === 'topic:custom' && isCustomStoreId(draftSnap.topicId))
    const commandEnabled = isCreateImCommandEnabled(action.id, {
      ...createImCommandFacts,
      createImWorking,
      iterateSteerReady: Boolean(formatIterateSteer(iterateSteerInput())),
    })
    const lane = capId
      ? ideaCapabilityLane(capId)
      : comboId
        ? ideaCapabilityLane(comboId)
        : undefined
    const laneLabel = lane
      ? tr(`studio.createIm.capabilityLane.${lane}`)
      : ''
    return (
      <Button
        key={action.id}
        size="sm"
        variant={kind === 'command' ? 'primary' : 'ghost'}
        className={
          action.id.startsWith('combo:') ||
          (Boolean(capId) && isIdeaComboRowCapabilityId(capId))
            ? 'is-bundle'
            : undefined
        }
        data-create-im-action={action.id}
        data-kind={kind}
        data-lane={lane}
        aria-label={
          action.ariaLabel ??
          (laneLabel
            ? `${action.label}${localeTag === 'en' ? ', ' : '，'}${laneLabel}`
            : undefined)
        }
        aria-pressed={
          kind === 'form' &&
          (isCreateImChoiceChip(action.id) || action.id === 'extra_notes')
            ? pressed
            : undefined
        }
        disabled={!commandEnabled}
        onClick={() =>
          dispatchCreateImIntent({
            ...parseCreateImActionId(action.id),
            label: action.label,
            actionId: action.id,
          })
        }
      >
        {action.label}
      </Button>
    )
  }
  const categoryAskBar =
    createImBarTarget.kind === 'category' || createImBarTarget.kind === 'topic'
  const categoryChips =
    ideaScopeOpen || scopeSupplementOpen
      ? ideaScopeCategoryChips
      : createImBarActionList.filter((action) => action.id.startsWith('cat:'))
  const topicChips =
    ideaScopeOpen || scopeSupplementOpen
      ? ideaScopeTopicChips
      : createImBarActionList.filter((action) => action.id.startsWith('topic:'))
  const prefChips = createImBarActionList.filter((action) =>
    action.id.startsWith('pref:'),
  )
  const exampleChips = createImBarActionList.filter((action) =>
    action.id.startsWith('example:'),
  )
  const ideaScopeGroupBlocks = [
    {
      id: 'combo',
      title: tr('studio.createIm.capabilityGroup.combo'),
      lanes: ideaComboLanes().map((lane) => ({
        lane,
        chips: [
          ...ideaCombosForLane(lane).map((combo) => ({
            id: `combo:${combo.id}`,
            label: tr(`studio.createIm.combo.${combo.id}`),
          })),
          ...ideaComboRowCapabilities(lane).map((cap) => ({
            id: `cap:${cap.id}`,
            label: tr(ideaCapabilityLabelKey(cap)),
          })),
        ] as CreateImBarAction[],
      })),
    },
    ...IDEA_CAPABILITY_GROUPS.map((group) => ({
      id: group.id,
      title: tr(`studio.createIm.capabilityGroup.${group.id}`),
      lanes: ideaCapabilityLanesForGroup(group.id).map((lane) => ({
        lane,
        chips: ideaCapabilitiesForGroup(group.id, lane).map((cap) => ({
          id: `cap:${cap.id}`,
          label: tr(ideaCapabilityLabelKey(cap)),
        })),
      })),
    })),
  ].filter((block) => block.lanes.length > 0)
  const ideaScopeCapGroupChips: CreateImBarAction[] = ideaScopeGroupBlocks.map(
    (block) => ({
      id: `capgroup:${block.id}`,
      label: block.title,
    }),
  )
  const ideaScopeOpenGroup = ideaScopeGroupBlocks.find(
    (block) => block.id === ideaScopeCapGroupId,
  )
  const ideaScopePrefDefs = ideaScopePrefCatalog({
    situation: classifyCreateSituation('', {
      form: draftSnap.answers.form ?? 'app',
      domain: draftSnap.categoryId,
    }),
    form: draftSnap.answers.form ?? 'app',
  })
  const ideaScopePrefDimChips: CreateImBarAction[] = ideaScopePrefDefs.map(
    (def) => ({
      id: `prefdim:${def.id}`,
      label: tr(`studio.createPrefs.dim.${def.id}`),
    }),
  )
  const ideaScopePrefOptionChips: CreateImBarAction[] = ideaScopePrefOptions(
    ideaScopePrefDefs.find((def) => def.id === ideaScopePrefDimId),
  ).map((opt) => ({
    id: `pref:${ideaScopePrefDimId}:${opt.id}`,
    label: tr(opt.labelKey),
  }))
  const ideaScopeActionGroups = groupIdeaAppActions(ideaActionCatalog)
  const selectedInvokeKeys = invokeActionKeysFromDraft({
    invokeActionKeys: draftSnap.invokeActionKeys,
  })
  const commandChips = createImBarActionList.filter(
    (action) => !isCreateImChoiceChip(action.id),
  )
  const categoryOther: CreateImBarAction = {
    id: 'other',
    label: tr('chrome.createGuide.picker.other'),
  }
  const categoryCascade = resolveCreateImCategoryCascade({
    showParent:
      ideaScopeOpen ||
      scopeSupplementOpen ||
      createImBarTarget.kind === 'category',
    topicCount: topicChips.length,
    parentLabel:
      ideaScopeOpen || scopeSupplementOpen
      ? selectedCategoryIds.length === 1
        ? storeCategoryLabel(selectedCategoryIds[0], localeTag)
        : ''
      : createImCascadeParentLabel(
          draftSnap.categoryLabel,
          storeCategoryLabel(draftSnap.categoryId, localeTag),
        ),
  })
  const topicGroupLabel = categoryCascade.childCategory
    ? tr('chrome.createGuide.picker.topicsIn', {
        category: categoryCascade.childCategory,
      })
    : ''
  const showIdeaScopeBar = ideaScopeOpen || scopeSupplementOpen
  const inspirePanelOpen = ideaScopeOpen
  const ideaScopePickRows = showIdeaScopeBar
    ? ideaScopePickGroups({
        locale: localeTag,
        categoryIds: selectedCategoryIds,
        topicIds: selectedTopicIds,
        categoryLabel: draftSnap.categoryLabel,
        topicLabel: draftSnap.topicLabel,
        capabilityIds: selectedCapabilityIds,
        invokeActionKeys: draftSnap.invokeActionKeys,
        actionCatalog: ideaActionCatalog,
        answers: draftSnap.answers,
        customs: draftSnap.customs,
        situation: classifyCreateSituation('', {
          form: draftSnap.answers.form ?? 'app',
          domain: draftSnap.categoryId,
        }),
        form: draftSnap.answers.form ?? 'app',
        sparkPicks: draftSnap.sparkPicks,
        ...topicGuide,
        tr,
      })
    : []
  const showParentChoice =
    categoryCascade.showParent &&
    (categoryChips.length > 0 || (categoryAskBar && !showIdeaScopeBar))
  const showChildChoice = categoryCascade.showChild && topicChips.length > 0
  const selectedSparkWords = new Set(
    (draftSnap.sparkPicks ?? []).map((word) => word.trim()).filter(Boolean),
  )
  const showChoicePanel =
    showIdeaScopeBar ||
    showParentChoice ||
    showChildChoice ||
    prefChips.length > 0 ||
    exampleChips.length > 0
  const hideIdeaBarWhileWorking = shouldHideCreateIdeaBar({
    working: createImWorking,
    ideaBusy,
    barKind: createImBarTarget.kind,
  })
  const workingPreviewFiles = previewFiles || app.files
  const hasWorkingCreatePreview =
    hasPreviewableCreateLayout(workingPreviewFiles)
  const iterateOpenerOnly =
    iterateScope &&
    !showIdeaScopeBar &&
    commandChips.length === 1 &&
    (commandChips[0]?.id === 'idea_scope' ||
      commandChips[0]?.id === 'open_input')
  const showCreateImBar = shouldShowCreateImActionBar({
    previewCoversList,
    hideWhileWorking: hideIdeaBarWhileWorking,
    ideaScopeOpen: showIdeaScopeBar,
    luckyLanding: showLuckyLanding,
    barKind: createImBarTarget.kind,
    hasWorkingPreview: hasWorkingCreatePreview,
    iterateScope,
    busy: createImWorking,
  })
  useEffect(() => {
    ideaFreezeLog('create-im-chrome', {
      bar: createImBarTarget.kind,
      hasIdeaCard,
      ideaScopeOpen,
      ideaBusy,
      sparkBusy,
      createImWorking,
      hideIdeaBar: hideIdeaBarWhileWorking,
    })
  }, [
    createImBarTarget.kind,
    hasIdeaCard,
    ideaScopeOpen,
    ideaBusy,
    sparkBusy,
    createImWorking,
    hideIdeaBarWhileWorking,
  ])
  const ideaWorkbench = createPage === 'idea' && !iterateScope
  const scopeCascade = buildIdeaScopeCascade({
    addCustomSparkWord,
    categoryAskBar,
    categoryChips,
    categoryOther,
    clearIdeaScopePick,
    clearSparkDirection,
    clearSparkIdeas,
    collapseIdeaScopeMulti,
    createImWorking,
    exampleChips,
    hasInspireBoard,
    ideaBusy,
    ideaScopeActionGroups,
    ideaScopeCapGroupChips,
    ideaScopeMulti,
    ideaScopeMultiRef,
    ideaScopeOpenGroup,
    ideaScopePickRows,
    ideaScopePrefDimChips,
    ideaScopePrefDimId,
    ideaScopePrefOptionChips,
    ideaScopeTab,
    ideaWorkbench,
    inspireBoardCards,
    inspireIdeasPaneRef,
    inspirePanelOpen,
    inspirePick,
    jumpIdeaScopePick,
    prefChips,
    renderCreateImAction,
    runBrainstorm,
    selectInspireMix,
    selectInspirePreview,
    selectedSparkWords,
    setIdeaScopeMulti,
    setIdeaScopeTab,
    setSparkAddEditing,
    setSparkCustomDraft,
    showChildChoice,
    showChoicePanel,
    showIdeaScopeBar,
    showParentChoice,
    sparkAddEditing,
    sparkBoard,
    sparkBurst,
    sparkBusy,
    sparkCustomDraft,
    sparkError,
    sparkPointsBlock,
    app,
    onGoSettings,
    toggleSparkWord,
    topicChips,
    topicGroupLabel,
    tr,
  })

  const ideaSpotRow = inspireBoardCards.find((row) => row.source === 'lucky')
  const ideaSpotText =
    ideaSpotRow && ideaSpotRow.source === 'lucky' ? ideaSpotRow.text : ''
  const ideaKitTags = [
    ...selectedCapabilityIds.map((id) => ideaCapabilityLabel(id, localeTag)),
    ...invokeActionKeysFromDraft({
      invokeActionKeys: draftSnap.invokeActionKeys,
    }),
  ]
    .map((row) => row.trim())
    .filter(Boolean)
  const ideaBenchModel: IdeaBenchModel = {
      locale: localeTag,
      overlay: ideaBenchOverlay,
      kitBody: ideaBenchOverlay === 'kit' ? scopeCascade : null,
      kitTags: ideaKitTags,
      keeps: keptIdeas,
      cardTitle: sparkPointsBlock
        ? ''
        : ideaTitleFromCard(ideaSpotText) || '',
      cardBody: sparkPointsBlock ? '' : ideaGoalFromCard(ideaSpotText),
      cardMix: sparkPointsBlock ? '' : ideaSpotMix,
      notice: sparkError,
      loading: sparkBusy || ideaBusy,
      busy: createImWorking || sparkBusy || ideaBusy,
      labels: {
        refresh: tr('studio.createIm.refreshRandom'),
        changeDirection: tr('studio.createIm.changeDirection'),
        expand: tr('studio.createIm.expandLeaves'),
        collapse: tr('studio.createIm.collapseLeaves'),
        expandCard: tr('studio.createIm.expandCard'),
        notes: tr('studio.createIm.extraNotes'),
        notesClose: tr('studio.createIm.cancelInput'),
        more: tr('studio.createIm.more'),
        execute: tr('studio.createIm.execute'),
        discard: tr('studio.createIm.discard'),
        keep: tr('studio.createIm.keep'),
        fork: tr('studio.createIm.forkIdea'),
        kit: tr('studio.createIm.kit'),
        keepList: tr('studio.createIm.keepList'),
        emptyKeep: tr('studio.createIm.keepEmpty'),
        loading: tr('studio.createIm.brainstormBusy'),
        idle: tr('studio.createIm.spotTap'),
        scopePicks: tr('studio.createIm.scopePicks'),
        clearScope: tr('studio.createIm.clearScope'),
        leavesDone: tr('studio.createIm.leavesDone'),
        levelBack: tr('studio.createIm.levelBack'),
        descendantPicked: tr('studio.createIm.descendantPicked'),
      },
      notesOpen: createComposerOpen,
      active: createPage === 'idea' && ideaScopeOpen,
      onToggleNotes: () => {
        if (createComposerOpen) {
          setCreateComposerOpen(false)
          return
        }
        setCreateComposerMode('notes')
        setCreateComposerOpen(true)
      },
      onScopeChange: onIdeaDirectionScopeChange,
      onChangeDirection: changeIdeaDirection,
      onDiscard: () =>
        dispatchCreateImIntent({
          ...parseCreateImActionId('lucky'),
          label: tr('studio.createIm.discard'),
          actionId: 'lucky',
        }),
      onKeep: () =>
        dispatchCreateImIntent({
          ...parseCreateImActionId('keep_idea'),
          label: tr('studio.createIm.keep'),
          actionId: 'keep_idea',
        }),
      onExecute: () =>
        dispatchCreateImIntent({
          ...parseCreateImActionId('use_idea'),
          label: tr('studio.createIm.execute'),
          actionId: 'use_idea',
        }),
      onFork: () =>
        dispatchCreateImIntent({
          ...parseCreateImActionId('fork_idea'),
          label: tr('studio.createIm.forkIdea'),
          actionId: 'fork_idea',
        }),
      onOpenKit: () =>
        dispatchCreateImIntent({
          ...parseCreateImActionId('open_kit'),
          label: tr('studio.createIm.kit'),
          actionId: 'open_kit',
        }),
      onOpenKeeps: () =>
        dispatchCreateImIntent({
          ...parseCreateImActionId('open_keeps'),
          label: tr('studio.createIm.keepList'),
          actionId: 'open_keeps',
        }),
      onKeepExecute: (id) => {
        const item = keptIdeas.find((row) => row.id === id)
        if (!item) return
        const kitPatch = keptIdeaDraftPatch(item)
        const formBias = parseBrainstormFormBias(kitPatch.sparkFormBias)
        const ideaStyle = parseBrainstormIdeaStyle(kitPatch.sparkIdeaStyle)
        patchCreateDraft({
          capabilityIds: kitPatch.capabilityIds,
          invokeActionKeys: kitPatch.invokeActionKeys,
          sparkPicks: kitPatch.sparkPicks,
          ...(formBias ? { sparkFormBias: formBias } : {}),
          ...(ideaStyle ? { sparkIdeaStyle: ideaStyle } : {}),
        })
        setIdeaBenchOverlay('none')
        setCreatePage('process')
        void requireSessionActions(pluginHost).startIdea(keptIdeaCardText(item), undefined, {
          autoMake: true,
          adoptSeed: true,
        })
      },
      onKeepDiscard: (id) => {
        const next = writeKeptIdeas(dropKeptIdea(loadKeptIdeas(), id))
        setKeptIdeas(next)
      },
  }

  const createImActionBar = !showCreateImBar ? null : (
    <div
      className={[
        'studio-create-im-actions',
        iterateOpenerOnly && !suppressIterateFootCommands
          ? 'is-iterate-opener'
          : '',
        !(showIdeaScopeBar || createPage === 'idea') && scopeCascade
          ? 'has-cascade'
          : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {showIdeaScopeBar || createPage === 'idea' ? null : scopeCascade}
      {commandChips.length > 0 && !suppressIterateFootCommands ? (
        <div
          className={
            iterateOpenerOnly
              ? 'host-action-bar studio-create-im-commands is-iterate-opener'
              : 'host-action-bar studio-create-im-commands'
          }
        >
          {commandChips.map(renderCreateImAction)}
        </div>
      ) : null}
    </div>
  )
  return {
    createImWorking,
    renderCreateImAction,
    categoryAskBar,
    categoryChips,
    topicChips,
    prefChips,
    exampleChips,
    ideaScopeGroupBlocks,
    ideaScopeCapGroupChips,
    ideaScopeOpenGroup,
    ideaScopePrefDefs,
    ideaScopePrefDimChips,
    ideaScopePrefOptionChips,
    ideaScopeActionGroups,
    selectedInvokeKeys,
    commandChips,
    categoryOther,
    categoryCascade,
    topicGroupLabel,
    showIdeaScopeBar,
    inspirePanelOpen,
    ideaScopePickRows,
    showParentChoice,
    showChildChoice,
    selectedSparkWords,
    showChoicePanel,
    hideIdeaBarWhileWorking,
    workingPreviewFiles,
    hasWorkingCreatePreview,
    iterateOpenerOnly,
    showCreateImBar,
    ideaWorkbench,
    scopeCascade,
    ideaSpotRow,
    ideaSpotText,
    ideaKitTags,
    ideaBenchModel,
    createImActionBar,
  }
}
