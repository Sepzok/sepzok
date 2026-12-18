import { effectiveAiTransport } from './preferOfficialCloud.ts'
import {
  readPointsGate,
  type PointsGateSnapshot,
} from './pointsGate.ts'
import { loadSettings } from '../settings.ts'

export class PointsUnavailableError extends Error {
  readonly snapshot: PointsGateSnapshot

  constructor(snapshot: PointsGateSnapshot) {
    super('PointsUnavailableError')
    this.name = 'PointsUnavailableError'
    this.snapshot = snapshot
  }
}

export function isPointsUnavailableError(err: unknown): err is PointsUnavailableError {
  return err instanceof PointsUnavailableError
}

function resolveOfficialSpend(opts: { official?: boolean }): boolean {
  if (opts.official === false) return false
  if (opts.official === true) return true
  return effectiveAiTransport(loadSettings()) === 'pocket_proxy'
}

/** Pure gate decision from a snapshot (official path only). */
export function shouldBlockOfficialSpend(snapshot: PointsGateSnapshot): boolean {
  return snapshot.state === 'exhausted' || snapshot.state === 'loggedOut'
}

/**
 * Block official AI / cloud speech spend before any network request when the
 * account is logged out (official-only) or points are exhausted.
 */
export function assertPointsAvailable(opts: {
  surface?: 'create' | 'chat'
  official?: boolean
} = {}): void {
  if (!resolveOfficialSpend(opts)) return

  const surface = opts.surface ?? 'chat'
  const snapshot = readPointsGate(surface)
  if (shouldBlockOfficialSpend(snapshot)) {
    throw new PointsUnavailableError(snapshot)
  }
}