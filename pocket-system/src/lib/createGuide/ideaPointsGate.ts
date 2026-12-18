import {
  readPointsGate,
  refreshPointsGate,
  type PointsGateSnapshot,
} from '../cloud/pointsGate.ts'
import {
  isUserQuotaSoftMessage,
  softErrorMessage,
} from '../diagnostics/userFacingError.ts'
import { isOfficialCreateQuota } from '../studio/createQuotaRisk.ts'
import { isReplayExemptFromCreateQuota } from '../studio/planCreateSendGate.ts'
import { isCreateReplayBoundTo } from '../studio/replayChatRegistry.ts'
import { loadSettings } from '../settings.ts'

export function planIdeaRequest(input: {
  official: boolean
  snapshot: PointsGateSnapshot
}): 'go' | 'blocked' {
  if (!input.official) return 'go'
  if (input.snapshot.state === 'exhausted') return 'blocked'
  if (input.snapshot.state === 'loggedOut') return 'blocked'
  return 'go'
}

export function ideaFailureKind(errOrMessage: unknown): 'quota' | 'other' {
  const message =
    typeof errOrMessage === 'string'
      ? errOrMessage
      : softErrorMessage(errOrMessage)
  return isUserQuotaSoftMessage(message) ? 'quota' : 'other'
}

export function officialCreateIdeaTransport(app?: {
  id: string
  productRemixReplayId?: string
} | null): boolean {
  if (app ? isReplayExemptFromCreateQuota(app) : isCreateReplayBoundTo(null)) return false
  return isOfficialCreateQuota(loadSettings())
}

/** When official transport is blocked by points gate, returns the snapshot to show. */
export function blockedIdeaPointsSnapshot(
  surface: 'create' | 'chat' = 'create',
  app?: { id: string; productRemixReplayId?: string } | null,
): PointsGateSnapshot | null {
  const snapshot = readPointsGate(surface)
  const official = officialCreateIdeaTransport(app)
  return planIdeaRequest({ official, snapshot }) === 'blocked' ? snapshot : null
}

export async function ideaQuotaPointsSnapshot(
  err: unknown,
  surface: 'create' | 'chat' = 'create',
): Promise<PointsGateSnapshot | null> {
  if (ideaFailureKind(err) !== 'quota') return null
  await refreshPointsGate()
  return readPointsGate(surface)
}