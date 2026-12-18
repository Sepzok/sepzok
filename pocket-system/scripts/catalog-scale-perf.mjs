#!/usr/bin/env node
/**
 * Device harness: seed ~100 apps, open chats, measure listApps + virtual mount.
 *
 *   npm run emu:catalog-perf
 *   npm run emu:catalog-perf -- --count 120 --purge
 *   npm run emu:catalog-perf -- --skip-ready
 *
 * Requires installed official package on emulator (npm run emu:up first).
 */

import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assemblyPrivatePath } from './lib/assembly-private.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const emuCdp = assemblyPrivatePath('scripts/emu-cdp.mjs')

function parseArgs(argv) {
  let count = 100
  let purge = false
  let skipReady = false
  let requireVirtual = true
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--count') {
      count = Math.max(1, Number(argv[++i]) || 100)
    } else if (a === '--purge') {
      purge = true
    } else if (a === '--skip-ready') {
      skipReady = true
    } else if (a === '--no-virtual') {
      requireVirtual = false
    } else if (a === '--help' || a === '-h') {
      console.log(`Usage: node scripts/catalog-scale-perf.mjs [--count N] [--purge] [--skip-ready] [--no-virtual]`)
      process.exit(0)
    }
  }
  return { count, purge, skipReady, requireVirtual }
}

function runEmu(args, env = {}) {
  const r = spawnSync(process.execPath, [emuCdp, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
  return r
}

function evalHost(expr, timeoutMs = 60_000) {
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

function main() {
  const opts = parseArgs(process.argv.slice(2))

  if (!opts.skipReady) {
    const up = runEmu(['up'])
    if (up.status !== 0) {
      console.error(up.stderr || up.stdout)
      process.exit(up.status || 1)
    }
  }

  if (opts.purge) {
    const purged = evalHost(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.purgePerfCatalog)return{error:'no_probe'};return p.purgePerfCatalog()})()`,
      120_000,
    )
    console.log('[catalog-scale-perf] purge', purged)
  }

  // Seed in chunks — each putApp is a sync bridge call; one 100-app eval can exceed CDP idle.
  const chunk = 25
  let seedTotal = null
  let seedAdded = 0
  for (let done = 0; done < opts.count; done += chunk) {
    const n = Math.min(chunk, opts.count - done)
    // seedCatalog(n) fills perf-chat-000..n-1; call with rising totals.
    const target = done + n
    const seeded = evalHost(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.seedCatalog)return{error:'no_probe'};return p.seedCatalog(${target})})()`,
      120_000,
    )
    console.log('[catalog-scale-perf] seed chunk', seeded)
    if (seeded?.error) {
      process.exit(1)
    }
    seedAdded += Number(seeded?.added) || 0
    seedTotal = seeded?.total ?? seedTotal
  }
  console.log('[catalog-scale-perf] seed', { added: seedAdded, total: seedTotal })

  // Cold boot with the seeded catalog so dock→lists_ready / swipeable reflect this pack.
  // Best of two — same noise handling as nav hops (WebView start jitter ~±150ms).
  let coldSwipeableMs = null
  let listsReadyAfterDockMs = null
  let bootListAppsCount = null
  for (let coldRound = 1; coldRound <= 2; coldRound += 1) {
    console.log(`[catalog-scale-perf] cold boot… (${coldRound}/2)`)
    spawnSync('adb', ['shell', 'am', 'force-stop', 'com.sepzok.app'], {
      encoding: 'utf8',
      env: process.env,
    })
    spawnSync('sleep', ['1'], { encoding: 'utf8' })
    const cold = runEmu(['up'])
    if (cold.status !== 0) {
      console.error(cold.stderr || cold.stdout)
      process.exit(cold.status || 1)
    }
    // Minimal settle so dock_interactive is recorded; do not wait out icon work.
    spawnSync('sleep', ['1.2'], { encoding: 'utf8' })

    // Capture cold milestones before nav/idle fills the load-trace ring.
    const coldSnap = evalHost(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.catalogPerf)return{error:'no_probe'};return p.catalogPerf({measure:false,requireVirtual:false})})()`,
      60_000,
    )
    console.log('[catalog-scale-perf] coldSnap', {
      round: coldRound,
      coldSwipeableMs: coldSnap?.snapshot?.coldSwipeableMs,
      listsReadyAfterDockMs: coldSnap?.snapshot?.listsReadyAfterDockMs,
      bootListAppsCount: coldSnap?.snapshot?.bootListAppsCount,
    })
    if (coldSnap?.error === 'no_probe') {
      console.error('[catalog-scale-perf] catalogPerf missing after cold boot')
      process.exit(1)
    }
    const swipe =
      typeof coldSnap?.snapshot?.coldSwipeableMs === 'number'
        ? coldSnap.snapshot.coldSwipeableMs
        : null
    const lists =
      typeof coldSnap?.snapshot?.listsReadyAfterDockMs === 'number'
        ? coldSnap.snapshot.listsReadyAfterDockMs
        : null
    if (typeof coldSnap?.snapshot?.bootListAppsCount === 'number') {
      bootListAppsCount = coldSnap.snapshot.bootListAppsCount
    }
    if (swipe != null) {
      coldSwipeableMs =
        coldSwipeableMs == null ? swipe : Math.min(coldSwipeableMs, swipe)
    }
    if (lists != null) {
      listsReadyAfterDockMs =
        listsReadyAfterDockMs == null
          ? lists
          : Math.min(listsReadyAfterDockMs, lists)
    }
  }
  console.log('[catalog-scale-perf] cold:best', {
    coldSwipeableMs,
    listsReadyAfterDockMs,
    bootListAppsCount,
  })

  console.log('[catalog-scale-perf] measure cold chats open…')
  const chatsOpenReport = evalHost(
    `(async()=>{const p=window.__sepzokHostProbe;if(!p?.measureChatsOpen)return{error:'no_probe'};return p.measureChatsOpen()})()`,
    60_000,
  )
  console.log('[catalog-scale-perf] chatsOpen', chatsOpenReport)
  const chatsOpenMs =
    chatsOpenReport?.ok === true && typeof chatsOpenReport.chatsOpenMs === 'number'
      ? chatsOpenReport.chatsOpenMs
      : null
  if (chatsOpenReport?.error === 'no_probe') {
    console.error(
      '[catalog-scale-perf] measureChatsOpen missing — rebuild/sync Android assets',
    )
    process.exit(1)
  }

  // Extra settle after cold measure before warm nav hops (n≈300).
  if (opts.count >= 280) {
    spawnSync('sleep', ['2.0'], { encoding: 'utf8' })
  }

  let nav = null
  if (opts.count >= 280) {
    console.log('[catalog-scale-perf] measure nav hops (best of 2)…')
    const drive = () =>
      evalHost(
        `(async()=>{const p=window.__sepzokHostProbe;if(!p?.measureCatalogNav)return{error:'no_probe'};return p.measureCatalogNav()})()`,
        180_000,
      )
    const navReport1 = drive()
    console.log('[catalog-scale-perf] nav:1', navReport1)
    if (navReport1?.error === 'no_probe') {
      console.error(
        '[catalog-scale-perf] measureCatalogNav missing — rebuild/sync Android assets',
      )
      process.exit(1)
    }
    spawnSync('sleep', ['1.5'], { encoding: 'utf8' })
    const navReport2 = drive()
    console.log('[catalog-scale-perf] nav:2', navReport2)
    const ok1 = navReport1?.ok === true
    const ok2 = navReport2?.ok === true
    if (!ok1 && !ok2) {
      console.error('[catalog-scale-perf] nav drive FAIL', navReport1, navReport2)
      process.exit(1)
    }
    const minHop = (a, b) => {
      if (a == null) return b ?? null
      if (b == null) return a
      return Math.min(a, b)
    }
    const n1 = ok1 ? navReport1.nav : null
    const n2 = ok2 ? navReport2.nav : null
    nav = {
      homeToChatsMs: minHop(n1?.homeToChatsMs, n2?.homeToChatsMs),
      chatsToStudioMs: minHop(n1?.chatsToStudioMs, n2?.chatsToStudioMs),
      studioToChatsMs: minHop(n1?.studioToChatsMs, n2?.studioToChatsMs),
      chatsToHomeMs: minHop(n1?.chatsToHomeMs, n2?.chatsToHomeMs),
    }
    console.log('[catalog-scale-perf] nav:best', nav)
  }

  // Nav measure ends on home — reopen chats so virtual-list requireVirtual can pass.
  if (opts.count >= 280) {
    const reopen = evalHost(
      `(()=>{const p=window.__sepzokHostProbe;if(!p?.openChatsSurface)return{error:'no_probe'};return p.openChatsSurface()})()`,
    )
    console.log('[catalog-scale-perf] reopenChats', reopen)
    // Let studio tear-down + list settle before warm listApps measure.
    spawnSync('sleep', ['2.0'], { encoding: 'utf8' })
  } else if (chatsOpenMs == null) {
    const opened = evalHost(
      `(()=>{const p=window.__sepzokHostProbe;if(!p?.openChatsSurface)return{error:'no_probe'};return p.openChatsSurface()})()`,
    )
    console.log('[catalog-scale-perf] openChats', opened)
    spawnSync('sleep', ['1.2'], { encoding: 'utf8' })
  }

  const report = evalHost(
    `(async()=>{const p=window.__sepzokHostProbe;if(!p?.catalogPerf)return{error:'no_probe'};const nav=${
      nav ? JSON.stringify(nav) : 'null'
    };const chatsOpenMs=${
      chatsOpenMs == null ? 'null' : String(chatsOpenMs)
    };const coldSwipeableMs=${
      coldSwipeableMs == null ? 'null' : String(coldSwipeableMs)
    };const listsReadyAfterDockMs=${
      listsReadyAfterDockMs == null ? 'null' : String(listsReadyAfterDockMs)
    };return p.catalogPerf({requireVirtual:${opts.requireVirtual ? 'true' : 'false'},measure:true,nav,chatsOpenMs,coldSwipeableMs,listsReadyAfterDockMs})})()`,
    60_000,
  )
  console.log(JSON.stringify(report, null, 2))

  if (report?.error === 'no_probe') {
    console.error(
      '[catalog-scale-perf] __sepzokHostProbe missing — rebuild/sync Android assets and reopen the app',
    )
    process.exit(1)
  }
  if (report?.softFailures?.length) {
    console.warn('[catalog-scale-perf] soft', report.softFailures)
  }
  if (report && report.ok === false) {
    console.error('[catalog-scale-perf] FAIL', report.failures)
    process.exit(1)
  }
  console.log('[catalog-scale-perf] ok')
}

main()
