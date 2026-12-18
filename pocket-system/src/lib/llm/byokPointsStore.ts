/**
 * Local Shanghai-month BYOK points. Never sent to official consumeQuota.
 */

import {
  hostStorageGet,
  hostStorageSet,
} from '../hostStorage.ts'
import { pointsForModelUsage, pointsLaneFromTransport } from './points.ts'

const STORAGE_KEY = 'sepzok.byok.monthPoints'
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000

const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

export function subscribeByokMonthPoints(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Start of the Asia/Shanghai calendar month containing `now`. */
export function shanghaiMonthStartMs(now = Date.now()): number {
  const shifted = new Date(Number(now) + SHANGHAI_OFFSET_MS)
  const y = shifted.getUTCFullYear()
  const m = shifted.getUTCMonth()
  return Date.UTC(y, m, 1) - SHANGHAI_OFFSET_MS
}

type Stored = { periodStart: number; points: number }

function readRaw(): Stored | null {
  const raw = hostStorageGet(STORAGE_KEY)
  if (!raw) return null
  try {
    const o = JSON.parse(raw) as Partial<Stored>
    const periodStart = Number(o.periodStart)
    const points = Number(o.points)
    if (!Number.isFinite(periodStart) || periodStart <= 0) return null
    if (!Number.isFinite(points) || points < 0) return null
    return { periodStart, points: Math.floor(points) }
  } catch {
    return null
  }
}

function writeRaw(row: Stored): void {
  hostStorageSet(STORAGE_KEY, JSON.stringify(row))
  notify()
}

export function readByokMonthPoints(now = Date.now()): number {
  const periodStart = shanghaiMonthStartMs(now)
  const row = readRaw()
  if (!row || row.periodStart !== periodStart) return 0
  return row.points
}

export function addByokMonthPoints(delta: number, now = Date.now()): number {
  const add = Math.floor(Number(delta) || 0)
  if (add <= 0) return readByokMonthPoints(now)
  const periodStart = shanghaiMonthStartMs(now)
  const row = readRaw()
  const prev = row && row.periodStart === periodStart ? row.points : 0
  const next = prev + add
  writeRaw({ periodStart, points: next })
  return next
}

/** Successful BYOK hop only. Official remaining stays on /v1/me. */
export function recordByokHopIfNeeded(
  transport: string | undefined,
  tokens: number,
  modelId: string,
  now = Date.now(),
): number {
  if (pointsLaneFromTransport(transport) !== 'byok') {
    return readByokMonthPoints(now)
  }
  return addByokMonthPoints(pointsForModelUsage(tokens, modelId), now)
}
