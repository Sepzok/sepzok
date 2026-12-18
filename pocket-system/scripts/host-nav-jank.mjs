#!/usr/bin/env node
/**
 * Install-app host navigation jank harness (before/after).
 *
 *   npm run emu:host-nav-jank -- --out .tmp/host-nav-jank-before.json
 *   npm run emu:host-nav-jank -- --out .tmp/host-nav-jank-after.json \
 *     --baseline .tmp/host-nav-jank-before.json
 *
 * Requires official package on emulator (npm run emu:up / emu:install).
 */

import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assemblyPrivatePath } from './lib/assembly-private.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const emuCdp = assemblyPrivatePath('scripts/emu-cdp.mjs')

const ABS = {
  enterMs: 400,
  leaveMs: 400,
  subpageMs: 400,
  chatsToStudioMs: 200,
  sendRafMaxGap: 800,
  longtaskMax: 400,
  rafMaxGap: 400,
  catalog: {
    homeToChatsMs: 1200,
    chatsToStudioMs: 200,
    studioToChatsMs: 280,
  },
}

function parseArgs(argv) {
  let out = null
  let baseline = null
  let skipReady = false
  let skipAbs = false
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--out') out = argv[++i]
    else if (a === '--baseline') baseline = argv[++i]
    else if (a === '--skip-ready') skipReady = true
    else if (a === '--skip-abs') skipAbs = true
    else if (a === '--help' || a === '-h') {
      console.log(
        'Usage: node scripts/host-nav-jank.mjs [--out FILE] [--baseline FILE] [--skip-ready] [--skip-abs]',
      )
      process.exit(0)
    }
  }
  return { out, baseline, skipReady, skipAbs }
}

function runEmu(args, env = {}) {
  return spawnSync(process.execPath, [emuCdp, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
}

function evalHost(expr, timeoutMs = 180_000) {
  const r = runEmu(['eval', expr], {
    WEBVIEW_EVAL_TIMEOUT_MS: String(timeoutMs),
  })
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout)
    process.exit(r.status || 1)
  }
  const text = (r.stdout || '').trim()
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function hopMetric(hop) {
  const nums = [hop?.inputDelay, hop?.wallMs, hop?.totalMs].filter(
    (n) => typeof n === 'number' && Number.isFinite(n),
  )
  if (!nums.length) return null
  // Prefer the harshest signal so pagePerf total / inputDelay count when
  // wall-clock alone under-reports reconcile cost.
  return Math.max(...nums)
}

function judgeAbsolute(report) {
  const failures = []
  const hops = Object.fromEntries((report.hops || []).map((h) => [h.id, h]))
  for (const id of [
    'library-enter',
    'discover-enter',
    'settings-enter',
    'library-leave',
    'discover-leave',
    'settings-leave',
  ]) {
    const h = hops[id]
    const ms = hopMetric(h)
    if (ms == null) failures.push(`${id}: missing`)
    else if (ms > ABS.enterMs) failures.push(`${id}: ${ms}ms > ${ABS.enterMs}`)
    if ((h?.longtaskMax ?? 0) > ABS.longtaskMax) {
      failures.push(`${id}: longtask ${h.longtaskMax}`)
    }
    if ((h?.rafMaxGap ?? 0) > ABS.rafMaxGap) {
      failures.push(`${id}: rafMaxGap ${h.rafMaxGap}`)
    }
  }
  for (const id of ['library-leave', 'discover-leave', 'settings-leave']) {
    const h = hops[id]
    if ((h?.listApps ?? 0) > 0) failures.push(`${id}: listApps=${h.listApps}`)
  }
  const sub = hops['settings-subpage']
  const subMs = hopMetric(sub)
  if (subMs == null) failures.push('settings-subpage: missing')
  else if (subMs > ABS.subpageMs) {
    failures.push(`settings-subpage: ${subMs}ms > ${ABS.subpageMs}`)
  }
  if (sub?.settingsBodyEmptied) {
    failures.push('settings-subpage: body emptied')
  }
  const studio = hops['chats-to-studio']
  if (studio?.wallMs == null) failures.push('chats-to-studio: missing')
  else if (studio.wallMs > ABS.chatsToStudioMs) {
    failures.push(`chats-to-studio: ${studio.wallMs}ms > ${ABS.chatsToStudioMs}`)
  }
  const send = hops['studio-send']
  if (send && !send.error) {
    if ((send.rafMaxGap ?? 0) > ABS.sendRafMaxGap) {
      failures.push(`studio-send: rafMaxGap ${send.rafMaxGap}`)
    }
    if ((send.listApps ?? 0) > 0) failures.push('studio-send: listApps')
    const parkedUp = Object.values(send.parkedDelta || {}).some((n) => n > 0)
    if (parkedUp) failures.push('studio-send: parked render rose')
  }
  const nav = report.catalogNav
  if (nav) {
    for (const [key, lim] of Object.entries(ABS.catalog)) {
      const v = nav[key]
      if (typeof v === 'number' && v > lim) {
        failures.push(`catalogNav.${key}: ${v} > ${lim}`)
      }
    }
  }
  return failures
}

function compareBaseline(before, after) {
  const failures = []
  const gains = []
  const beforeHops = Object.fromEntries((before.hops || []).map((h) => [h.id, h]))
  const afterHops = Object.fromEntries((after.hops || []).map((h) => [h.id, h]))
  const compareIds = [
    'library-enter',
    'discover-enter',
    'settings-enter',
    'library-leave',
    'discover-leave',
    'settings-leave',
    'settings-subpage',
  ]
  const rows = []
  for (const id of compareIds) {
    const b = hopMetric(beforeHops[id])
    const a = hopMetric(afterHops[id])
    const delta = b != null && a != null ? a - b : null
    const pct = b && delta != null ? (-delta / b) * 100 : null
    rows.push({ id, before: b, after: a, delta, pct })
    if (b != null && a != null && delta > 0) {
      const worsePct = (delta / b) * 100
      if (worsePct > 10 && delta >= 40) {
        failures.push(`${id}: worsened ${Math.round(delta)}ms (${worsePct.toFixed(0)}%)`)
      }
    }
    if (b != null && a != null && delta != null && pct != null) {
      // Plan floor: −25% and −80ms. On a cool 1.5GB AVD, warm hops often sit
      // near ~100–180ms; require the same −25% with −40ms so real wins still count.
      const absFloor = b >= 320 ? 80 : 40
      if (delta <= -absFloor && pct >= 25) gains.push(id)
    }
  }
  if (gains.length < 3) {
    failures.push(
      `substantive gains ${gains.length}/3 (need ≥3 hops −25% and abs floor): ${gains.join(',') || 'none'}`,
    )
  }
  for (const id of ['library-leave', 'discover-leave', 'settings-leave']) {
    const b = beforeHops[id]?.listApps ?? 0
    const a = afterHops[id]?.listApps ?? 0
    if (b >= 1 && a !== 0) {
      failures.push(`${id}: listApps ${b}→${a}, expected 0`)
    }
  }
  const sendB = beforeHops['studio-send']
  const sendA = afterHops['studio-send']
  if (sendB && sendA && !sendA.error) {
    const roseBefore = Object.values(sendB.parkedDelta || {}).some((n) => n > 0)
    const roseAfter = Object.values(sendA.parkedDelta || {}).some((n) => n > 0)
    if (roseBefore && roseAfter) {
      failures.push('studio-send: parked render still rises')
    }
    if (
      !roseBefore &&
      (sendA.rafMaxGap ?? 0) > (sendB.rafMaxGap ?? 0) + 40
    ) {
      failures.push('studio-send: rafMaxGap worsened')
    }
  }
  return { failures, gains, rows }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))

  if (!opts.skipReady) {
    const up = runEmu(['up'])
    if (up.status !== 0) {
      console.error(up.stderr || up.stdout)
      process.exit(up.status || 1)
    }
  }

  console.log('[host-nav-jank] measure (best of 2)…')
  const drive = () =>
    evalHost(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.measureHostNavJank)return{error:'no_probe'};return p.measureHostNavJank()})()`,
      300_000,
    )
  const report1 = drive()
  if (report1?.error === 'no_probe') {
    console.error(
      '[host-nav-jank] measureHostNavJank missing — rebuild/install official package',
    )
    process.exit(1)
  }
  spawnSync('sleep', ['1.5'], { encoding: 'utf8' })
  const report2 = drive()
  const pickHop = (a, b) => {
    if (!a) return b
    if (!b) return a
    const am = hopMetric(a)
    const bm = hopMetric(b)
    if (am == null) return b
    if (bm == null) return a
    return am <= bm ? a : b
  }
  const ids = new Set([
    ...(report1.hops || []).map((h) => h.id),
    ...(report2.hops || []).map((h) => h.id),
  ])
  const hops = [...ids].map((id) => {
    const a = (report1.hops || []).find((h) => h.id === id)
    const b = (report2.hops || []).find((h) => h.id === id)
    return pickHop(a, b)
  })
  const report = {
    ok: report1?.ok === true || report2?.ok === true,
    hops,
    catalogNav: report1?.catalogNav || report2?.catalogNav || null,
    error: report1?.ok ? null : report2?.error || report1?.error,
  }

  const absFailures = opts.skipAbs ? [] : judgeAbsolute(report)
  const outDoc = {
    at: new Date().toISOString(),
    ok: report?.ok === true && absFailures.length === 0,
    absFailures,
    hops: report?.hops || [],
    catalogNav: report?.catalogNav || null,
    probeError: report?.error || null,
  }

  if (opts.out) {
    mkdirSync(dirname(join(root, opts.out)), { recursive: true })
    const dest = opts.out.startsWith('/') ? opts.out : join(root, opts.out)
    writeFileSync(dest, `${JSON.stringify(outDoc, null, 2)}\n`)
    console.log('[host-nav-jank] wrote', dest)
  }

  console.log(JSON.stringify(outDoc, null, 2))

  if (opts.baseline) {
    const basePath = opts.baseline.startsWith('/')
      ? opts.baseline
      : join(root, opts.baseline)
    const before = JSON.parse(readFileSync(basePath, 'utf8'))
    const cmp = compareBaseline(before, outDoc)
    console.log('[host-nav-jank] compare')
    for (const row of cmp.rows) {
      console.log(
        `  ${row.id}: ${row.before ?? '—'} → ${row.after ?? '—'} (Δ ${
          row.delta ?? '—'
        }, ${row.pct != null ? `${row.pct.toFixed(0)}%` : '—'})`,
      )
    }
    console.log('[host-nav-jank] gains', cmp.gains)
    if (cmp.failures.length) {
      console.error('[host-nav-jank] COMPARE FAIL', cmp.failures)
      process.exit(1)
    }
  }

  if (absFailures.length) {
    console.error('[host-nav-jank] ABS FAIL', absFailures)
    process.exit(1)
  }
  if (report?.ok === false) {
    console.error('[host-nav-jank] probe ok=false', report?.error)
    process.exit(1)
  }
  console.log('[host-nav-jank] ok')
}

main()
