#!/usr/bin/env node
/**
 * Startup budget gate. Not part of `lint`: it builds every target and drives a browser.
 *
 *   npm run check:startup-budget
 *
 * Budget config: scripts/startup-budget.json. Measurement: scripts/measure-startup.mjs.
 * Exits 1 when a channel median is over budget, and exits 1 (with the reason) when
 * measurement or config loading fails.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { evaluateBudget } from './lib/startup-budget.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const configPath = join(root, 'scripts/startup-budget.json')
const measureScript = join(root, 'scripts/measure-startup.mjs')

function fail(message) {
  console.error(`check-startup-budget: ${message}`)
  process.exit(1)
}

function loadBudget() {
  let raw
  try {
    raw = JSON.parse(readFileSync(configPath, 'utf8'))
  } catch (err) {
    fail(`cannot read ${configPath}: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (!Number.isInteger(raw.samples) || raw.samples < 1) {
    fail('samples in scripts/startup-budget.json must be a positive integer')
  }
  return raw
}

function measure(samples) {
  const dir = mkdtempSync(join(tmpdir(), 'startup-budget-'))
  const jsonPath = join(dir, 'startup.json')
  try {
    const r = spawnSync(
      process.execPath,
      [measureScript, '--samples', String(samples), '--json', jsonPath],
      { cwd: root, stdio: 'inherit' },
    )
    if (r.status !== 0) {
      fail(`measure-startup exited with ${r.status ?? `signal ${r.signal}`}`)
    }
    let payload
    try {
      payload = JSON.parse(readFileSync(jsonPath, 'utf8'))
    } catch (err) {
      fail(`cannot read measurement output: ${err instanceof Error ? err.message : String(err)}`)
    }
    return payload
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function printTable(summaries, budget) {
  const kernel = summaries.kernel.median
  const relLimit = kernel * budget.relativeRatio + budget.relativeSlackMs
  console.log('')
  console.log(`budget: median <= kernel ${kernel}ms * ${budget.relativeRatio} + ${budget.relativeSlackMs}ms = ${Math.round(relLimit * 10) / 10}ms, and <= ${budget.absoluteCapMs}ms`)
  console.log('channel          median(ms)  p90(ms)  relative  absolute')
  for (const name of ['kernel', ...budget.channels]) {
    const s = summaries[name]
    const rel = name === 'kernel' ? '-' : s.median <= relLimit ? 'ok' : 'OVER'
    const abs = name === 'kernel' ? '-' : s.median <= budget.absoluteCapMs ? 'ok' : 'OVER'
    console.log(`${name.padEnd(16)} ${String(s.median).padStart(9)}  ${String(s.p90).padStart(7)}  ${rel.padEnd(8)}  ${abs}`)
  }
  console.log('')
}

const budget = loadBudget()
const payload = measure(budget.samples)

const summaries = {}
for (const name of ['kernel', ...budget.channels]) {
  const target = payload.targets?.[name]
  if (!target?.summary) fail(`measurement output has no summary for "${name}"`)
  summaries[name] = target.summary
}

let result
try {
  result = evaluateBudget(summaries, budget)
} catch (err) {
  fail(err instanceof Error ? err.message : String(err))
}

printTable(summaries, budget)
if (!result.ok) {
  for (const failure of result.failures) console.error(`FAIL ${failure}`)
  console.error(`check-startup-budget: ${result.failures.length} failure(s)`)
  process.exit(1)
}
console.log('check-startup-budget: ok')
