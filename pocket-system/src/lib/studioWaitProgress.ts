/**
 * Soft wait progress + honest ETA for Studio compact panel.
 * Not a real completion % — phase milestones with slow creep only.
 */

import type { HudPlainPhase } from './studioHudPlain.ts'
import type { AgentEffortTier } from './agent/effortTier.ts'

export const RUN_DURATION_EWMA_KEY = 'sepzok.studio.runDurationEwma'

/** Soft progress anchors (0–1) per HUD phase. */
export const PHASE_PROGRESS_ANCHORS: Record<HudPlainPhase, number> = {
  thinking: 0.08,
  looking: 0.22,
  editing: 0.45,
  card: 0.55,
  checking: 0.78,
  almostDone: 0.92,
}

const PHASE_ORDER: HudPlainPhase[] = [
  'thinking',
  'looking',
  'editing',
  'card',
  'checking',
  'almostDone',
]

type PhaseMinuteBand = readonly [number, number]

/** Nominal remaining minutes [low, high] at phase start, per effort tier. */
export const PHASE_REMAINING_MINUTES_BY_EFFORT: Record<
  AgentEffortTier,
  Record<HudPlainPhase, PhaseMinuteBand>
> = {
  turbo: {
    thinking: [1, 2.5],
    looking: [0.8, 2],
    editing: [0.5, 1.5],
    card: [0.4, 1.2],
    checking: [0.3, 0.9],
    almostDone: [0.1, 0.5],
  },
  standard: {
    thinking: [2, 4],
    looking: [1.5, 3.5],
    editing: [1, 3],
    card: [0.8, 2],
    checking: [0.5, 1.5],
    almostDone: [0.2, 0.8],
  },
  siege: {
    thinking: [4, 10],
    looking: [3, 8],
    editing: [2.5, 7],
    card: [2, 5],
    checking: [1, 3],
    almostDone: [0.5, 2],
  },
  uncapped: {
    thinking: [5, 15],
    looking: [4, 12],
    editing: [3, 10],
    card: [2.5, 8],
    checking: [1.5, 5],
    almostDone: [0.5, 3],
  },
}

/** @deprecated Prefer PHASE_REMAINING_MINUTES_BY_EFFORT; alias of standard. */
export const PHASE_REMAINING_MINUTES =
  PHASE_REMAINING_MINUTES_BY_EFFORT.standard

/** Typical estTurns baseline used to scale phase ETA when a turn estimate is supplied. */
export const EST_TURNS_BASELINE: Record<AgentEffortTier, number> = {
  turbo: 6,
  standard: 14,
  siege: 28,
  uncapped: 28,
}

const EST_TURNS_SCALE_MIN = 0.65
const EST_TURNS_SCALE_MAX = 1.85

const CREEP_BUFFER = 0.03
/** Reach ~80% of the gap to next-anchor−buffer after this many ms in-phase. */
const CREEP_HALF_LIFE_MS = 45_000
const TURN_WEIGHT = 0.04
const EWMA_ALPHA = 0.3

export function phaseProgressAnchor(phase: HudPlainPhase): number {
  return PHASE_PROGRESS_ANCHORS[phase]
}

export function nextPhaseProgressAnchor(phase: HudPlainPhase): number {
  const idx = PHASE_ORDER.indexOf(phase)
  if (idx < 0 || idx >= PHASE_ORDER.length - 1) return 1
  return PHASE_PROGRESS_ANCHORS[PHASE_ORDER[idx + 1]!]
}

/**
 * Soft progress in [0, 1]. Monotonic vs previousProgress; creep stays below next anchor.
 * Optional agentTurn / maxTurns add a weak nudge only.
 */
export function computeSoftProgress(input: {
  phase: HudPlainPhase | 'idle' | 'done'
  phaseElapsedMs: number
  previousProgress: number
  agentTurn?: number
  maxTurns?: number | null
}): number {
  const { phase, phaseElapsedMs, previousProgress } = input
  if (phase === 'idle') return 0
  if (phase === 'done') return 1

  const anchor = phaseProgressAnchor(phase)
  const next = nextPhaseProgressAnchor(phase)
  const creepCap = Math.max(anchor, next - CREEP_BUFFER)
  const t = Math.max(0, phaseElapsedMs)
  const creepFrac = 1 - Math.exp(-t / CREEP_HALF_LIFE_MS)
  let progress = anchor + (creepCap - anchor) * creepFrac

  const maxTurns = input.maxTurns
  const turn = input.agentTurn
  if (
    typeof maxTurns === 'number' &&
    maxTurns > 0 &&
    typeof turn === 'number' &&
    turn > 0
  ) {
    const turnFrac = Math.min(1, turn / maxTurns)
    progress = Math.min(creepCap, progress + turnFrac * TURN_WEIGHT * (creepCap - anchor))
  }

  progress = Math.min(creepCap, Math.max(anchor, progress))
  return Math.max(previousProgress, progress)
}

export function formatElapsedClock(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000))
  const mm = Math.floor(totalSec / 60)
  const ss = totalSec % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

export type EtaKind = 'estimate' | 'overtime'

export interface EtaResult {
  kind: EtaKind
  /** Blended remaining ms; 0 when overtime. Never negative. */
  remainingMs: number
  /** Inclusive minute band for copy, e.g. [1, 2]. */
  minuteBand: readonly [number, number] | null
}

function resolveEffort(effort?: AgentEffortTier | null): AgentEffortTier {
  return effort ?? 'standard'
}

/** Clamp estTurns / baseline into [0.65, 1.85]; missing → 1. */
export function estTurnsEtaScale(
  effort?: AgentEffortTier | null,
  estTurns?: number | null,
): number {
  if (typeof estTurns !== 'number' || !Number.isFinite(estTurns) || estTurns <= 0) {
    return 1
  }
  const baseline = EST_TURNS_BASELINE[resolveEffort(effort)]
  const raw = estTurns / baseline
  return Math.min(EST_TURNS_SCALE_MAX, Math.max(EST_TURNS_SCALE_MIN, raw))
}

export function phaseRemainingMinutesForEffort(
  phase: HudPlainPhase,
  effort?: AgentEffortTier | null,
): PhaseMinuteBand {
  return PHASE_REMAINING_MINUTES_BY_EFFORT[resolveEffort(effort)][phase]
}

/** Phase-table remaining ms scaled by (1 − softProgress), effort table, and estTurns. */
export function estimatePhaseRemainingMs(
  phase: HudPlainPhase,
  softProgress: number,
  effort?: AgentEffortTier | null,
  estTurns?: number | null,
): number {
  const [lo, hi] = phaseRemainingMinutesForEffort(phase, effort)
  const midMin = ((lo + hi) / 2) * estTurnsEtaScale(effort, estTurns)
  const remainFrac = Math.max(0, 1 - Math.min(1, softProgress))
  return midMin * 60_000 * remainFrac
}

export function minuteBandFromMs(ms: number): readonly [number, number] {
  const minutes = Math.max(0, ms / 60_000)
  if (minutes <= 0.75) return [0, 1]
  if (minutes <= 1.5) return [1, 2]
  if (minutes <= 2.5) return [2, 3]
  if (minutes <= 3.5) return [3, 4]
  if (minutes <= 5) return [4, 6]
  const lo = Math.max(1, Math.floor(minutes))
  return [lo, lo + 2]
}

export type EwmaBucket = Record<string, number>

export function readRunDurationEwma(
  storage: Pick<Storage, 'getItem'> = localStorage,
): EwmaBucket {
  try {
    const raw = storage.getItem(RUN_DURATION_EWMA_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    const out: EwmaBucket = {}
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

export function writeRunDurationEwma(
  effortKey: string,
  durationMs: number,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): number {
  if (!(durationMs > 0) || !effortKey) return 0
  const bucket = readRunDurationEwma(storage)
  const prev = bucket[effortKey]
  const next =
    typeof prev === 'number' && prev > 0
      ? EWMA_ALPHA * durationMs + (1 - EWMA_ALPHA) * prev
      : durationMs
  bucket[effortKey] = next
  try {
    storage.setItem(RUN_DURATION_EWMA_KEY, JSON.stringify(bucket))
  } catch {
    /* ignore quota */
  }
  return next
}

/**
 * Blend phase-table ETA with EWMA history. Overtime when elapsed exceeds estimate.
 * Remaining never goes negative.
 */
export function computeEta(input: {
  phase: HudPlainPhase | 'idle' | 'done'
  softProgress: number
  elapsedMs: number
  effort?: AgentEffortTier | null
  estTurns?: number | null
  ewmaMs?: number | null
}): EtaResult {
  const { phase, softProgress, elapsedMs, effort, estTurns, ewmaMs } = input
  if (phase === 'idle' || phase === 'done') {
    return { kind: 'estimate', remainingMs: 0, minuteBand: null }
  }

  const phaseRemain = estimatePhaseRemainingMs(
    phase,
    softProgress,
    effort,
    estTurns,
  )
  let blended = phaseRemain
  if (typeof ewmaMs === 'number' && ewmaMs > 0) {
    const ewmaRemain = Math.max(0, ewmaMs - elapsedMs)
    blended = phaseRemain * 0.55 + ewmaRemain * 0.45
  }

  const remainingMs = Math.max(0, blended)
  const thinkingBand = phaseRemainingMinutesForEffort('thinking', effort)
  const refTotal =
    typeof ewmaMs === 'number' && ewmaMs > 0
      ? ewmaMs
      : ((thinkingBand[0] + thinkingBand[1]) / 2) *
        60_000 *
        estTurnsEtaScale(effort, estTurns)

  // Past the reference total with little remaining → honest “taking longer” copy.
  if (elapsedMs > refTotal && remainingMs < 15_000) {
    return { kind: 'overtime', remainingMs: 0, minuteBand: null }
  }

  return {
    kind: 'estimate',
    remainingMs,
    minuteBand: minuteBandFromMs(remainingMs),
  }
}

/** Percent 0–100 for aria-valuenow (rounded, capped). */
export function softProgressPercent(softProgress: number): number {
  return Math.round(Math.min(100, Math.max(0, softProgress * 100)))
}
