/**
 * Create foot-command surfaces. Orthogonal to execute stickiness
 * (`isCreateExecuting`) and to CreatePageId navigation — do not add a fourth
 * user-visible “mode” enum here.
 */
import type { CreatePageId } from './createSurfaces.ts'
import type {
  CreateImBarAction,
  CreateImBarKind,
  CreateImControlKind,
} from './createImIntent.ts'

/** Which foot-command set the create chrome should show. */
export type CreateImCommandSurface =
  | 'brief'
  | 'supplement'
  | 'inspire'
  | 'idea_card'
  | 'iterate_foot'
  | 'iterate_panel'
  | 'choice'

export type CreateImCommandFacts = {
  page: CreatePageId
  inspireOpen: boolean
  supplementOpen: boolean
  iterateScope: boolean
  barKind: CreateImBarKind
  hasNotes: boolean
  hasSparkParts: boolean
  hasSelectedMix: boolean
  hasIdeaCard: boolean
  /** Inspire board has any cards (lucky or batch) — drives「再想一个」label. */
  hasInspireBoard?: boolean
  /** Inspire board has an explicit selection (inspirePick). */
  hasInspirePreview: boolean
  selectedIdeaReady: boolean
  /** Iterate foot: composer already open on plan/preview. */
  createComposerOpen: boolean
  iterateComposerVisible: boolean
  /** Disabled-state inputs (optional for visibility-only callers). */
  luckyCanFire?: boolean
  sparkBusy?: boolean
  createImWorking?: boolean
  iterateSteerReady?: boolean
  keepCount?: number
}

export type CreateImCommandLabels = {
  startMaking: string
  pushIdeas: string
  pushIdeasAgain: string
  lucky: string
  luckyAgain: string
  discard: string
  keep: string
  execute: string
  kit: string
  keepList: string
  closeInspire: string
  useIdea: string
  forkIdea: string
  scopeTabs: string
  extraNotes: string
  cancelInput: string
  iterateConfirm: string
  iterateScope: string
}

function footKind(id: string): CreateImControlKind {
  // One filled action per foot row. Reroll and fork sit beside it as quiet buttons.
  // Choice-bar lucky stays filled through createImControlKind, not this dock.
  if (
    id === 'start_create' ||
    id === 'keep_idea' ||
    id === 'use_idea' ||
    id === 'iterate_confirm' ||
    id === 'close_inspire'
  ) {
    return 'command'
  }
  return 'form'
}

function cmd(id: string, label: string): CreateImBarAction {
  return { id, label, kind: footKind(id) }
}

/**
 * Iterate chrome wins over quiet brief when a plan already exists.
 * Idea page only uses brief/supplement/inspire when not iterating.
 */
export function resolveCreateImCommandSurface(
  facts: CreateImCommandFacts,
): CreateImCommandSurface {
  if (facts.iterateScope) {
    if (facts.inspireOpen || facts.supplementOpen) return 'iterate_panel'
    return 'iterate_foot'
  }
  if (facts.page === 'idea') {
    if (facts.supplementOpen) return 'supplement'
    if (facts.inspireOpen) return 'inspire'
    return 'brief'
  }
  if (facts.barKind === 'idea') return 'idea_card'
  return 'choice'
}

export function resolveCreateImFootCommands(
  facts: CreateImCommandFacts,
  labels: CreateImCommandLabels,
): CreateImBarAction[] {
  const surface = resolveCreateImCommandSurface(facts)
  switch (surface) {
    case 'brief':
    case 'supplement':
      return briefCommands(facts, labels)
    case 'inspire':
      return inspireCommands(facts, labels)
    case 'idea_card':
      return [
        // Same confirm-to-make CTA as inspire / quiet brief.
        cmd('use_idea', labels.startMaking),
        cmd('fork_idea', labels.forkIdea),
        cmd('lucky', labels.luckyAgain),
      ]
    case 'iterate_panel':
      return [
        cmd('extra_notes', labels.extraNotes),
        cmd('iterate_confirm', labels.iterateConfirm),
      ]
    case 'iterate_foot':
      return iterateFootCommands(facts, labels)
    case 'choice':
      return []
  }
}

function briefCommands(
  facts: CreateImCommandFacts,
  labels: CreateImCommandLabels,
): CreateImBarAction[] {
  // Quiet page:「开始制作」only after an idea is back in the transcript.
  // Do not enable from unsent notes, scope chips, or leftover spark picks.
  if (facts.hasIdeaCard) {
    return [cmd('use_idea', labels.startMaking)]
  }
  return []
}

function inspireCommands(
  _facts: CreateImCommandFacts,
  _labels: CreateImCommandLabels,
): CreateImBarAction[] {
  return []
}

function iterateFootCommands(
  _facts: CreateImCommandFacts,
  _labels: CreateImCommandLabels,
): CreateImBarAction[] {
  return []
}

/** Whether a foot command should be clickable. */
export function isCreateImCommandEnabled(
  actionId: string,
  facts: CreateImCommandFacts,
): boolean {
  const id = actionId.trim()
  const working = Boolean(facts.createImWorking)
  const sparkBusy = Boolean(facts.sparkBusy)
  if (id === 'lucky') {
    if (working) return false
    if (facts.page === 'idea') return !sparkBusy
    if (facts.inspireOpen) {
      if (facts.hasInspireBoard || facts.hasIdeaCard) return true
      return facts.luckyCanFire !== false
    }
    return true
  }
  if (id === 'keep_idea') {
    return Boolean(facts.hasInspirePreview) && !working && !sparkBusy
  }
  if (id === 'open_kit' || id === 'open_keeps' || id === 'reshuffle_cloud') {
    return !working
  }
  if (id === 'start_create') {
    // Legacy id: only when a session idea is ready to confirm (same gate as use_idea).
    return Boolean(facts.hasIdeaCard) && !working
  }
  if (id === 'push_ideas') {
    return !sparkBusy && !working
  }
  if (id === 'iterate_confirm') {
    return facts.iterateSteerReady === true && !working
  }
  if (id === 'use_idea' || id === 'fork_idea') {
    if (facts.page === 'idea') {
      // Inspire board uses the floating preview; quiet brief uses the transcript card.
      if (facts.inspireOpen) {
        return Boolean(facts.hasInspirePreview) && !working
      }
      return Boolean(facts.hasIdeaCard) && !working
    }
    return !working
  }
  return !working
}

/**
 * Typed / legacy `start_making` confirms an existing plan only when one is usable.
 * Otherwise the caller must route to the same path as `start_create`.
 */
export function shouldConfirmPlanOnStartMaking(hasUsablePlan: boolean): boolean {
  return hasUsablePlan
}

/** Surfaces whose foot list is followed by (or mixed with) scope choice chips. */
export function createImSurfaceShowsScopeChips(
  surface: CreateImCommandSurface,
): boolean {
  return surface === 'supplement' || surface === 'iterate_panel'
}
