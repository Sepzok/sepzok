/**
 * Count baselines only move down. A higher count fails the check.
 * A lower count passes and asks for `npm run plugin:ratchet -- --lower`.
 */
import { readFileSync, writeFileSync } from 'node:fs'

/**
 * @param {string} path
 * @returns {Record<string, number>}
 */
export function readBaseline(path) {
  const parsed = JSON.parse(readFileSync(path, 'utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${path} baseline must be an object`)
  }
  return parsed
}

/**
 * @param {Record<string, number>} counts
 */
export function formatBaseline(counts) {
  const keys = Object.keys(counts).sort((a, b) => a.localeCompare(b))
  const lines = keys.map((key) => `  ${JSON.stringify(key)}: ${counts[key]}`)
  return `{\n${lines.join(',\n')}\n}\n`
}

/**
 * @param {string} label
 * @param {Record<string, number>} current
 * @param {Record<string, number>} baseline
 * @param {Map<string, string[]>} [hits]
 */
export function compareCounts(label, current, baseline, hits, options = {}) {
  /** @type {string[]} */
  const errors = []
  /** @type {string[]} */
  const hints = []
  const keys = new Set([...Object.keys(current), ...Object.keys(baseline)])
  for (const key of [...keys].sort((a, b) => a.localeCompare(b))) {
    const now = current[key] || 0
    const has = Object.prototype.hasOwnProperty.call(baseline, key)
    const base = has ? baseline[key] : 0
    if (typeof base !== 'number' || !Number.isFinite(base)) {
      errors.push(`${label} ${key} baseline is not a number`)
      continue
    }
    if (now > base) {
      const lines = hits?.get(key) || []
      const shown = lines.slice(0, 40).map((line) => `  ${line}`).join('\n')
      const more = lines.length > 40 ? `\n  … ${lines.length - 40} more` : ''
      errors.push(
        `${label} ${key} ${now} > baseline ${base}${shown ? `\n${shown}${more}` : ''}`,
      )
    } else if (now < base) {
      const message = `${key} ${now} < 基线 ${base}；请降低基线：npm run plugin:ratchet -- --lower`
      if (options.lower === 'error') errors.push(`${label} ${message}`)
      else hints.push(message)
    }
  }
  return { errors, hints }
}

/**
 * @param {Record<string, number>} current
 * @param {Record<string, number>} baseline
 */
export function planCountLower(current, baseline) {
  /** @type {string[]} */
  const raised = []
  const keys = new Set([...Object.keys(current), ...Object.keys(baseline)])
  for (const key of keys) {
    const now = current[key] || 0
    const has = Object.prototype.hasOwnProperty.call(baseline, key)
    const base = has ? baseline[key] : 0
    if (now > base) raised.push(`${key} ${now} > ${base}`)
  }
  if (raised.length) return { ok: false, raised, next: null, diff: [] }
  /** @type {Record<string, number>} */
  const next = {}
  /** @type {string[]} */
  const diff = []
  for (const key of [...keys].sort((a, b) => a.localeCompare(b))) {
    const now = current[key] || 0
    const has = Object.prototype.hasOwnProperty.call(baseline, key)
    if (!has) continue
    if (now > 0) next[key] = now
    if (now !== baseline[key]) {
      diff.push(now > 0 ? `${key} ${baseline[key]} -> ${now}` : `${key} ${baseline[key]} -> 0`)
    }
  }
  return { ok: true, raised, next, diff }
}

/**
 * @param {string} path
 * @param {{ ok: boolean, next: Record<string, number> | null, diff: string[] }} plan
 */
export function commitCountLower(path, plan) {
  if (!plan.ok || !plan.next || plan.diff.length === 0) return false
  writeFileSync(path, formatBaseline(plan.next))
  return true
}
