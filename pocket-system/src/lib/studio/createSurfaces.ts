export type CreatePageId = 'idea' | 'process' | 'plan' | 'preview' | 'history'

/** @deprecated Use CreatePageId — drawer ids mapped onto pages. */
export type CreateDrawerId = CreatePageId | 'none'

export type CreateStageOccupancy = 'process' | 'preview'

export const DEFAULT_CREATE_OCCUPANCY: CreateStageOccupancy = 'process'

export const DEFAULT_CREATE_PAGE: CreatePageId = 'process'

/** @deprecated Use DEFAULT_CREATE_PAGE. */
export const DEFAULT_CREATE_DRAWER: CreateDrawerId = 'none'

/**
 * Blank create and home handoff land on the conversation page. A transcript or
 * preview stays on process. A new app that auto-submits its request (e.g. 做同款)
 * already has the requirement — it goes straight to the making process.
 */
export function createPageForOpen(
  app: {
    messages?: readonly { content?: string }[]
    conversation?: { preview?: string } | null
  },
  opts?: { autoSubmit?: boolean },
): CreatePageId {
  if (app.messages?.some((row) => row.content?.trim())) return 'process'
  if (app.conversation?.preview?.trim()) return 'process'
  // autoSubmit is only ever set together with a non-empty seed (see openStudio),
  // and the seed is not in the draft yet on first render, so do not read the draft.
  if (opts?.autoSubmit) return 'process'
  return 'process'
}

/** Known page ids pass through. Unknown ids stay on the process page. */
export function coerceCreatePage(id: string): CreatePageId {
  if (
    id === 'plan' ||
    id === 'process' ||
    id === 'idea' ||
    id === 'preview' ||
    id === 'history'
  ) {
    return id
  }
  return 'process'
}

/** @deprecated Use coerceCreatePage. */
export function coerceCreateDrawer(id: string): CreateDrawerId {
  if (id === 'none') return 'none'
  if (id === 'plan' || id === 'process' || id === 'idea') return id
  return 'none'
}

export function defaultCreatePage(
  occupancy: CreateStageOccupancy,
): CreatePageId {
  return occupancy === 'preview' ? 'preview' : 'process'
}

/**
 * First version is usable only after the making turn ends with a real layout.
 * A latched usable version stays on the stage while the next turn runs.
 */
export function isCreatePreviewUsable(input: {
  previewReady: boolean
  holdCreateCover: boolean
  busy: boolean
  latchedUsable: boolean
}): boolean {
  if (input.latchedUsable) return true
  if (!input.previewReady) return false
  if (input.holdCreateCover || input.busy) return false
  return true
}

/** Making process, then the product. Plan is a page — never occupancy. */
export function resolveCreateStageOccupancy(input: {
  previewUsable: boolean
  hasPlan?: boolean
}): CreateStageOccupancy {
  void input.hasPlan
  return input.previewUsable ? 'preview' : 'process'
}

/**
 * Empty invite only before any making, checklist, or user-originated transcript.
 * Assistant capability hints (speech login / mic) alone must not hide the invite —
 * otherwise BYOK / offline create never shows「写出要做的事」.
 */
export function createStageShowsInvite(input: {
  occupancy: CreateStageOccupancy
  busy: boolean
  hasPlan?: boolean
  /** Prefer hasCreateConversationProgress — not raw messages.length. */
  hasTranscript?: boolean
}): boolean {
  if (input.occupancy !== 'process') return false
  if (input.busy || input.hasPlan || input.hasTranscript) return false
  return true
}

/** Preview occupies the main stage only when the first version is usable. */
export function createStageShowsWork(
  occupancy: CreateStageOccupancy,
): boolean {
  return occupancy === 'preview'
}

export function createPageShowsComposer(input: {
  page: CreatePageId
  opened: boolean
}): boolean {
  // Process and idea are where the request is typed: the input stays a real
  // input there. Plan, preview and history stay closed until opened.
  if (input.page === 'process' || input.page === 'idea') return true
  return input.opened
}

/** @deprecated Use createPageShowsComposer. */
export function createDrawerShowsComposer(id: CreateDrawerId): boolean {
  if (id === 'none') return false
  return createPageShowsComposer({ page: coerceCreatePage(id), opened: true })
}

/** Iterate chips stay on the send bar once making has a checklist or files. */
export function createStageShowsIterateScope(input: {
  hasPlan: boolean
  making: boolean
}): boolean {
  return input.hasPlan || input.making
}

/**
 * Idea step tab: hide when making has started and the idea page would be blank.
 * Draft still shows inspire. Later: also show when there are creative directions
 * to display or append — until then, an empty idea face stays off the step row.
 */
export function shouldShowCreateIdeaStep(input: {
  iterateScope: boolean
  ideaSurfaceActive: boolean
}): boolean {
  if (!input.iterateScope) return true
  return input.ideaSurfaceActive
}

/**
 * First version must not navigate. Occupancy is already derived.
 */
export function shouldRevealCreatePreviewSurface(_input?: {
  wasPreviewAvailable: boolean | null
  previewAvailable: boolean
  surface?: string
}): boolean {
  return false
}

/**
 * Only auto-open the preview page when the first usable version lands after
 * making ran in this Studio session. Opening an existing app (either with
 * full files on mount or after deferred list-snapshot hydration) must stay on
 * the conversation page.
 */
export function shouldAutoOpenCreatePreviewOnOccupancyChange(input: {
  prevOccupancy: CreateStageOccupancy
  occupancy: CreateStageOccupancy
  sawBusyInSession: boolean
}): boolean {
  if (!input.sawBusyInSession) return false
  return input.prevOccupancy !== 'preview' && input.occupancy === 'preview'
}

/** Making occupancy is the process page. Preview keeps process as a peer page.
 * `making` must be real execute (isCreateExecuting), not merely left-invite. */
export function createProcessShowsOnStage(input: {
  occupancy: CreateStageOccupancy
  making: boolean
}): boolean {
  return input.occupancy === 'process' && input.making
}

/**
 * When preview occupies the stage, process is a full peer page (not a half sheet).
 * When process occupies the stage, the making view already is the process page.
 */
export function createProcessPageEnabled(
  occupancy: CreateStageOccupancy,
): boolean {
  return occupancy === 'preview'
}

/** @deprecated Use createProcessPageEnabled. */
export function createProcessDrawerEnabled(
  occupancy: CreateStageOccupancy,
): boolean {
  return createProcessPageEnabled(occupancy)
}

/**
 * Idea start must not pop a covering sheet. The making stage is the process page.
 */
export function shouldOpenCreateProcessOnIdea(input: {
  ideaBusy: boolean
  wasIdeaBusy: boolean
  hasCompletedIdea: boolean
}): boolean {
  void input
  return false
}

/**
 * Closing the empty idea dialog must not block the plan or preview dialog.
 * Auto-start and the first preview live on those dialogs.
 */
export function shouldBounceDismissedIdeaPage(input: {
  page: CreatePageId
  ideaDismissed: boolean
  companionOpen: boolean
}): boolean {
  return (
    input.page === 'idea' && input.ideaDismissed && !input.companionOpen
  )
}

export type CreatePlanWorkStatus = 'making' | 'done'

/**
 * What the plan page tells the reader about the work behind it. A plan the user
 * opened by hand stays on screen while the app is made, so it must say whether
 * making is still going or already finished — otherwise it looks stuck.
 * `executing` is the sticky start stamp; the agent run and the stage occupancy
 * say whether the work is still running or has produced a usable app.
 * Anything else (not started, stopped without a usable app) shows nothing.
 */
export function planWorkStatus(input: {
  executing: boolean
  agentBusy: boolean
  occupancy: CreateStageOccupancy
}): CreatePlanWorkStatus | null {
  if (!input.executing) return null
  if (input.agentBusy) return 'making'
  return input.occupancy === 'preview' ? 'done' : null
}

/**
 * System-opened plan stays in the companion sheet through making until preview
 * is ready (showcase hands off plan → preview). Manual opens never auto-close.
 */
export function shouldLeavePlanPage(_input: {
  page: CreatePageId
  autoOpened: boolean
  executing: boolean
}): boolean {
  return false
}
