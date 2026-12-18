#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { resolveLaunch } = require('./guided-docs/speed.js')
const { parseLocale, LOCALES } = require('./guided-docs/locale.js')
const { resolveOrigin } = require('./guided-docs/origin.js')
const { VIEWPORT } = require('./guided-docs/flows/host.js')
const { runFlowActions } = require('./guided-docs/flows/_util.js')
const { flowsForLocale, listFlowIds } = require('./guided-docs/scenarios/registry.js')
const { resolveE2eJobs, runFlowPool } = require('./guided-docs/jobs.js')

const here = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = join(here, '..')

// An interrupted run must not leave Playwright's Chrome behind. That browser
// runs the system Chrome binary, so it holds the `com.google.Chrome` identity:
// every later `open -a "Google Chrome"` then hands the activate event to an
// invisible headless process and the real browser never opens a window.
const SIGNAL_CODES = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 }
const BROWSER_CLOSE_TIMEOUT_MS = 5_000

/** @type {import('playwright-core').Browser | null} */
let browserToClose = null
/** @type {import('node:child_process').ChildProcess | null} */
let devServer = null
let shuttingDown = false

/**
 * @param {string} signal
 * @param {number} code
 */
async function shutdown(signal, code) {
  // A repeat signal must not cut the close short: exiting with the browser
  // still up is exactly the orphan this guard exists to prevent.
  if (shuttingDown) return
  shuttingDown = true
  console.error(`stop  ${signal} — closing browser and dev server`)
  if (browserToClose) {
    const closed = browserToClose.close().catch(() => undefined)
    await Promise.race([
      closed,
      new Promise((resolve) =>
        setTimeout(resolve, BROWSER_CLOSE_TIMEOUT_MS).unref(),
      ),
    ])
  }
  if (devServer) devServer.kill()
  process.exit(code)
}

for (const signal of Object.keys(SIGNAL_CODES)) {
  process.on(signal, () => {
    void shutdown(signal, SIGNAL_CODES[signal])
  })
}

// A crash is the same orphan risk as Ctrl-C: clean up, then fail.
process.on('uncaughtException', (err) => {
  console.error(err)
  void shutdown('uncaughtException', 1)
})
process.on('unhandledRejection', (err) => {
  console.error(err)
  void shutdown('unhandledRejection', 1)
})

function parseArgs(argv) {
  /** @type {{ mode?: string, only?: string[], locale?: string, jobs?: string }} */
  const out = { only: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--mode') out.mode = argv[++i]
    else if (arg === '--jobs') {
      const value = argv[++i]
      if (value == null || value.startsWith('--')) {
        throw new Error('e2e --jobs needs a positive integer')
      }
      out.jobs = value
    } else if (arg === '--only') {
      out.only = String(argv[++i] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    } else if (arg === '--locale') out.locale = argv[++i]
  }
  return out
}

async function originReady(origin) {
  try {
    const res = await fetch(origin, { redirect: 'follow' })
    return res.ok || res.status === 304
  } catch {
    return false
  }
}

async function ensureOrigin(origin, mode) {
  if (await originReady(origin)) return { started: false, child: null }
  if (mode === 'fast' || mode === 'slow') {
    const saasHome =
      process.env.SEPZOK_SAAS_HOME ||
      join(REPO_ROOT, 'tnd', '.saas-e2e-home')
    const child = spawn('npm', ['run', 'dev:oss-x'], {
      cwd: REPO_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        BROWSER: 'none',
        SEPZOK_SAAS_HOME: saasHome,
      },
    })
    devServer = child
    let buf = ''
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`POCKET_E2E_ORIGIN ${origin} did not become ready`))
      }, 120_000)
      const onData = (chunk) => {
        buf += String(chunk)
        if (/Local:\s+http/i.test(buf) || /ready in/i.test(buf)) {
          clearTimeout(timer)
          resolve(undefined)
        }
      }
      child.stdout?.on('data', onData)
      child.stderr?.on('data', onData)
      child.on('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`dev:oss-x exited ${code} before ready`))
      })
    })
    await ready
    for (let i = 0; i < 25; i += 1) {
      if (await originReady(origin)) return { started: true, child }
      await new Promise((r) => setTimeout(r, 400))
    }
    child.kill()
    throw new Error(`POCKET_E2E_ORIGIN ${origin} is down`)
  }
  throw new Error(`POCKET_E2E_ORIGIN ${origin} is down`)
}

/**
 * @param {string} origin
 * @param {'commercial' | 'nearby' | 'replica-owner' | 'saas' | 'android'} need
 */
async function probeNeed(origin, need) {
  if (need === 'android') return false
  if (need === 'nearby') {
    try {
      const res = await fetch(new URL('/__sepzok_nearby/ok', origin))
      return res.ok
    } catch {
      return false
    }
  }
  if (need === 'saas') {
    try {
      const res = await fetch(new URL('/__sepzok_saas/ok', origin))
      if (!res.ok) return false
      const body = await res.json()
      return body?.ok === true
    } catch {
      return false
    }
  }
  if (need === 'replica-owner') {
    try {
      const res = await fetch(new URL('/__sepzok_replica/ok', origin))
      if (!res.ok) return false
      const body = await res.json()
      return body?.available === true
    } catch {
      return false
    }
  }
  if (need === 'commercial') {
    return true
  }
  if (need === 'byok' || need === 'byok-en') {
    const { byokKeyPresent } = require('./guided-docs/load-cloud-llm-env.cjs')
    const flagged = process.env.POCKET_E2E_BYOK === '1'
    return flagged && byokKeyPresent()
  }
  return false
}

/**
 * Commercial flows share one Vite-mode read per process.
 * @param {import('playwright-core').Browser} browser
 * @param {string} origin
 */
async function readViteMode(browser, origin) {
  const probe = await browser.newContext({
    viewport: VIEWPORT,
    locale: 'zh-CN',
    serviceWorkers: 'block',
  })
  try {
    const probePage = await probe.newPage()
    await probePage.goto(origin + '/?pocket-e2e=1&pocket-e2e-auth=login', {
      waitUntil: 'domcontentloaded',
    })
    await probePage.waitForFunction(
      () => document.documentElement.dataset.pocketE2e === '1',
      null,
      { timeout: 20_000 },
    )
    return await probePage.evaluate(
      () => document.documentElement.dataset.pocketViteMode || '',
    )
  } finally {
    await probe.close().catch(() => undefined)
  }
}

/**
 * @param {import('playwright-core').Browser} browser
 * @param {{ flowId: string, locale: string, flow: any }} slot
 * @param {{ origin: string, launch: { mode: string }, viteMode: string }} ctx
 */
async function executeFlowSlot(browser, slot, ctx) {
  const { flow, locale } = slot
  const label = `${flow.flowId} / ${locale}`
  if (shuttingDown) return { status: 'abort', label }
  if (flow.needs === 'commercial') {
    const mode = String(ctx.viteMode || '')
    if (!mode.startsWith('commercial')) {
      console.log(`skip  ${label}  viteMode=${mode || 'unknown'}`)
      return { status: 'skip', label, reason: 'needs commercial' }
    }
  } else if (flow.needs) {
    const ok = await probeNeed(ctx.origin, flow.needs)
    if (!ok) {
      console.log(`skip  ${label}  needs=${flow.needs}`)
      return { status: 'skip', label, reason: `needs ${flow.needs}` }
    }
  }
  if (shuttingDown) return { status: 'abort', label }
  // Dev PWA worker caches a second module graph and overwrites the live transcript.
  /** @type {import('playwright-core').BrowserContext | undefined} */
  let context
  const startedAt = Date.now()
  const elapsedSec = () => ((Date.now() - startedAt) / 1000).toFixed(1)
  try {
    context = await browser.newContext({
      viewport: flow.viewport || VIEWPORT,
      locale: locale === 'en' ? 'en-US' : 'zh-CN',
      serviceWorkers: 'block',
    })
    const page = await context.newPage()
    console.log(`run   ${label}`)
    await runFlowActions(page, flow, {
      origin: ctx.origin,
      locale,
      mode: ctx.launch.mode,
    })
    const seconds = elapsedSec()
    console.log(`pass  ${label}  (${seconds}s)`)
    return { status: 'pass', label, seconds }
  } catch (err) {
    if (shuttingDown) return { status: 'abort', label }
    const seconds = elapsedSec()
    console.error(`fail  ${label}  (${seconds}s)`)
    console.error(err)
    return {
      status: 'fail',
      label,
      seconds,
      message: err instanceof Error ? err.message : String(err),
      error: err,
    }
  } finally {
    await context?.close().catch(() => undefined)
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  // Load CLOUD_LLM_* from POCKET_CLOUD_ROOT before a BYOK probe.
  if ((args.only || []).some((id) => id.includes('byok')) || process.env.POCKET_E2E_BYOK === '1') {
    require('./guided-docs/load-cloud-llm-env.cjs').applyCloudLlmToByokEnv()
  }

  const launch = resolveLaunch({ mode: args.mode })
  const origin = resolveOrigin()
  // Fast defaults to both locales. Explicit CLI `--locale` narrows (smoke /
  // targeted runs). Do not read POCKET_E2E_LOCALE in fast — a sticky env would
  // silently drop en from `e2e:fast`.
  const locales =
    args.locale != null && String(args.locale).trim() !== ''
      ? [parseLocale(args.locale)]
      : launch.mode === 'fast'
        ? LOCALES
        : [parseLocale(process.env.POCKET_E2E_LOCALE)]
  const only = new Set(args.only || [])
  const allowed = new Set(listFlowIds())
  for (const id of only) {
    if (!allowed.has(id)) {
      throw new Error(`unknown flow --only ${id}; known: ${[...allowed].join(', ')}`)
    }
  }

  /** @type {{ flowId: string, locale: string, flow: any }[]} */
  const slots = []
  for (const locale of locales) {
    const localeFlows = flowsForLocale(locale).filter((f) =>
      only.size ? only.has(f.flowId) : true,
    )
    // Preserve --only order so smoke/check can put flaky or slow flows first.
    const flows =
      args.only && args.only.length
        ? args.only
            .map((id) => localeFlows.find((f) => f.flowId === id))
            .filter(Boolean)
        : localeFlows
    for (const flow of flows) {
      slots.push({ flowId: flow.flowId, locale, flow })
    }
  }
  const jobs = resolveE2eJobs({
    mode: launch.mode,
    count: slots.length,
    jobs: args.jobs != null ? args.jobs : process.env.POCKET_E2E_JOBS,
  })
  console.log(`e2e  jobs=${jobs}  slots=${slots.length}  mode=${launch.mode}`)

  const { started, child } = await ensureOrigin(origin, launch.mode)
  const skipped = []
  const failed = []
  let passed = 0

  let pw
  try {
    pw = require('playwright')
  } catch {
    pw = require('@playwright/test')
  }

  const browser = await pw.chromium.launch({
    channel: launch.channel,
    headless: launch.headless,
    slowMo: launch.slowMo,
  })
  browserToClose = browser

  try {
    let viteMode = ''
    const wantsCommercial = slots.some((slot) => slot.flow.needs === 'commercial')
    if (wantsCommercial && !shuttingDown) {
      viteMode = await readViteMode(browser, origin)
    }

    const results = await runFlowPool(
      slots,
      jobs,
      (slot) =>
        executeFlowSlot(browser, slot, {
          origin,
          launch,
          viteMode,
        }),
      () => shuttingDown,
    )
    for (const row of results) {
      if (!row || row.status === 'abort') continue
      if (row.status === 'skip') skipped.push(`${row.label} (${row.reason})`)
      else if (row.status === 'pass') passed += 1
      else if (row.status === 'fail') {
        failed.push(`${row.label}: ${row.message}`)
      }
    }
  } finally {
    await browser.close().catch(() => undefined)
    if (started && child) child.kill()
  }

  // An interrupted run has no result to report; the signal handler exits.
  if (shuttingDown) return
  console.log(
    `\n${passed} passed, ${failed.length} failed, ${skipped.length} skipped`,
  )
  for (const row of skipped) console.log(`  skip ${row}`)
  if (failed.length) {
    for (const row of failed) console.log(`  fail ${row}`)
    process.exit(1)
  }
}

main().catch((err) => {
  if (shuttingDown) return
  console.error(err && err.message ? err.message : err)
  process.exit(1)
})
