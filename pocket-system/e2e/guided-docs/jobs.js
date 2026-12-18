// @ts-check
/**
 * Fast-mode concurrency for the web e2e runner.
 *
 * One Chromium, N browser contexts. Same flowId never overlaps (zh and en
 * share temp files and any machine-wide singleton). Different flow ids fill
 * the free slots. Slow mode is one at a time. Invalid job specs throw.
 */
const os = require('node:os')

/** Default cap when the caller does not pass an explicit job count. */
const E2E_FAST_JOB_CAP = 4

/**
 * @param {unknown} raw
 * @returns {number | null} null when unset
 */
function parseJobsSpec(raw) {
  if (raw == null || raw === '') return null
  const text = String(raw).trim()
  if (!/^[1-9]\d*$/.test(text)) {
    throw new Error(
      `POCKET_E2E_JOBS must be a positive integer, got ${JSON.stringify(raw)}`,
    )
  }
  return Number(text)
}

/**
 * @param {{
 *   mode: 'fast' | 'slow',
 *   count: number,
 *   jobs?: unknown,
 *   cpu?: number,
 * }} input
 * @returns {number}
 */
function resolveE2eJobs(input) {
  const mode = input.mode
  if (mode !== 'fast' && mode !== 'slow') {
    throw new Error(`e2e job mode must be fast|slow, got ${JSON.stringify(mode)}`)
  }
  const count = input.count
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(
      `e2e job count must be a non-negative integer, got ${JSON.stringify(count)}`,
    )
  }
  const explicit = parseJobsSpec(input.jobs)
  if (count === 0) return 0
  if (mode === 'slow') {
    if (explicit != null && explicit !== 1) {
      throw new Error('e2e slow mode runs one flow at a time; omit --jobs')
    }
    return 1
  }
  if (explicit != null) return Math.min(explicit, count)
  const cpu =
    input.cpu == null
      ? os.availableParallelism?.() || os.cpus().length
      : input.cpu
  if (!Number.isInteger(cpu) || cpu < 1) {
    throw new Error(`e2e cpu must be a positive integer, got ${JSON.stringify(cpu)}`)
  }
  const byCpu = Math.max(1, Math.floor(cpu / 2))
  return Math.min(E2E_FAST_JOB_CAP, count, byCpu)
}

/**
 * @template T
 * @param {T[]} slots
 * @param {number} jobs
 * @param {(slot: T) => Promise<any>} worker
 * @param {() => boolean} [shouldStop]
 * @returns {Promise<any[]>}
 */
function runFlowPool(slots, jobs, worker, shouldStop = () => false) {
  if (slots.length === 0) return Promise.resolve([])
  if (!Number.isInteger(jobs) || jobs < 1) {
    return Promise.reject(
      new Error(`e2e pool jobs must be a positive integer, got ${jobs}`),
    )
  }
  /** @type {T[]} */
  const pending = slots.slice()
  const inflight = new Set()
  /** @type {any[]} */
  const results = new Array(slots.length)
  const indexBySlot = new Map(slots.map((slot, index) => [slot, index]))
  let running = 0

  return new Promise((resolve, reject) => {
    const pump = () => {
      if (shouldStop()) {
        if (running === 0) resolve(results)
        return
      }
      while (running < jobs) {
        const found = pending.findIndex((slot) => {
          const flowId = /** @type {any} */ (slot).flowId
          return !inflight.has(flowId)
        })
        if (found < 0) break
        const slot = pending.splice(found, 1)[0]
        const flowId = /** @type {any} */ (slot).flowId
        const index = indexBySlot.get(slot)
        inflight.add(flowId)
        running += 1
        Promise.resolve()
          .then(() => worker(slot))
          .then(
            (value) => {
              results[index] = value
            },
            (err) => {
              const id = /** @type {any} */ (slot).flowId
              const locale = /** @type {any} */ (slot).locale
              results[index] = {
                status: 'fail',
                label: `${id} / ${locale}`,
                message: err instanceof Error ? err.message : String(err),
                error: err,
              }
            },
          )
          .finally(() => {
            inflight.delete(flowId)
            running -= 1
            pump()
          })
      }
      if (pending.length === 0 && running === 0) resolve(results)
      else if (running === 0 && pending.length > 0) {
        reject(new Error('e2e pool stalled with queued flows'))
      }
    }
    pump()
  })
}

module.exports = {
  E2E_FAST_JOB_CAP,
  parseJobsSpec,
  resolveE2eJobs,
  runFlowPool,
}
