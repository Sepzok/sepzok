import type { PendingAsk } from '../agent/askResume.ts'
import {
  shouldOfferContinueBar,
  type PendingContinue,
} from '../agent/continueResume.ts'
import type { AppFileMap } from '../../types.ts'
import { type HostAskTr } from './createLayout.ts'
import {
  waitingForCreatePlanConfirm,
  type CreatePlan,
} from './createPlan.ts'

export { hasPreviewableCreateLayout } from './createLayout.ts'

export type ProgressGateAsk = PendingAsk

export type StudioProgressGate =
  | { kind: 'ask'; ask: ProgressGateAsk; source: 'pending' }
  | { kind: 'continue'; pending: PendingContinue }
  | { kind: 'none' }

export function shouldShowProgressGateAsk(
  gate: StudioProgressGate,
  _busy?: boolean,
  opts?: { hudAskVisible?: boolean },
): boolean {
  void gate
  void opts
  return false
}

/** Ask the dock / send path can still answer after the bubble was dismissed. */
export function resolveAnswerableAsk(
  app: {
    pendingAsk?: ProgressGateAsk | null
    createLayoutOpen?: boolean
    name?: string
    files?: AppFileMap | null
  },
  _tr: HostAskTr,
): ProgressGateAsk | null {
  if (app.pendingAsk?.question?.trim()) return app.pendingAsk
  return null
}

/**
 * Host-owned blocked-progress state. Independent of awaitingUser / overlay.
 */
export function resolveStudioProgressGate(
  app: {
    pendingAsk?: ProgressGateAsk | null
    createLayoutOpen?: boolean
    pendingContinue?: PendingContinue | null
    name?: string
    files?: AppFileMap | null
    createPlan?: CreatePlan | null
  },
  tr: HostAskTr,
): StudioProgressGate {
  const ask = resolveAnswerableAsk(app, tr)
  if (ask) {
    return {
      kind: 'ask',
      ask,
      source: 'pending',
    }
  }
  if (
    app.pendingContinue &&
    shouldOfferContinueBar(app.pendingContinue.reason) &&
    !waitingForCreatePlanConfirm(app.files, app.createPlan)
  ) {
    return { kind: 'continue', pending: app.pendingContinue }
  }
  return { kind: 'none' }
}
