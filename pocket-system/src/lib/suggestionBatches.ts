/**
 * Pure state machine for multi-batch suggestion chips (Home & Studio).
 * Keeps every refreshed batch in order so the user can step back to
 * earlier batches and forward again without losing history.
 */

export type SuggestionBatchState = {
  /** Ordered batches: index 0 is the initial reply batch, 1..N are refreshed batches. */
  batches: string[][]
  /** Currently viewed batch index (0-based). */
  index: number
}

function cleanBatch(steps: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of steps) {
    const s = raw.trim()
    if (!s) continue
    const key = s.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
  }
  return out
}

export function initSuggestionBatches(
  initial: readonly string[],
): SuggestionBatchState {
  const first = cleanBatch(initial)
  return {
    batches: first.length ? [first] : [],
    index: 0,
  }
}

export function appendSuggestionBatch(
  state: SuggestionBatchState,
  next: readonly string[],
): SuggestionBatchState {
  const cleaned = cleanBatch(next)
  if (!cleaned.length) return state
  const batches = [...state.batches, cleaned]
  return {
    batches,
    index: batches.length - 1,
  }
}

export function stepSuggestionBatch(
  state: SuggestionBatchState,
  delta: -1 | 1,
): SuggestionBatchState {
  if (state.batches.length <= 1) return state
  const nextIndex = Math.max(
    0,
    Math.min(state.batches.length - 1, state.index + delta),
  )
  if (nextIndex === state.index) return state
  return {
    ...state,
    index: nextIndex,
  }
}

export function currentSuggestionBatch(state: SuggestionBatchState): string[] {
  return state.batches[state.index] ?? []
}

export function canStepPrevBatch(state: SuggestionBatchState): boolean {
  return state.index > 0
}

export function canStepNextBatch(state: SuggestionBatchState): boolean {
  return state.index < state.batches.length - 1
}

export function allSeenSuggestions(state: SuggestionBatchState): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const batch of state.batches) {
    for (const item of batch) {
      const s = item.trim()
      if (!s) continue
      const key = s.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push(s)
    }
  }
  return out
}
