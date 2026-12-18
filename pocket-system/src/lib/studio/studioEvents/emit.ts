import type { AppIcon, PreferredOrientation } from '../../../types.ts'
import {
  confirmCreatePlanOnApp,
  seedOrRefreshUnconfirmedPlanFromIdea,
  type CreatePlan,
} from '../createPlan.ts'
import {
  parseCreatePlanQuotePayload,
  toggleCreatePlanQuote,
  type CreatePlanQuote,
  type CreatePlanQuotePayload,
} from '../createPlanQuote.ts'
import {
  isHostEmittableAction,
  studioActionCanEmit,
  studioActionDef,
  studioPlanGateAction,
  type StudioEventSource,
} from './catalog.ts'

export type StudioEvent = {
  action: string
  from: StudioEventSource
  text?: string
  payload?: CreatePlanQuotePayload & { source?: string }
  optionActions?: string[]
}

export type StudioEventState = {
  nameIsAutomatic?: boolean
  createPlan?: CreatePlan | null
  pendingAsk?: { question: string; options?: string[]; optionActions?: string[] } | null
  quote?: CreatePlanQuote | null
  name?: string
  description?: string
  icon?: AppIcon | null
  preferredOrientation?: PreferredOrientation
}

export type StudioEventResult = {
  createPlan?: CreatePlan | null
  pendingAsk?: StudioEventState['pendingAsk']
  quote?: CreatePlanQuote | null
  name?: string
  description?: string
  icon?: AppIcon | null
  preferredOrientation?: PreferredOrientation
  loop?: 'pause' | 'resume' | 'finish' | 'continue'
  hint?: 'make' | 'modify'
}

export class StudioEventError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StudioEventError'
  }
}

export function applyHostMakeOnApp<
  T extends {
    createPlan?: CreatePlan | null
    name: string
    description?: string
    icon?: AppIcon | null
    preferredOrientation?: PreferredOrientation
  },
>(app: T, at = Date.now()): T {
  const got = emitStudioEvent(
    { action: 'studio.app.make', from: 'host' },
    app,
    at,
  )
  return {
    ...app,
    createPlan: got.createPlan,
    name: got.name ?? app.name,
    description: got.description,
    icon: got.icon,
    preferredOrientation: got.preferredOrientation,
  }
}

export function applyHostModifyOnApp<
  T extends { createPlan?: CreatePlan | null },
>(app: T, at = Date.now()): T {
  const got = emitStudioEvent(
    { action: 'studio.app.modify', from: 'host' },
    app,
    at,
  )
  return { ...app, createPlan: got.createPlan }
}

export function applyHostDismissOnApp<
  T extends { pendingAsk?: StudioEventState['pendingAsk'] },
>(app: T, at = Date.now()): T {
  const got = emitStudioEvent(
    { action: 'studio.ask.dismiss', from: 'host' },
    app,
    at,
  )
  return { ...app, pendingAsk: got.pendingAsk ?? null }
}

export function applyHostAdoptOnApp<
  T extends { createPlan?: CreatePlan | null; messages?: unknown },
>(app: T, ideaContent: string, at = Date.now()): T {
  const got = emitStudioEvent(
    { action: 'studio.idea.adopt', from: 'host', text: ideaContent },
    app,
    at,
  )
  return { ...app, createPlan: got.createPlan }
}

export function emitHostContinue(
  state: StudioEventState = {},
  at = Date.now(),
): StudioEventResult {
  return emitStudioEvent(
    { action: 'studio.run.continue', from: 'host' },
    state,
    at,
  )
}

export function emitModelAsk(
  state: StudioEventState,
  optionActions?: string[],
  at = Date.now(),
): StudioEventResult {
  return emitStudioEvent(
    {
      action: 'studio.ask',
      from: 'model',
      ...(optionActions?.length ? { optionActions } : {}),
    },
    state,
    at,
  )
}

export function emitModelPlanGate(
  hadUsablePlan: boolean,
  state: StudioEventState,
  at = Date.now(),
): StudioEventResult {
  return emitStudioEvent(
    { action: studioPlanGateAction(hadUsablePlan), from: 'model' },
    state,
    at,
  )
}

export function emitStudioEvent(
  event: StudioEvent,
  state: StudioEventState,
  at = Date.now(),
): StudioEventResult {
  const def = studioActionDef(event.action)
  if (!def) {
    throw new StudioEventError(`Unknown studio action: ${event.action}`)
  }
  if (!studioActionCanEmit(event.action, event.from)) {
    throw new StudioEventError(
      `Action ${event.action} cannot be emitted by ${event.from}`,
    )
  }
  return reduceStudioEvent(event, state, at)
}

/**
 * Chip tap (`chipId: resume`) or typed text that exactly equals an option
 * label. No fuzzy / intent match — free prose stays a normal resume.
 */
export function hostActionForAskChip(input: {
  chipId?: string
  answer: string
  options?: string[]
  optionActions?: string[]
}): string | null {
  if (input.chipId != null && input.chipId !== 'resume') return null
  const options = input.options
  const actions = input.optionActions
  if (!options?.length || !actions?.length) return null
  const idx = options.findIndex((row) => row === input.answer)
  if (idx < 0) return null
  const next = actions[idx]
  if (!next || !isHostEmittableAction(next)) return null
  return next
}

export function reduceStudioEvent(
  event: StudioEvent,
  state: StudioEventState,
  at = Date.now(),
): StudioEventResult {
  const next: StudioEventResult = {
    createPlan: state.createPlan,
    pendingAsk: state.pendingAsk,
    quote: state.quote,
    name: state.name,
    description: state.description,
    icon: state.icon,
    preferredOrientation: state.preferredOrientation,
  }
  switch (event.action) {
    case 'studio.ask':
      next.loop = 'pause'
      return next
    case 'studio.ask.dismiss':
      next.pendingAsk = null
      next.loop = 'resume'
      return next
    case 'studio.app.make': {
      const app = confirmCreatePlanOnApp(
        {
          createPlan: state.createPlan ?? undefined,
          name: state.name || '',
          nameIsAutomatic: state.nameIsAutomatic,
          description: state.description,
          icon: state.icon,
          preferredOrientation: state.preferredOrientation,
        },
        at,
      )
      next.createPlan = app.createPlan
      next.name = app.name
      next.description = app.description
      next.icon = app.icon
      next.preferredOrientation = app.preferredOrientation
      next.pendingAsk = null
      next.loop = 'continue'
      next.hint = 'make'
      return next
    }
    case 'studio.app.modify': {
      const plan = state.createPlan
      if (plan && !plan.executeRequestedAt && !plan.confirmedAt) {
        next.createPlan = { ...plan, executeRequestedAt: at }
      }
      next.pendingAsk = null
      next.loop = 'continue'
      next.hint = 'modify'
      return next
    }
    case 'studio.plan.quote':
    case 'studio.spec.quote': {
      const source = event.action === 'studio.spec.quote' ? 'spec' : 'plan'
      const nextQuote = parseCreatePlanQuotePayload(source, event.payload)
      if (!nextQuote) return next
      next.quote = toggleCreatePlanQuote(state.quote, nextQuote)
      return next
    }
    case 'studio.turn.finish':
      next.pendingAsk = null
      next.loop = 'finish'
      return next
    case 'studio.plan.write':
    case 'studio.plan.revise':
      return next
    case 'studio.idea.adopt': {
      const text = String(event.text || '').trim()
      if (text) {
        const seeded = seedOrRefreshUnconfirmedPlanFromIdea(
          { createPlan: state.createPlan ?? undefined },
          text,
        )
        next.createPlan = seeded.createPlan
      }
      return next
    }
    case 'studio.run.continue':
      next.loop = 'continue'
      return next
    default:
      return next
  }
}
