/**
 * One region-availability state for every online login entry.
 *
 * First paint reads the persisted last resolved result. Entry and user-facing
 * refreshes clear the public-config memo so a changed IP is re-evaluated
 * instead of reading a stale cache. A failed check is its own `error` state;
 * only a resolved response can become unavailable.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { accountLoginFormFromConfig, type AccountLoginForm } from '../settings/accountPageView.ts'
import { cloudGetPublicAuthConfig } from './index.ts'

export type AccountCloudAvailabilityStatus =
  | 'unknown'
  | 'available'
  | 'unavailable'
  | 'error'

export type AccountCloudAvailabilityState = {
  status: AccountCloudAvailabilityStatus
  message: string | null
  checkedAt: number | null
  refreshing: boolean
  /** In memory only. A retry must reveal the form from the same successful check. */
  loginForm?: AccountLoginForm | null
}

export type AccountCloudConfigProbe = Partial<Awaited<ReturnType<typeof cloudGetPublicAuthConfig>>>

export type AccountCloudProbe = (options?: {
  fresh?: boolean
}) => Promise<AccountCloudConfigProbe>

export type AccountCloudAvailability = AccountCloudAvailabilityState & {
  refresh: (force?: boolean) => Promise<AccountCloudAvailabilityState>
}

const CACHE_KEY = 'sepzok.cloud.accountCloudAvailability.v1'

const UNKNOWN_STATE: AccountCloudAvailabilityState = {
  status: 'unknown',
  message: null,
  checkedAt: null,
  refreshing: false,
}

let state: AccountCloudAvailabilityState | null = null
let inflight: Promise<AccountCloudAvailabilityState> | null = null
let inflightForce = false
let generation = 0
const listeners = new Set<() => void>()

function emptyState(): AccountCloudAvailabilityState {
  return UNKNOWN_STATE
}

function readCached(): AccountCloudAvailabilityState {
  try {
    const raw = hostStorageGet(CACHE_KEY)
    if (!raw) return emptyState()
    const parsed = JSON.parse(raw) as {
      status?: unknown
      message?: unknown
      checkedAt?: unknown
    }
    if (parsed.status !== 'available' && parsed.status !== 'unavailable') {
      return emptyState()
    }
    return {
      status: parsed.status,
      message: typeof parsed.message === 'string' ? parsed.message : null,
      checkedAt:
        typeof parsed.checkedAt === 'number' &&
        Number.isFinite(parsed.checkedAt)
          ? parsed.checkedAt
          : null,
      refreshing: false,
    }
  } catch {
    return emptyState()
  }
}

function ensureState(): AccountCloudAvailabilityState {
  if (!state) state = readCached()
  return state
}

function publish(next: AccountCloudAvailabilityState): void {
  state = next
  for (const listener of listeners) listener()
}

function writeCache(next: AccountCloudAvailabilityState): void {
  if (next.status !== 'available' && next.status !== 'unavailable') return
  try {
    hostStorageSet(
      CACHE_KEY,
      JSON.stringify({
        status: next.status,
        message: next.message,
        checkedAt: next.checkedAt,
      }),
    )
  } catch {
    // The resolved state still works in memory when storage is unavailable.
  }
}

export function getAccountCloudAvailability(): AccountCloudAvailabilityState {
  return ensureState()
}

export function subscribeAccountCloudAvailability(
  listener: () => void,
): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function noopSubscribe(): () => void {
  return () => {}
}

function getUnknownAccountCloudAvailability(): AccountCloudAvailabilityState {
  return UNKNOWN_STATE
}

export async function refreshAccountCloudAvailability(
  options: { force?: boolean; load?: AccountCloudProbe } = {},
): Promise<AccountCloudAvailabilityState> {
  const force = options.force === true
  if (inflight && (!force || inflightForce)) return inflight
  const load = options.load ?? cloudGetPublicAuthConfig
  const startedAt = generation + 1
  generation = startedAt
  publish({ ...ensureState(), refreshing: true })
  let loadPromise: Promise<AccountCloudConfigProbe>
  try {
    loadPromise = Promise.resolve(load(force ? { fresh: true } : undefined))
  } catch (error) {
    loadPromise = Promise.reject(error)
  }
  let request: Promise<AccountCloudAvailabilityState>
  request = loadPromise
    .then((cfg) => {
      if (startedAt !== generation) return ensureState()
      const next: AccountCloudAvailabilityState = {
        status:
          cfg.accountCloudAvailable === false ? 'unavailable' : 'available',
        message:
          typeof cfg.accountCloudMessage === 'string'
            ? cfg.accountCloudMessage
            : null,
        checkedAt: Date.now(),
        refreshing: false,
        loginForm: accountLoginFormFromConfig(cfg),
      }
      writeCache(next)
      publish(next)
      return next
    })
    .catch(() => {
      if (startedAt !== generation) return ensureState()
      const next: AccountCloudAvailabilityState = {
        ...ensureState(),
        status: 'error',
        loginForm: null,
        message: null,
        refreshing: false,
      }
      publish(next)
      return next
    })
    .finally(() => {
      if (inflight === request) {
        inflight = null
        inflightForce = false
      }
    })
  inflight = request
  inflightForce = force
  return request
}

export function useAccountCloudAvailability(
  enabled: boolean,
): AccountCloudAvailability {
  const snapshot = useSyncExternalStore(
    enabled ? subscribeAccountCloudAvailability : noopSubscribe,
    enabled ? getAccountCloudAvailability : getUnknownAccountCloudAvailability,
    enabled ? getAccountCloudAvailability : getUnknownAccountCloudAvailability,
  )
  const refresh = useCallback(
    (force = false) => refreshAccountCloudAvailability({ force }),
    [],
  )
  useEffect(() => {
    if (enabled) void refreshAccountCloudAvailability({ force: true })
  }, [enabled])
  return { ...snapshot, refresh }
}

export function __resetAccountCloudAvailabilityForTests(): void {
  generation += 1
  state = null
  inflight = null
  inflightForce = false
}
