import { observeHostLayout } from '../../lib/ui/observeHostLayout.ts'
import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { BaseChatPage } from '../../components/BaseChatPage'
import {
  AgentCompanionChrome,
  AgentCompanionCommandStrip,
} from '../../components/AgentCompanionChrome'
import { Button } from '../../components/Button'
import { PageBackButton } from '../../components/PageBackButton'
import { Notice } from '../../components/Notice'
import { StudioComposer, type StudioComposerProps } from '../../components/StudioComposer'
import { ParkedComposerPortal } from '../../components/PreviewFloatWindow'
import {
  getCompanionPageBodiesRevision,
  getCompanionPageBody,
  subscribeCompanionPageBodies,
} from '../../lib/studio/companionPageBodies.ts'
import { LIGHT_APP_PAGE } from '../../lib/studio/lightAppPages.ts'
import { isHomeApp } from '../../lib/homes'
import { getLocale } from '../../lib/i18n/runtime.ts'
import {
  isCreateSaveStatusActionable,
  resolveCreateSaveCaption,
  type CreateSaveStatus,
} from '../../lib/studio/createSave.ts'
import { hasCreateConversationProgress } from '../../lib/studio/createImMessages.ts'
import { isCreateExecuting } from '../../lib/studio/createPlan.ts'
import {
  useCreateFloors,
  useStudioSessionHost,
} from '../../lib/studio/createSurfaceBridge.tsx'
import { useStudioFootNodes } from '../../lib/studio/studioSlots.tsx'
import { useT } from '../../lib/i18n/react'
import type { PocketApp } from '../../types'
import type { CreateLookButtonState } from '../../lib/studio/createLook.ts'
import { setCreatePreviewPageOpen } from '../../lib/studio/previewFloat.ts'
import { CreateWorkStage } from './CreateSurfacePager'
import {
  coerceCreatePage,
  createProcessShowsOnStage,
  createStageShowsInvite,
  DEFAULT_CREATE_OCCUPANCY,
  type CreatePageId,
  type CreateStageOccupancy,
} from '../../lib/studio/createSurfaces.ts'
import {
  deriveMotion,
  type CreatePageMotion,
} from '../../lib/studio/createPageMotion.ts'
import {
  CreatePlanAutoMakeBanner,
  CreatePlanFootSlotContext,
} from './createPlanFootSlot.tsx'
import { PlanLiveBar } from './createPlan/PlanLiveBar.tsx'
import {
  PLAN_COMPOSER_SLOT_MIN_PX,
  PLAN_FOOT_ACTIONS_RESERVE_PX,
} from './createPlan/planComposerBand.ts'
type ComposerShared = Omit<
  StudioComposerProps,
  'variant' | 'showStop' | 'compact' | 'onClose' | 'closeLabel'
>

export function StudioCreateSheet({
  app,
  onRename: _onRename,
  onBack,
  saveStatus,
  savedAt,
  onSave,
  onCollapse,
  restoreNote,
  onDismissRestoreNote,
  lookButton: _lookButton,
  onLookPrimary: _onLookPrimary,
  emptyCreatePicker,
  askPanel,
  footAskPanel,
  autofixNote,
  onDismissAutofixNote,
  sessionUsageLine,
  continueBar,
  composerShared,
  createPointsGateNotice,
  composerVariant = 'full',
  actionBar,
  hideComposer = false,
  onRevealComposer,
  revealComposerLabel,
  composerPortalAppId,
  planFloor: _planFloor = false,
  createPage = 'process',
  occupancy = DEFAULT_CREATE_OCCUPANCY,
  hasPlan = false,
  chatBusy = false,
  autoMakeBanner = false,
  keepForegroundBanner = false,
  keepAliveActive = false,
  onEditAutoMakePref,
  onDismissAutoMakeBanner,
  onDismissKeepForegroundBanner,
  keepPlanFoot = false,
  chromeHidden = false,
  children,
}: {
  app: PocketApp
  onRename: () => void
  onBack: () => void
  saveStatus: CreateSaveStatus
  savedAt: number
  onSave: () => void
  /** Collapse the sheet to reveal the running app underneath. */
  onCollapse?: () => void
  restoreNote?: string
  onDismissRestoreNote?: () => void
  lookButton?: CreateLookButtonState
  onLookPrimary?: () => void
  emptyCreatePicker: ReactNode
  askPanel?: ReactNode
  footAskPanel?: ReactNode
  autofixNote?: string
  onDismissAutofixNote?: () => void
  sessionUsageLine?: string
  continueBar?: ReactNode
  composerShared: ComposerShared
  createPointsGateNotice?: ReactNode
  composerVariant?: StudioComposerProps['variant']
  actionBar?: ReactNode
  hideComposer?: boolean
  onRevealComposer?: () => void
  revealComposerLabel?: string
  composerPortalAppId?: string | null
  planFloor?: boolean
  createPage?: CreatePageId
  occupancy?: CreateStageOccupancy
  hasPlan?: boolean
  chatBusy?: boolean
  autoMakeBanner?: boolean
  keepForegroundBanner?: boolean
  keepAliveActive?: boolean
  onEditAutoMakePref?: () => void
  onDismissAutoMakeBanner?: () => void
  onDismissKeepForegroundBanner?: () => void
  keepPlanFoot?: boolean
  chromeHidden?: boolean
  /** Phone Run|Chat row under the head (chat mode). Fullscreen float stays outside. */
  children?: ReactNode
}) {
  const tr = useT()
  const sessionHost = useStudioSessionHost()
  const createFloors = useCreateFloors()
  // Face bodies are registered by the light-app plugin; re-render when they change.
  useSyncExternalStore(
    subscribeCompanionPageBodies,
    getCompanionPageBodiesRevision,
    getCompanionPageBodiesRevision,
  )
  const sheetRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLElement>(null)
  const tabStripRef = useRef<HTMLDivElement>(null)
  const footRef = useRef<HTMLDivElement>(null)
  const [planFootSlot, setPlanFootSlot] = useState<HTMLElement | null>(null)
  const actionsRef = useRef<HTMLDivElement>(null)
  const [actionsEmpty, setActionsEmpty] = useState(false)
  // The foot keys keep their screen position across faces: while the composer
  // is hidden (plan / preview), its last measured height stays reserved.
  const composerBoxRef = useRef<HTMLDivElement>(null)
  const [composerSlotHeight, setComposerSlotHeight] = useState(0)
  // Plan actions (confirm / stop) take part of that reserved band.
  const [planFootHeight, setPlanFootHeight] = useState(0)
  useLayoutEffect(() => {
    if (!planFootSlot) return
    const measure = () => {
      const h = Math.round(planFootSlot.getBoundingClientRect().height)
      setPlanFootHeight(h > 0 ? h + 8 : 0)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(planFootSlot)
    return () => ro.disconnect()
  }, [planFootSlot])
  useLayoutEffect(() => {
    const box = composerBoxRef.current
    if (!box) return
    const measure = () => {
      const next = Math.round(box.getBoundingClientRect().height)
      if (next > 0) setComposerSlotHeight(next)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(box)
    return () => ro.disconnect()
  })
  useLayoutEffect(() => {
    const root = actionsRef.current
    if (!root) return
    const occupiedSelector = [
      '.studio-create-im-actions',
      '.studio-create-plan-foot-actions:not([hidden]):not(:empty)',
      '.studio-create-composer-reveal',
      '.studio-message-actions',
      '.studio-create-foot-confirm',
    ].join(',')
    const sync = () => {
      const next = root.querySelector(occupiedSelector) == null
      setActionsEmpty((prev) => (prev === next ? prev : next))
    }
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['hidden', 'class'],
    })
    return () => observer.disconnect()
  }, [])
  const saveCaption = resolveCreateSaveCaption({
    status: saveStatus,
    savedAt,
    now: Date.now(),
    locale: getLocale() === 'en' ? 'en' : 'zh-CN',
  })
  const saveCaptionText =
    saveCaption.kind === 'savedAt'
      ? tr('studio.createIm.saveStatus.savedAt', { time: saveCaption.time })
      : tr(saveCaption.key)
  const saveActionable = isCreateSaveStatusActionable(saveStatus)
  const showSaveStatus = saveStatus === 'failed'
  const page = coerceCreatePage(createPage)
  const [motionTrack, setMotionTrack] = useState<{
    page: CreatePageId
    motion: CreatePageMotion
  }>(() => ({
    page,
    motion: 'none',
  }))
  if (motionTrack.page !== page) {
    setMotionTrack({
      page,
      motion: deriveMotion(motionTrack.page, page),
    })
  }
  const sheetMotion = motionTrack.motion
  const hasTranscript = hasCreateConversationProgress(app.messages ?? [])
  const catalogTail =
    !(app.messages?.length) && Boolean(app.conversation?.preview?.trim())
  const leftInvite = !createStageShowsInvite({
    occupancy,
    busy: chatBusy,
    hasPlan,
    hasTranscript,
  })
  const executing = isCreateExecuting(app.createPlan)
  const processOnStage = createProcessShowsOnStage({
    occupancy,
    making: executing,
  })
  useLayoutEffect(() => {
    const sheet = sheetRef.current
    const head = headRef.current
    const foot = footRef.current
    if (!sheet || !head || !foot) return
    const lane = foot.querySelector<HTMLElement>('.studio-create-foot-float')
    const apply = () => {
      // Keep the last plan item scrollable above temporary notices without
      // moving the live bar or adding the notices to the measured foot.
      const inset = lane?.offsetHeight
        ? Math.max(0, sheet.getBoundingClientRect().bottom - lane.getBoundingClientRect().top)
        : 0
      sheet.style.setProperty('--studio-plan-notice-inset', `${Math.ceil(inset)}px`)
      const root = sheet.closest('.studio')
      if (!(root instanceof HTMLElement)) return
      const page = sheet.closest('.base-chat-page')
      const footBox = foot.closest('.base-chat-page-foot')
      const measured = footBox instanceof HTMLElement ? footBox : foot
      const pageRect = (
        page instanceof HTMLElement ? page : sheet
      ).getBoundingClientRect()
      const footRect = measured.getBoundingClientRect()
      const footHeight = Math.max(
        measured.offsetHeight,
        Math.round(pageRect.bottom - footRect.top),
      )
      const headHeight = head.offsetHeight
      root.style.setProperty('--studio-create-head', `${headHeight}px`)
      root.style.setProperty('--studio-create-plan-bar', '0px')
      root.style.setProperty('--studio-create-foot', `${footHeight}px`)
      if (page instanceof HTMLElement) {
        page.style.setProperty('--studio-create-head', `${headHeight}px`)
        page.style.setProperty('--studio-create-foot', `${footHeight}px`)
      }
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(head)
    ro.observe(foot)
    if (lane) ro.observe(lane)
    const footBox = foot.closest('.base-chat-page-foot')
    if (footBox instanceof HTMLElement) ro.observe(footBox)
    const stopLayout = observeHostLayout(apply)
    return () => {
      stopLayout()
      ro.disconnect()
    }
  }, [page])

  useLayoutEffect(() => {
    const wrap = tabStripRef.current
    if (!wrap) return
    const list = wrap.querySelector('[data-testid="create-page-tabs"]')
    if (!(list instanceof HTMLElement)) return
    const indicator = wrap.querySelector('.studio-create-tab-indicator')
    if (!(indicator instanceof HTMLElement)) return
    const apply = () => {
      const selected = list.querySelector(
        '.sepzok-companion-key[aria-selected="true"]',
      )
      if (!(selected instanceof HTMLElement)) return
      const listRect = list.getBoundingClientRect()
      const selRect = selected.getBoundingClientRect()
      const x = selRect.left - listRect.left
      const w = selRect.width
      indicator.style.setProperty('--studio-create-tab-x', `${x}px`)
      indicator.style.setProperty('--studio-create-tab-w', `${w}px`)
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(list)
    const mo = new MutationObserver(apply)
    mo.observe(list, {
      attributes: true,
      subtree: true,
      attributeFilter: ['aria-selected'],
    })
    return () => {
      ro.disconnect()
      mo.disconnect()
    }
  }, [page])

  const processLog = (
    <div className="studio-create-process-scroll">
      {emptyCreatePicker}
      {children}
    </div>
  )
  const processHasBody = hasTranscript || chatBusy || leftInvite || catalogTail
  const showMakingStage = processOnStage && page === 'process'
  const planOrPreviewFace =
    page === 'plan' || page === 'preview'
  const planPickHint = page === 'plan' && hasPlan && hideComposer
  const pickHintBand = planPickHint
  const planFootReserve = planPickHint
    ? Math.max(planFootHeight, PLAN_FOOT_ACTIONS_RESERVE_PX)
    : planFootHeight
  const planComposerSlotHeight =
    planPickHint && composerSlotHeight > 0
      ? Math.max(
          composerSlotHeight - planFootReserve,
          PLAN_COMPOSER_SLOT_MIN_PX,
        )
      : composerSlotHeight - planFootHeight > 0
        ? composerSlotHeight - planFootHeight
        : planPickHint
          ? PLAN_COMPOSER_SLOT_MIN_PX
          : 0
  const bandComposerSlotHeight = planPickHint ? planComposerSlotHeight : 0
  useLayoutEffect(() => {
    setCreatePreviewPageOpen(page === 'preview')
    return () => setCreatePreviewPageOpen(false)
  }, [page])

  return (
    <CreatePlanFootSlotContext.Provider value={planFootSlot}>
      <BaseChatPage
        testId="create-work-sheet"
        className="studio-create-sheet is-plan-floor base-chat-create"
        dataAppId={app.id}
        dataCreatePage={page}
        dataCreateExecuting={executing ? '1' : '0'}
        aria-label={tr('studio.aria.editApp')}
        aria-hidden={chromeHidden || undefined}
        companion={
          <AgentCompanionChrome commandPlacement="none" showCommands={false} />
        }
        head={
          <header ref={headRef} className="studio-create-sheet-head">
            {/*
              The grabber is the collapse handle: one tap folds the sheet to
              reveal the running app. The head row stays free for the places
              and the run action.
            */}
            {onCollapse ? (
              <button
                type="button"
                className="studio-create-sheet-grabber is-handle"
                data-testid="create-sheet-collapse"
                aria-label={tr('studio.create.collapse')}
                title={tr('studio.create.collapse')}
                onClick={onCollapse}
              >
                <span
                  className="studio-create-sheet-grabber-bar glass-grab"
                  data-testid="create-sheet-grabber"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <span
                className="studio-create-sheet-grabber"
                aria-hidden="true"
              >
                <span
                  className="studio-create-sheet-grabber-bar glass-grab"
                  data-testid="create-sheet-grabber"
                />
              </span>
            )}
            <div className="studio-create-sheet-head-stack">
              {/*
                One row: back, the two places (chat / make), run. The app
                name is not repeated here; the scene under the sheet shows it.
              */}
              <div className="studio-create-sheet-head-row">
                <PageBackButton
                  onClick={onBack}
                  label={
                    isHomeApp(app)
                      ? tr('studio.nav.home')
                      : tr('studio.nav.back')
                  }
                />
                {/* Chat is the base; make holds idea / plan / preview. */}
                <div ref={tabStripRef} className="studio-create-tab-strip">
                  <AgentCompanionCommandStrip placement="tabs" />
                  <span
                    className="studio-create-tab-indicator"
                    aria-hidden="true"
                  />
                </div>
                <div className="studio-create-sheet-head-actions">
                  <AgentCompanionCommandStrip placement="head" />
                </div>
              </div>
              {showSaveStatus ? (
                saveActionable ? (
                  <button
                    type="button"
                    className="studio-create-sheet-save-status"
                    aria-live="polite"
                    data-status={saveStatus}
                    onClick={onSave}
                  >
                    {saveCaptionText}
                  </button>
                ) : (
                  <span
                    className="studio-create-sheet-save-status"
                    aria-live="polite"
                    data-status={saveStatus}
                  >
                    {saveCaptionText}
                  </span>
                )
              ) : null}
            </div>
          </header>
        }
        toolbar={<AgentCompanionCommandStrip placement="steps" />}
        foot={
          <div ref={footRef} className="studio-create-sheet-foot">
            {/*
              Transient blocks (notes, usage, continue bar, auto-make banner,
              stop) float above the foot. They are out of flow, so showing or
              hiding them never changes the face height or the foot height.
            */}
            <div
              className="studio-create-foot-float"
              data-testid="create-foot-float"
            >
              {autofixNote ? (
                <Notice
                  tone="warn"
                  compact
                  onDismiss={onDismissAutofixNote}
                >
                  {autofixNote}
                </Notice>
              ) : null}
              {restoreNote ? (
                <Notice compact onDismiss={onDismissRestoreNote}>
                  {restoreNote}
                </Notice>
              ) : null}
              {sessionUsageLine ? (
                <div className="studio-session-usage" aria-live="polite">
                  {sessionUsageLine}
                </div>
              ) : null}
              {continueBar}
              {autoMakeBanner && onEditAutoMakePref && onDismissAutoMakeBanner ? (
                <CreatePlanAutoMakeBanner
                  mode="auto"
                  keepAliveActive={keepAliveActive}
                  onEditPref={onEditAutoMakePref}
                  onDismiss={onDismissAutoMakeBanner}
                />
              ) : keepForegroundBanner && onDismissKeepForegroundBanner ? (
                <CreatePlanAutoMakeBanner
                  mode="manual"
                  keepAliveActive={keepAliveActive}
                  onDismiss={onDismissKeepForegroundBanner}
                />
              ) : null}
              {hideComposer && chatBusy && !pickHintBand ? (
                <div className="studio-create-foot-stop">
                  <Button
                    variant="danger"
                    size="sm"
                    data-testid="create-foot-stop"
                    onClick={composerShared.onStop}
                  >
                    {tr('studio.menu.stop')}
                  </Button>
                </div>
              ) : null}
            </div>
            <div
              ref={actionsRef}
              className={
                actionsEmpty
                  ? 'studio-create-sheet-actions is-empty'
                  : 'studio-create-sheet-actions'
              }
            >
              {footAskPanel}
              {hideComposer &&
              onRevealComposer &&
              revealComposerLabel &&
              !planOrPreviewFace ? (
                <div className="studio-create-composer-reveal">
                  <Button
                    size="sm"
                    variant="ghost"
                    data-testid="create-composer-reveal"
                    onClick={onRevealComposer}
                  >
                    {revealComposerLabel}
                  </Button>
                </div>
              ) : null}
              {actionBar}
              {useStudioFootNodes(sessionHost)}
              <div
                ref={setPlanFootSlot}
                className="studio-create-plan-foot-actions"
                data-testid="create-plan-foot-actions"
                hidden={page !== 'plan' && !keepPlanFoot}
              />
            </div>
            {hideComposer ? (
              bandComposerSlotHeight > 0 || pickHintBand ? (
                <div
                  className={
                    planPickHint
                      ? 'studio-create-composer-slot is-plan-band'
                      : 'studio-create-composer-slot'
                  }
                  style={
                    bandComposerSlotHeight > 0
                      ? { height: bandComposerSlotHeight }
                      : undefined
                  }
                  aria-hidden={pickHintBand ? undefined : true}
                >
                  {pickHintBand && chatBusy ? (
                    <PlanLiveBar
                      onStop={composerShared.onStop}
                      onOpenChat={() => createFloors.onRequestPage('process')}
                    />
                  ) : null}
                  {planPickHint ? (
                    <p
                      className="studio-create-plan-pick-hint"
                      data-testid="create-plan-pick-hint"
                    >
                      {tr('studio.createPlan.pickToEdit')}
                    </p>
                  ) : null}
                </div>
              ) : null
            ) : (
              <div ref={composerBoxRef} className="studio-create-composer-box">
                {createPointsGateNotice}
                {composerPortalAppId ? (
              <ParkedComposerPortal appId={composerPortalAppId} active>
                <StudioComposer
                  key="studio-composer"
                  {...composerShared}
                  showStop
                  variant={composerVariant}
                />
              </ParkedComposerPortal>
            ) : (
              <StudioComposer
                key="studio-composer"
                {...composerShared}
                showStop
                variant={composerVariant}
              />
            )}
              </div>
            )}
            {/* Implicit-label notice pinned to the foot: outside the scrolling transcript. */}
            <div className="studio-aigc-footer" data-testid="aigc-footer">
              {tr('studio.aigc.footer')}
            </div>
          </div>
        }
      >
        <div
          ref={sheetRef}
          className="studio-create-sheet-body"
          data-motion={sheetMotion}
        >
          <div
            className="studio-create-peer-page is-idea-page"
            data-testid="create-idea-page"
            role="region"
            aria-label={tr('studio.createIm.ideaPage')}
            hidden={page !== 'idea'}
          >
            {getCompanionPageBody(LIGHT_APP_PAGE.idea)}
          </div>
          <div
            className="studio-create-peer-page is-process-page"
            data-testid="create-process-page"
            role="region"
            aria-label={tr('studio.createIm.chatPage')}
            hidden={page !== 'process'}
          >
            {showMakingStage ? (
              <CreateWorkStage
                occupancy={occupancy}
                making={leftInvite}
                ask={askPanel}
                process={leftInvite ? processLog : null}
              />
            ) : (
              <div className="studio-create-process-floor">
                {/*
                  Blank create has no transcript yet (processHasBody false),
                  but still needs the「找灵感」empty lead from emptyCreatePicker.
                */}
                {processHasBody ? processLog : emptyCreatePicker}
              </div>
            )}
            <div
              className="studio-create-desk-stage"
              data-testid="create-desk-stage"
              aria-hidden="true"
            />
          </div>
          <div
            className="studio-create-peer-page is-plan-page"
            data-testid="create-plan-page"
            role="region"
            aria-label={tr('studio.createIm.plan')}
            data-showcase-anchor="plan"
            data-showcase-tier="panel"
            hidden={page !== 'plan'}
          >
            {getCompanionPageBody(LIGHT_APP_PAGE.plan)}
          </div>
          <div
            className="studio-create-peer-page is-preview-page"
            data-testid="create-preview-page"
            role="region"
            aria-label={tr('studio.createPlan.openPreview')}
            data-showcase-anchor="preview"
            data-showcase-tier="panel"
            hidden={page !== 'preview'}
          >
            {getCompanionPageBody(LIGHT_APP_PAGE.preview)}
          </div>
          <div
            className="studio-create-peer-page is-history-page"
            data-testid="create-history-page"
            role="region"
            aria-label={tr('studio.createIm.historyPage')}
            hidden={page !== 'history'}
          >
            {getCompanionPageBody(LIGHT_APP_PAGE.history)}
          </div>
        </div>
      </BaseChatPage>
    </CreatePlanFootSlotContext.Provider>
  )
}
