import {
  useCallback,
  useEffect,
  useRef,
} from 'react'
import type { AskChipId } from '../../../lib/agent/askResume'
import { ideaCapabilityIdsFromDraft } from '../../../lib/createGuide/ideaCapabilities'
import {
  ideaScopePurposePicks,
  ideaScopeCapabilityPicks,
} from '../../../lib/createGuide/ideaScopePicks.ts'
import { resolveHostUiKind } from '../../../lib/hostUiKind.ts'
import { getLocale } from '../../../lib/i18n/runtime.ts'
import {
  ideaCategoryIdsFromDraft,
  ideaTopicIdsFromDraft,
  applyScopeSnapshotWrite,
} from '../../../lib/studio/createImTurns.ts'
import { hasPreviewableCreateLayout } from '../../../lib/studio/createLayout.ts'
import { shouldAutoOpenCreatePreviewPage } from '../../../lib/studio/createMobileMode.ts'
import { isEmptyStarterApp } from '../../../lib/studio/emptyStarter.ts'
import { shouldHideFromLauncher } from '../../../lib/libraryOrg.ts'
import {
  hasUsableCreatePlan,
  isCreateExecuting,
  isCreatePlanConfirmed,
  shouldRevealCreatePlanSurface,
} from '../../../lib/studio/createPlan.ts'
import {
  classifyCreateSituation,
  prefsForSituation,
  CUSTOM_PREF_VALUE,
  prefDimLabel,
} from '../../../lib/studio/createPrefs.ts'
import {
  defaultCreatePage,
  isCreatePreviewUsable,
  resolveCreateStageOccupancy,
  createStageShowsWork,
  shouldAutoOpenCreatePreviewOnOccupancyChange,
  shouldLeavePlanPage,
  type CreatePageId,
} from '../../../lib/studio/createSurfaces.ts'
import { shouldBlockLeaveDuringShowcase } from '../../../lib/studio/companionShowcase.ts'
import {
  getCompanionShowcaseState,
  requestCompanionShowcase,
} from '../../../lib/studio/companionShowcaseStore.ts'
import { setCreatePageOpenSource } from '../../../lib/studio/createPageOpenSource.ts'
import type { ChatChoiceChip } from '../../../types'

export function useStudioAskHandlers(studioBag: Record<string, any>) {
  const {
    answerAsk,
    app,
    appRef,
    busy,
    createDraftRef,
    createPage,
    createPrefsAsk,
    dismissPendingAsk,
    dismissPendingContinue,
    features,
    holdCreateCover,
    occupancyRef,
    persistTranscriptMessages,
    planAutoOpenRef,
    prevUsableCreatePlanRef,
    persistLauncherReveal,
    previewUsableLatch,
    sawBusyForPreviewRef,
    setAutoMakeBanner,
    setKeepForegroundBanner,
    setBubbleSnooze,
    setCreatePage,
    setPreviewUsableLatch,
    setSelectedCreateMsgId,
    stop,
    topicGuide,
    tr,
  } = studioBag
  const stopRun = useCallback(() => {
    stop()
    setAutoMakeBanner(false)
    setKeepForegroundBanner(false)
  }, [stop])

  const previewUsable = isCreatePreviewUsable({
    previewReady: hasPreviewableCreateLayout(app.files),
    holdCreateCover,
    busy,
    latchedUsable: previewUsableLatch,
  })
  const occupancy = resolveCreateStageOccupancy({
    previewUsable,
    hasPlan: Boolean(features.showCreateGuide && hasUsableCreatePlan(app.createPlan)),
  })
  const previewCoversList = createStageShowsWork(occupancy)
  useEffect(() => {
    if (!previewUsable) return
    setPreviewUsableLatch(true)
    // First usable version: put the icon on home now — do not wait for 运行 / 返回.
    const current = appRef.current
    if (isEmptyStarterApp(current.files)) return
    if (!hasPreviewableCreateLayout(current.files)) return
    if (!shouldHideFromLauncher(current)) return
    void persistLauncherReveal?.()
  }, [appRef, persistLauncherReveal, previewUsable, setPreviewUsableLatch])
  useEffect(() => {
    if (!previewCoversList) return
    setSelectedCreateMsgId(null)
  }, [previewCoversList])
  useEffect(() => {
    if (busy) sawBusyForPreviewRef.current = true
  }, [busy, sawBusyForPreviewRef])
  useEffect(() => {
    if (
      shouldAutoOpenCreatePreviewOnOccupancyChange({
        prevOccupancy: occupancyRef.current,
        occupancy,
        sawBusyInSession: sawBusyForPreviewRef.current,
      })
    ) {
      if (shouldAutoOpenCreatePreviewPage(resolveHostUiKind())) {
        const showcasing = getCompanionShowcaseState().activeKind != null
        if (showcasing || createPage === 'plan') {
          // Let the showcase queue open preview after the plan morph finishes.
          requestCompanionShowcase('preview', 'system')
        } else {
          setCreatePageOpenSource('system')
          setCreatePage('preview')
        }
      }
    }
    occupancyRef.current = occupancy
  }, [occupancy, createPage, occupancyRef, sawBusyForPreviewRef])

  useEffect(() => {
    const usable = hasUsableCreatePlan(app.createPlan)
    const confirmed = isCreatePlanConfirmed(app.createPlan)
    if (
      shouldRevealCreatePlanSurface({
        wasUsable: prevUsableCreatePlanRef.current,
        usable,
        confirmed,
        surface: createPage,
      })
    ) {
      // Mark rising-edge consumed before setState — otherwise closing the plan
      // companion modal (process) re-triggers reveal while wasUsable is still false.
      prevUsableCreatePlanRef.current = true
      if (createPage !== 'plan') {
        planAutoOpenRef.current = true
        setCreatePageOpenSource('system')
        setCreatePage('plan')
      }
      return
    }
    prevUsableCreatePlanRef.current = usable
  }, [app.createPlan, app.id, createPage])

  // System showcase owns auto-leave (morph to bubble). Legacy executing→leave
  // stays for the rare case showcase is not running, but never while showcasing.
  const planExecuting = isCreateExecuting(app.createPlan)
  const prevPageForPlanRef = useRef<CreatePageId>(createPage)
  useEffect(() => {
    const leftPlan = prevPageForPlanRef.current === 'plan' && createPage !== 'plan'
    prevPageForPlanRef.current = createPage
    if (leftPlan) planAutoOpenRef.current = false
    const showcasing =
      getCompanionShowcaseState().activeKind != null ||
      getCompanionShowcaseState().phase === 'collapsing'
    if (
      shouldBlockLeaveDuringShowcase({
        showcasing,
        page: createPage,
      })
    ) {
      return
    }
    if (
      shouldLeavePlanPage({
        page: createPage,
        autoOpened: planAutoOpenRef.current,
        executing: planExecuting,
      })
    ) {
      planAutoOpenRef.current = false
      setCreatePage(defaultCreatePage(occupancy))
    }
  }, [createPage, planExecuting, occupancy])

  const clearBubbleDismissSnooze = useCallback(() => {
    setBubbleSnooze((prev) => (prev.id === 'once' ? { id: 'none' } : prev))
  }, [])

  const handleAnswerAsk = useCallback(
    async (opt: string, chipId?: AskChipId) => {
      if (createPrefsAsk) {
        createPrefsAsk.answer(opt)
        return
      }
      if (chipId === 'accept') {
        clearBubbleDismissSnooze()
      }
      await answerAsk(opt, chipId)
    },
    [
      answerAsk,
      clearBubbleDismissSnooze,
      createPrefsAsk,
    ],
  )

  const handleDismissAsk = useCallback(async () => {
    if (createPrefsAsk) {
      createPrefsAsk.dismiss()
      return
    }
    clearBubbleDismissSnooze()
    await dismissPendingAsk()
  }, [clearBubbleDismissSnooze, createPrefsAsk, dismissPendingAsk])

  const handleDismissContinue = useCallback(async () => {
    clearBubbleDismissSnooze()
    await dismissPendingContinue()
  }, [clearBubbleDismissSnooze, dismissPendingContinue])

  const prefHintsFromDraft = useCallback(() => {
    const draftSnap = createDraftRef.current
    const form = draftSnap.answers.form ?? 'app'
    const situation = classifyCreateSituation('', {
      form,
      domain: draftSnap.categoryId,
    })
    return prefsForSituation(situation, { form })
      .map((def) => {
        const value = draftSnap.answers[def.id] ?? def.defaultValue
        if (value === CUSTOM_PREF_VALUE) {
          return (draftSnap.customs[def.id] ?? '').trim() || tr('studio.createPrefs.opt.custom')
        }
        const opt = def.options.find((row) => row.id === value)
        return opt ? tr(opt.labelKey) : value
      })
      .filter(Boolean)
      .join(' · ')
  }, [tr])

  const prefsChipsFromDraft = useCallback(() => {
    const draftSnap = createDraftRef.current
    const form = draftSnap.answers.form ?? 'app'
    const situation = classifyCreateSituation('', {
      form,
      domain: draftSnap.categoryId,
    })
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    return prefsForSituation(situation, { form }).map((def) => {
      const value = draftSnap.answers[def.id] ?? def.defaultValue
      const label =
        value === CUSTOM_PREF_VALUE
          ? (draftSnap.customs[def.id] ?? '').trim() ||
            tr('studio.createPrefs.opt.custom')
          : def.options.find((row) => row.id === value)
            ? tr(def.options.find((row) => row.id === value)!.labelKey)
            : value
      return {
        id: def.id,
        label,
        dimLabel: prefDimLabel(def.id, locale),
      }
    })
  }, [tr])


  const purposeChipsFromDraft = useCallback((): ChatChoiceChip[] => {
    const draft = createDraftRef.current
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const dim = tr('studio.createIm.scopeTab.categories')
    return ideaScopePurposePicks({
      locale,
      categoryIds: ideaCategoryIdsFromDraft(draft),
      topicIds: ideaTopicIdsFromDraft(draft),
      categoryLabel: draft.categoryLabel,
      topicLabel: draft.topicLabel,
      sparkPicks: draft.sparkPicks,
      ...topicGuide,
    }).map((pick) => ({
      id: pick.key,
      label:
        pick.parentLabel && pick.parentLabel !== pick.label
          ? `${pick.parentLabel} · ${pick.label}`
          : pick.label,
      dimLabel: dim,
    }))
  }, [topicGuide])

  const capabilityChipsFromDraft = useCallback((): ChatChoiceChip[] => {
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const dim = tr('studio.createIm.scopeTab.capabilities')
    return ideaScopeCapabilityPicks(
      ideaCapabilityIdsFromDraft({
        capabilityIds: createDraftRef.current.capabilityIds,
      }),
      locale,
    ).map((pick) => ({
      id: pick.key,
      label: pick.label,
      dimLabel: pick.parentLabel || dim,
    }))
  }, [])

  const flushScopeChoices = useCallback(() => {
    persistTranscriptMessages(
      applyScopeSnapshotWrite(appRef.current.messages, {
        snapshot: [
          ...purposeChipsFromDraft(),
          ...capabilityChipsFromDraft(),
          ...prefsChipsFromDraft(),
        ],
        locale: getLocale() === 'en' ? 'en' : 'zh-CN',
      }),
    )
  }, [
    capabilityChipsFromDraft,
    persistTranscriptMessages,
    prefsChipsFromDraft,
    purposeChipsFromDraft,
  ])
  return {
    stopRun,
    previewUsable,
    occupancy,
    previewCoversList,
    clearBubbleDismissSnooze,
    handleAnswerAsk,
    handleDismissAsk,
    handleDismissContinue,
    prefHintsFromDraft,
    prefsChipsFromDraft,
    purposeChipsFromDraft,
    capabilityChipsFromDraft,
    flushScopeChoices,
  }
}
