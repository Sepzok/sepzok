/**
 * Pure statistics for startup timing samples (milliseconds).
 * Statistics plus the pure budget evaluator (evaluateBudget). The numeric
 * budget itself lives in scripts/startup-budget.json.
 */

function assertSamples(numbers) {
  if (!Array.isArray(numbers) || numbers.length === 0) {
    throw new Error('startup-budget: samples must be a non-empty array')
  }
  for (const n of numbers) {
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      throw new Error(`startup-budget: non-finite sample ${String(n)}`)
    }
  }
}

/** @param {number[]} numbers */
export function median(numbers) {
  assertSamples(numbers)
  const sorted = [...numbers].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]
  return (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Nearest-rank percentile. p is in [0, 100].
 * rank = ceil(p / 100 * n), clamped to [1, n]; returns sorted[rank - 1].
 * @param {number[]} numbers
 * @param {number} p
 */
export function percentile(numbers, p) {
  assertSamples(numbers)
  if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > 100) {
    throw new Error(`startup-budget: percentile p must be in [0, 100], got ${String(p)}`)
  }
  const sorted = [...numbers].sort((a, b) => a - b)
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)))
  return sorted[rank - 1]
}

/**
 * @param {number[]} numbers
 * @returns {{ n: number, min: number, median: number, p90: number, max: number }}
 */
export function summarize(numbers) {
  assertSamples(numbers)
  return {
    n: numbers.length,
    min: Math.round(Math.min(...numbers)),
    median: Math.round(median(numbers)),
    p90: Math.round(percentile(numbers, 90)),
    max: Math.round(Math.max(...numbers)),
  }
}

function budgetError(message) {
  return new Error(`startup-budget: ${message}`)
}

function requireFiniteNumber(value, name, { positive = false, nonNegative = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw budgetError(`${name} must be a finite number, got ${String(value)}`)
  }
  if (positive && value <= 0) throw budgetError(`${name} must be > 0, got ${value}`)
  if (nonNegative && value < 0) throw budgetError(`${name} must be >= 0, got ${value}`)
  return value
}

function medianOf(summaries, name) {
  const entry = summaries?.[name]
  if (!entry || typeof entry !== 'object') {
    throw budgetError(`missing summary for "${name}"`)
  }
  return requireFiniteNumber(entry.median, `${name}.median`, { nonNegative: true })
}

/**
 * Pure budget check over startup summaries (as returned by summarize()).
 *
 * Per channel median m, kernel median k:
 *   - relative: m <= k * relativeRatio + relativeSlackMs
 *   - absolute: m <= absoluteCapMs
 *
 * Throws on a malformed budget or a missing kernel / channel summary.
 * Never substitutes default thresholds.
 *
 * @param {Record<string, { median: number }>} summaries
 * @param {{ relativeRatio: number, relativeSlackMs: number, absoluteCapMs: number, channels: string[] }} budget
 * @returns {{ ok: boolean, failures: string[] }}
 */
export function evaluateBudget(summaries, budget) {
  if (!budget || typeof budget !== 'object') {
    throw budgetError('budget must be an object')
  }
  const ratio = requireFiniteNumber(budget.relativeRatio, 'relativeRatio', { positive: true })
  const slack = requireFiniteNumber(budget.relativeSlackMs, 'relativeSlackMs', { nonNegative: true })
  const cap = requireFiniteNumber(budget.absoluteCapMs, 'absoluteCapMs', { positive: true })
  if (!Array.isArray(budget.channels) || budget.channels.length === 0) {
    throw budgetError('channels must be a non-empty array')
  }
  for (const ch of budget.channels) {
    if (typeof ch !== 'string' || ch === '' || ch === 'kernel') {
      throw budgetError(`invalid channel name ${String(ch)}`)
    }
  }

  const kernelMedian = medianOf(summaries, 'kernel')
  const limit = kernelMedian * ratio + slack
  /** @type {string[]} */
  const failures = []
  for (const ch of budget.channels) {
    const m = medianOf(summaries, ch)
    if (m > limit) {
      failures.push(
        `${ch}: median ${m}ms > kernel ${kernelMedian}ms * ${ratio} + ${slack}ms = ${Math.round(limit * 10) / 10}ms`,
      )
    }
    if (m > cap) {
      failures.push(`${ch}: median ${m}ms > absolute cap ${cap}ms`)
    }
  }
  return { ok: failures.length === 0, failures }
}
