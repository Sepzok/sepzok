#!/usr/bin/env node
/**
 * Light preflight before iteration e2e: Chrome channel + origin probe.
 * Soft-probes optional stacks (session-data / DSH / adb / saas); only fail those
 * when E2E_PREFLIGHT_STRICT=1. Chrome remains a hard failure.
 */
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { resolveOrigin } = require('./guided-docs/origin.js')
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')

const STACK_HINTS = `
e2e:iter preflight tips (check only what this run needs; do not skip failures):
  - Host web: origin listen (default http://127.0.0.1:5173); run.mjs can start dev:oss-x
  - DSH web: one profile on agreed port (often 3080); health via that app's URL
  - session-data: GET /health on data base (often 4531)
  - Odoo: HTTP up after -u when modules changed
  - Android: npm run emu:up before e2e:android (not required for web-only --only)
  - saas / peer: npm run peer:diag when pairing phones
  - Do not use Cursor browser MCP for product e2e; use Playwright here
  - Soft stack probes warn by default; E2E_PREFLIGHT_STRICT=1 makes them fail
`.trim()

/**
 * @param {string} url
 * @param {number} [timeoutMs]
 */
async function softFetch(url, timeoutMs = 2500) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    })
    // 401 = listen+auth (DSH); treat as up
    return {
      ok: res.ok || res.status === 401 || res.status === 304,
      status: res.status,
    }
  } catch (e) {
    return {
      ok: false,
      status: 0,
      error: e instanceof Error ? e.message : String(e),
    }
  }
}

/**
 * @param {{ origin?: string, strict?: boolean }} [opts]
 */
export async function runPreflight(opts = {}) {
  const strict =
    opts.strict === true ||
    String(process.env.E2E_PREFLIGHT_STRICT || '').trim() === '1'
  const origin = resolveOrigin(
    opts.origin != null ? { origin: opts.origin } : {},
  )
  console.error(STACK_HINTS)
  console.error(`preflight  origin=${origin}  strict=${strict ? '1' : '0'}`)

  let pw
  try {
    pw = require('playwright')
  } catch {
    pw = require('@playwright/test')
  }

  let browser
  try {
    browser = await pw.chromium.launch({
      channel: 'chrome',
      headless: true,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    throw new Error(
      `preflight: system Chrome launch failed (${msg}). Install Google Chrome or fix channel.`,
    )
  } finally {
    if (browser) await browser.close().catch(() => undefined)
  }
  console.error('preflight  chrome=ok')

  let originOk = false
  try {
    const res = await fetch(origin, { redirect: 'follow' })
    originOk = res.ok || res.status === 304
  } catch {
    originOk = false
  }
  if (originOk) {
    console.error('preflight  origin=ready')
  } else {
    console.error(
      'preflight  origin=not-ready (run.mjs may start dev:oss-x; other stacks must be up already)',
    )
  }

  const sessionUrl = String(
    process.env.RECORD_STORE_URL || 'http://127.0.0.1:4531/health',
  ).trim()
  const dshUrl = String(
    process.env.DSH_WEB_URL || 'http://127.0.0.1:3080/',
  ).trim()

  const session = await softFetch(sessionUrl)
  console.error(
    `preflight  session-data=${session.ok ? 'ok' : 'warn'}  ${sessionUrl}  status=${session.status || '-'}`,
  )

  const dsh = await softFetch(dshUrl)
  console.error(
    `preflight  dsh=${dsh.ok ? 'ok' : 'warn'}  ${dshUrl}  status=${dsh.status || '-'}`,
  )

  let adbOk = false
  let adbCount = 0
  try {
    const asm = process.env.SEPZOK_ASSEMBLY_ROOT?.trim()
    if (!asm) throw new Error('Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.')
    const adbMod = await import(
      pathToFileURL(join(asm, 'private/scripts/dev-device-hub/android-adb.mjs')).href
    )
    const adb = adbMod.resolveAdb()
    const r = spawnSync(adb, ['devices', '-l'], {
      encoding: 'utf8',
      timeout: 8_000,
    })
    const rows = adbMod
      .coalesceAdbDevices(adbMod.parseAdbDevicesL(r.stdout || ''))
      .filter((row) => row.state === 'device')
    adbCount = rows.length
    adbOk = true
    console.error(`preflight  adb=ok  online=${adbCount}`)
  } catch (e) {
    console.error(
      `preflight  adb=warn  ${e instanceof Error ? e.message : e}`,
    )
  }

  let saasCount = 0
  let saasOk = false
  try {
    const sup = await import(
      pathToFileURL(join(REPO, 'apps/sepzok-saas/lib/supervisor.mjs')).href
    )
    saasCount = sup.listServices().length
    saasOk = true
    console.error(`preflight  saas=ok  services=${saasCount}`)
  } catch (e) {
    console.error(
      `preflight  saas=warn  ${e instanceof Error ? e.message : e}`,
    )
  }

  /** @type {string[]} */
  const softFails = []
  if (!session.ok) softFails.push('session-data')
  if (!dsh.ok) softFails.push('dsh')
  if (!adbOk) softFails.push('adb')
  if (!saasOk) softFails.push('saas')

  if (strict && softFails.length) {
    throw new Error(
      `preflight strict: soft stacks not ready: ${softFails.join(', ')}`,
    )
  }

  return {
    origin,
    chrome: true,
    originReady: originOk,
    strict,
    sessionData: session,
    dsh,
    adb: { ok: adbOk, online: adbCount },
    saas: { ok: saasOk, count: saasCount },
    softFails,
  }
}

const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(entry).href) {
  runPreflight().catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}
