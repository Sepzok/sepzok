// Shared ratchet for guard scripts: counts may only go down. A guard computes
// { metricName: count } and calls runRatchet. Baselines live in
// scripts/guard-baselines.json under the guard's own key.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const BASELINE_FILE = join(HERE, '..', 'guard-baselines.json')

export function compareRatchet(counts, baseline) {
  const over = []
  const stale = []
  for (const [name, count] of Object.entries(counts)) {
    const base = baseline?.[name]
    if (base === undefined) {
      if (count > 0) over.push(`${name}: ${count} (no baseline)`)
      continue
    }
    if (count > base) over.push(`${name}: ${count} > baseline ${base}`)
    else if (count < base) stale.push(`${name}: ${count} < baseline ${base}`)
  }
  return { over, stale }
}

/** Lower metrics that dropped. Counts above the baseline stay a failure and are not raised. */
export function lowerBaseline(base, counts) {
  const next = { ...(base || {}) }
  const over = []
  for (const [name, count] of Object.entries(counts)) {
    const current = base?.[name]
    if (current === undefined) {
      if (count > 0) over.push(`${name}: ${count} (no baseline)`)
      continue
    }
    if (count > current) over.push(`${name}: ${count} > baseline ${current}`)
    else if (count < current) next[name] = count
  }
  return { next, over }
}

export function runRatchet(guard, counts, {
  update = process.argv.includes('--update'),
  lower = process.argv.includes('--lower'),
  file = BASELINE_FILE,
} = {}) {
  const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  if (update || lower) {
    const { next, over } = lowerBaseline(all[guard], counts)
    all[guard] = next
    const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)))
    writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`)
    if (over.length) {
      console.error(`${guard}: regression\n  ${over.join('\n  ')}`)
      return 1
    }
    console.log(`${guard}: baseline lowered to this tree`)
    return 0
  }
  const { over, stale } = compareRatchet(counts, all[guard])
  if (over.length) {
    console.error(`${guard}: regression\n  ${over.join('\n  ')}`)
    return 1
  }
  if (stale.length) {
    console.error(
      `${guard}: baseline is higher than reality, run \`node scripts/${guard}.mjs --lower\` to lock the gain\n  ${stale.join('\n  ')}`,
    )
    return 1
  }
  console.log(`${guard}: ok`)
  return 0
}
