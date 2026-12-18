import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  EST_TURNS_BASELINE,
  PHASE_PROGRESS_ANCHORS,
  PHASE_REMAINING_MINUTES_BY_EFFORT,
  computeEta,
  computeSoftProgress,
  estimatePhaseRemainingMs,
  estTurnsEtaScale,
  formatElapsedClock,
  minuteBandFromMs,
  nextPhaseProgressAnchor,
  phaseProgressAnchor,
  readRunDurationEwma,
  softProgressPercent,
  writeRunDurationEwma,
} from './studioWaitProgress.ts'

describe('studioWaitProgress', () => {
  it('phase anchors are monotonic and below 1', () => {
    const phases = [
      'thinking',
      'looking',
      'editing',
      'card',
      'checking',
      'almostDone',
    ] as const
    let prev = 0
    for (const phase of phases) {
      const a = phaseProgressAnchor(phase)
      assert.ok(a > prev, phase)
      assert.ok(a < 1, phase)
      assert.equal(a, PHASE_PROGRESS_ANCHORS[phase])
      prev = a
    }
    assert.equal(nextPhaseProgressAnchor('almostDone'), 1)
  })

  it('soft progress starts at phase anchor and never drops', () => {
    const a = computeSoftProgress({
      phase: 'editing',
      phaseElapsedMs: 0,
      previousProgress: 0,
    })
    assert.equal(a, PHASE_PROGRESS_ANCHORS.editing)

    const crept = computeSoftProgress({
      phase: 'editing',
      phaseElapsedMs: 60_000,
      previousProgress: a,
    })
    assert.ok(crept > a)
    assert.ok(crept < nextPhaseProgressAnchor('editing'))

    const held = computeSoftProgress({
      phase: 'looking',
      phaseElapsedMs: 0,
      previousProgress: 0.5,
    })
    assert.equal(held, 0.5)
  })

  it('creep stays below next phase anchor', () => {
    const next = nextPhaseProgressAnchor('thinking')
    const long = computeSoftProgress({
      phase: 'thinking',
      phaseElapsedMs: 10 * 60_000,
      previousProgress: 0,
    })
    assert.ok(long < next)
    assert.ok(long <= next - 0.03 + 1e-9)
  })

  it('done is 100% and idle is 0', () => {
    assert.equal(
      computeSoftProgress({
        phase: 'done',
        phaseElapsedMs: 0,
        previousProgress: 0.2,
      }),
      1,
    )
    assert.equal(
      computeSoftProgress({
        phase: 'idle',
        phaseElapsedMs: 999,
        previousProgress: 0.5,
      }),
      0,
    )
    assert.equal(softProgressPercent(1), 100)
  })

  it('effort phase tables are monotonic within each tier', () => {
    const phases = [
      'thinking',
      'looking',
      'editing',
      'card',
      'checking',
      'almostDone',
    ] as const
    for (const effort of ['turbo', 'standard', 'siege', 'uncapped'] as const) {
      let prevMid = Infinity
      for (const phase of phases) {
        const [lo, hi] = PHASE_REMAINING_MINUTES_BY_EFFORT[effort][phase]
        assert.ok(lo > 0 && hi > lo, `${effort}/${phase}`)
        const mid = (lo + hi) / 2
        assert.ok(mid < prevMid, `${effort}/${phase} mid should drop`)
        prevMid = mid
      }
    }
  })

  it('eta remaining grows with effort tier at same phase', () => {
    const softProgress = 0.45
    const turbo = estimatePhaseRemainingMs('editing', softProgress, 'turbo')
    const standard = estimatePhaseRemainingMs('editing', softProgress, 'standard')
    const siege = estimatePhaseRemainingMs('editing', softProgress, 'siege')
    const uncapped = estimatePhaseRemainingMs('editing', softProgress, 'uncapped')
    assert.ok(turbo < standard, 'turbo < standard')
    assert.ok(standard < siege, 'standard < siege')
    assert.ok(siege < uncapped, 'siege < uncapped')

    const etaTurbo = computeEta({
      phase: 'editing',
      softProgress,
      elapsedMs: 10_000,
      effort: 'turbo',
    })
    const etaUncapped = computeEta({
      phase: 'editing',
      softProgress,
      elapsedMs: 10_000,
      effort: 'uncapped',
    })
    assert.ok(etaTurbo.remainingMs < etaUncapped.remainingMs)
  })

  it('estTurns scales phase ETA and clamps', () => {
    assert.equal(estTurnsEtaScale('standard', null), 1)
    assert.equal(estTurnsEtaScale('standard', 0), 1)
    assert.equal(
      estTurnsEtaScale('standard', EST_TURNS_BASELINE.standard),
      1,
    )
    assert.equal(estTurnsEtaScale('turbo', 1), 0.65)
    assert.equal(estTurnsEtaScale('siege', 200), 1.85)

    const base = estimatePhaseRemainingMs('thinking', 0.08, 'standard', null)
    const high = estimatePhaseRemainingMs('thinking', 0.08, 'standard', 28)
    const low = estimatePhaseRemainingMs('thinking', 0.08, 'standard', 4)
    assert.ok(high > base)
    assert.ok(low < base)
    assert.ok(high / base <= 1.85 + 1e-9)
    assert.ok(low / base >= 0.65 - 1e-9)
  })

  it('eta remaining is never negative; overtime after long runs', () => {
    const ok = computeEta({
      phase: 'editing',
      softProgress: 0.5,
      elapsedMs: 30_000,
    })
    assert.equal(ok.kind, 'estimate')
    assert.ok(ok.remainingMs >= 0)
    assert.ok(ok.minuteBand)

    const overtime = computeEta({
      phase: 'almostDone',
      softProgress: 0.95,
      elapsedMs: 20 * 60_000,
      ewmaMs: 90_000,
    })
    assert.equal(overtime.kind, 'overtime')
    assert.equal(overtime.remainingMs, 0)

    const withEwma = computeEta({
      phase: 'editing',
      softProgress: 0.45,
      elapsedMs: 20_000,
      ewmaMs: 120_000,
    })
    assert.equal(withEwma.kind, 'estimate')
    assert.ok(withEwma.remainingMs >= 0)
  })

  it('formats elapsed clock and minute bands', () => {
    assert.equal(formatElapsedClock(0), '00:00')
    assert.equal(formatElapsedClock(65_000), '01:05')
    assert.deepEqual(minuteBandFromMs(90_000), [1, 2])
    assert.deepEqual(minuteBandFromMs(3.2 * 60_000), [3, 4])
    assert.deepEqual(minuteBandFromMs(4.5 * 60_000), [4, 6])
  })

  it('ewma read/write rounds through storage', () => {
    const mem = new Map<string, string>()
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v)
      },
    }
    const first = writeRunDurationEwma('standard', 100_000, storage)
    assert.equal(first, 100_000)
    const second = writeRunDurationEwma('standard', 200_000, storage)
    assert.ok(second > 100_000 && second < 200_000)
    assert.equal(readRunDurationEwma(storage).standard, second)
    writeRunDurationEwma('siege', 300_000, storage)
    assert.ok(readRunDurationEwma(storage).siege)
    assert.notEqual(
      readRunDurationEwma(storage).standard,
      readRunDurationEwma(storage).siege,
    )
  })
})
