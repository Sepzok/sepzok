#!/usr/bin/env node
/**
 * Device harness: seed ~280 apps, leave library→home, assert the icon grid
 * paints under the exit sheet (shell-pager-preparing) before is-exiting ends.
 *
 *   npm run emu:home-return-grid
 *   npm run emu:home-return-grid -- --count 280 --record
 *   npm run emu:home-return-grid -- --skip-ready
 *
 * Requires official package on emulator (npm run emu:up / emu:install).
 * --record writes CDP screencast to tnd/staging/home-return-grid/preview/.
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pathToFileURL } from 'node:url'
import { openLocalPreview } from './lib/open-local-preview.mjs'
import { assemblyPrivatePath, assemblyPrivateUrl } from './lib/assembly-private.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const emuCdp = assemblyPrivatePath('scripts/emu-cdp.mjs')
const stagingPreview = join(
  root,
  'tnd/staging/home-return-grid/preview',
)

function parseArgs(argv) {
  let count = 280
  let purge = false
  let skipReady = false
  let record = false
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--count') {
      count = Math.max(1, Number(argv[++i]) || 280)
    } else if (a === '--purge') {
      purge = true
    } else if (a === '--skip-ready') {
      skipReady = true
    } else if (a === '--record') {
      record = true
    } else if (a === '--help' || a === '-h') {
      console.log(
        `Usage: node scripts/home-return-grid-perf.mjs [--count N] [--purge] [--skip-ready] [--record]`,
      )
      process.exit(0)
    }
  }
  return { count, purge, skipReady, record }
}

function runEmu(args, env = {}) {
  return spawnSync(process.execPath, [emuCdp, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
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

function writePreviewPage(videoRel) {
  fs.mkdirSync(stagingPreview, { recursive: true })
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>返回首页 · 退出动画里铺宫格</title>
  <style>
    body { font: 16px/1.45 system-ui, sans-serif; margin: 1.5rem; max-width: 42rem; color: #18202a; }
    h1 { font-size: 1.25rem; }
    video { width: 100%; max-width: 360px; background: #111; border-radius: 12px; }
    .meta { color: #5b6570; font-size: 0.9rem; }
  </style>
</head>
<body>
  <h1>返回首页 · 退出动画里铺宫格</h1>
  <p class="meta">约 280+ 轻应用 · 正式包模拟器 · 对话回到首页时宫格在滑出遮罩下排好（shell-pager-preparing）</p>
  <p><video controls playsinline src="${videoRel}"></video></p>
  <p class="meta">源：WebView CDP screencast → ${videoRel}</p>
</body>
</html>
`
  fs.writeFileSync(join(stagingPreview, 'index.html'), html, 'utf8')
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * Record while measuring on the *same* CDP session.
 * A second emu-cdp /eval connection steals the WebView debugger and yields zero frames.
 */
async function recordReturnHop() {
  const { connectHostPage } = await import(
    pathToFileURL(join(root, 'e2e/android/session.mjs')).href
  )
  const { startScreencastWebm } = await import(
    assemblyPrivateUrl('e2e/android/screencast-record.mjs')
  )
  const session = await connectHostPage()
  const videosDir = join(stagingPreview, 'videos')
  fs.mkdirSync(videosDir, { recursive: true })
  const outputWebm = join(videosDir, '00-overview.webm')
  await session.send('Page.enable')
  await session.send('Runtime.enable')
  const rec = await startScreencastWebm(session, outputWebm)
  let report
  let screencastError = null
  try {
    // Warm chats then leave while casting — must stay on this session.
    await session.eval(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.openChatsSurface)return{error:'no_probe'};return p.openChatsSurface()})()`,
    )
    await sleep(800)
    report = await session.eval(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.measureHomeReturnGrid)return{error:'no_probe'};return p.measureHomeReturnGrid()})()`,
    )
    await sleep(500)
  } finally {
    try {
      await rec.stop()
    } catch (e) {
      screencastError = e
      console.warn('[home-return-grid] screencast stop', e?.message || e)
    }
    try {
      session.close()
    } catch {
      /* ignore */
    }
  }
  if (screencastError) throw screencastError
  return { report, outputWebm, session, rec }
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
    console.log('[home-return-grid] purge', purged)
  }

  const chunk = 25
  for (let done = 0; done < opts.count; done += chunk) {
    const n = Math.min(chunk, opts.count - done)
    const target = done + n
    const seeded = evalHost(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.seedCatalog)return{error:'no_probe'};return p.seedCatalog(${target})})()`,
      120_000,
    )
    console.log('[home-return-grid] seed chunk', seeded)
    if (seeded?.error) process.exit(1)
  }

  // Do not call emu-cdp ready again here: emu:up / --skip-ready already did once;
  // a second ready can stall the WebView main thread (android-webview-cdp).

  const runMeasure = async () => {
    if (opts.record) {
      const { report: r, outputWebm } = await recordReturnHop()
      writePreviewPage('videos/00-overview.webm')
      console.log('[home-return-grid] video', outputWebm)
      console.log(
        '[home-return-grid] preview',
        pathToFileURL(join(stagingPreview, 'index.html')).href,
      )
      return r
    }
    return evalHost(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.measureHomeReturnGrid)return{error:'no_probe'};return p.measureHomeReturnGrid()})()`,
      120_000,
    )
  }

  runMeasure()
    .then((report) => {
      const slim = report
        ? {
            ok: report.ok,
            error: report.error,
            motionMs: report.motionMs,
            firstIconWhileExitingMs: report.firstIconWhileExitingMs,
            exitEndedMs: report.exitEndedMs,
            gridReadyDuringExit: report.gridReadyDuringExit,
            preparingStayedInert: report.preparingStayedInert,
            sampleCount: Array.isArray(report.samples)
              ? report.samples.length
              : 0,
          }
        : null
      console.log(JSON.stringify(slim, null, 2))
      if (report?.error === 'no_probe') {
        console.error(
          '[home-return-grid] measureHomeReturnGrid missing — rebuild/sync Android assets',
        )
        process.exit(1)
      }
      if (!report?.ok) {
        console.error('[home-return-grid] FAIL', report?.error)
        process.exit(1)
      }
      if (opts.record) {
        const opened = openLocalPreview(
          join(stagingPreview, 'index.html'),
          join(stagingPreview, 'videos', '00-overview.webm'),
        )
        console.log('[home-return-grid] opened', opened)
      }
      console.log('[home-return-grid] ok')
    })
    .catch((e) => {
      console.error(e)
      process.exit(1)
    })
}

main()
