import type { CreatePlanFootChrome } from './createPlanAutoMake.ts'
import {
  placeNarrowMenu,
  type MenuBox,
  type MenuRect,
  type MenuViewport,
} from '../placeNarrowMenu.ts'

/** Foot confirm floating panel surface. */
export type CreateFootConfirmKind = 'llm-ask' | 'plan-actions' | 'none'

export type CreateFootConfirmActionId =
  | 'auto_make_accept'
  | 'auto_make_decline'
  | 'auto_make_wait'
  | 'auto_make_wait_cancel'
  | 'auto_make_wait_hold'
  | 'plan_start'
  | 'open_input'
  | 'cancel_input'
  | 'idea_scope'
  | 'extra_notes'

export type CreateFootConfirmSurface =
  | { kind: 'llm-ask' }
  | { kind: 'plan-actions'; actions: CreateFootConfirmActionId[] }
  | { kind: 'none' }

const ITERATE_IDS = new Set<CreateFootConfirmActionId>([
  'open_input',
  'cancel_input',
  'idea_scope',
])

/**
 * One opener for create-sheet pending choices.
 * LLM ask wins; plan/iterate actions share a second surface after ask clears.
 */
export function resolveCreateFootConfirmSurface(input: {
  /** True when create sheet would have shown the ask HUD (body or foot). */
  hasSheetAsk: boolean
  footChrome: CreatePlanFootChrome
  /** Command ids from `iterate_foot` only (empty otherwise). */
  iterateActionIds: readonly string[]
  /**
   * Fold plan/preview composer-reveal「输入要求」into the panel when a plan
   * chrome action is already present. Lone reveal stays a separate button.
   */
  foldExtraNotes: boolean
}): CreateFootConfirmSurface {
  if (input.hasSheetAsk) return { kind: 'llm-ask' }

  const actions: CreateFootConfirmActionId[] = []
  if (input.footChrome === 'ask') {
    actions.push('auto_make_decline', 'auto_make_accept')
  } else if (input.footChrome === 'manual') {
    actions.push('plan_start')
  } else if (input.footChrome === 'wait') {
    actions.push(
      'auto_make_wait',
      'auto_make_wait_hold',
      'auto_make_wait_cancel',
    )
  }

  for (const raw of input.iterateActionIds) {
    const id = raw.trim() as CreateFootConfirmActionId
    if (ITERATE_IDS.has(id) && !actions.includes(id)) {
      actions.push(id)
    }
  }

  if (
    input.foldExtraNotes &&
    (input.footChrome === 'ask' || input.footChrome === 'manual') &&
    !actions.includes('open_input') &&
    !actions.includes('extra_notes')
  ) {
    actions.push('extra_notes')
  }

  if (actions.length === 0) return { kind: 'none' }
  return { kind: 'plan-actions', actions }
}

export function createFootConfirmShowsOpener(
  surface: CreateFootConfirmSurface,
): boolean {
  return surface.kind !== 'none'
}

/** 「开始做」 stays in the action row after the confirm panel is dismissed. */
export function createFootConfirmPinnedStart(
  surface: CreateFootConfirmSurface,
): boolean {
  return (
    surface.kind === 'plan-actions' && surface.actions.includes('plan_start')
  )
}

/** Countdown primary on the action row while auto mode waits to start. */
export function createFootConfirmPinnedAutoStartWait(
  surface: CreateFootConfirmSurface,
): boolean {
  return (
    surface.kind === 'plan-actions' &&
    surface.actions.includes('auto_make_wait')
  )
}

/**
 * Closing the auto-make ask (X, Escape, outside) declines to manual so
 * 「开始做」 remains in the action row. Other closes only hide the panel.
 */
export function dismissCreateFootConfirm(input: {
  surface: CreateFootConfirmSurface
}): 'declined-to-manual' | 'closed' {
  if (
    input.surface.kind === 'plan-actions' &&
    input.surface.actions.includes('auto_make_accept')
  ) {
    return 'declined-to-manual'
  }
  return 'closed'
}

/** Iterate foot commands are carried by the confirm panel, not the action bar. */
export function createFootConfirmSuppressesIterateCommands(
  surface: CreateFootConfirmSurface,
  iterateFootSurface: boolean,
): boolean {
  if (!iterateFootSurface) return false
  return surface.kind === 'llm-ask' || surface.kind === 'plan-actions'
}

/**
 * Stable identity for an active AI ask so CreateFootConfirm auto-opens once
 * when a new ask arrives, without re-opening after the user closes it.
 */
export function createFootConfirmAskKey(
  surface: CreateFootConfirmSurface,
  hudAsk?: {
    question?: string
    purpose?: string
    options?: readonly string[]
  } | null,
): string | null {
  if (surface.kind !== 'llm-ask') return null
  const question = hudAsk?.question?.trim()
  if (!question) return null
  const purpose = hudAsk?.purpose ?? ''
  const options = hudAsk?.options?.join('\0') ?? ''
  return `${purpose}\0${question}\0${options}`
}

/**
 * Place the foot confirm panel above the trigger and horizontally centered
 * over the foot bar (or trigger fallback), clamped to the viewport.
 */
export function placeCreateFootConfirmPanel(input: {
  trigger: MenuRect
  anchor?: MenuRect | null
  panel: MenuBox
  viewport: MenuViewport
  gap?: number
  padding?: number
}): { top: number; left: number } {
  const padding = input.padding ?? 8
  const pos = placeNarrowMenu({
    trigger: input.trigger,
    panel: input.panel,
    viewport: input.viewport,
    gap: input.gap ?? 8,
    padding,
    prefer: 'above',
  })
  const anchor = input.anchor ?? input.trigger
  const anchorCenter =
    (anchor.left + anchor.right) / 2 - input.viewport.left
  const centeredLeft = Math.round(anchorCenter - input.panel.width / 2)
  const minLeft = padding
  const maxLeft = Math.max(
    minLeft,
    input.viewport.width - input.panel.width - padding,
  )
  const left = Math.min(Math.max(centeredLeft, minLeft), maxLeft)
  return { top: pos.top, left }
}
