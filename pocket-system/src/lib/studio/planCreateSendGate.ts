import type { PointsGateSnapshot } from '../cloud/pointsGate.ts'
import { isCreateReplayBoundTo } from './replayChatRegistry.ts'

export type CreateSendGatePlan = {
  blocked: boolean
  showNotice: boolean
}

export function isReplayExemptFromCreateQuota(app?: {
  id: string
  productRemixReplayId?: string
} | null): boolean {
  if (!app) return false
  return Boolean(app.productRemixReplayId?.trim()) || isCreateReplayBoundTo(app.id)
}

function loggedOutBlocksSend(snapshot: PointsGateSnapshot): boolean {
  return snapshot.state === 'loggedOut' && snapshot.action !== 'none'
}

export function planCreateSendGate(input: {
  official: boolean
  snapshot: PointsGateSnapshot
  /** First blank create send (empty transcript); iterate rounds only block when exhausted. */
  emptyFirstCreate?: boolean
}): CreateSendGatePlan {
  if (!input.official) {
    return { blocked: false, showNotice: false }
  }

  const { snapshot } = input
  const emptyFirst = input.emptyFirstCreate !== false

  if (snapshot.state === 'exhausted') {
    return { blocked: true, showNotice: true }
  }

  if (loggedOutBlocksSend(snapshot)) {
    return { blocked: true, showNotice: true }
  }

  if (!emptyFirst) {
    return { blocked: false, showNotice: false }
  }

  if (snapshot.state === 'low') {
    return { blocked: false, showNotice: true }
  }

  return { blocked: false, showNotice: false }
}