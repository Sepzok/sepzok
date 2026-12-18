#!/usr/bin/env node
/**
 * Device harness: seed ~280 apps, open a chat row, assert the studio body
 * lays out under is-entering before the enter sheet ends.
 *
 *   npm run emu:studio-enter
 *   npm run emu:studio-enter -- --count 280 --record
 *   npm run emu:studio-enter -- --skip-ready
 *
 * Requires official package on emulator (npm run emu:up / emu:install).
 * --record writes CDP screencast to tnd/staging/studio-enter/preview/.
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
const stagingPreview = join(root, 'tnd/staging/studio-enter/preview')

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
        `Usage: node scripts/studio-enter-perf.mjs [--count N] [--purge] [--skip-ready] [--record]`,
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
  <title>打开对话 · 进入动画里铺正文</title>
  <style>
    body { font: 16px/1.45 system-ui, sans-serif; margin: 1.5rem; max-width: 42rem; color: #18202a; }
    h1 { font-size: 1.25rem; }
    video { width: 100%; max-width: 360px; background: #111; border-radius: 12px; }
    .meta { color: #5b6570; font-size: 0.9rem; }
  </style>
</head>
<body>
  <h1>打开对话 · boot 进场、正文跟进</h1>
  <p class="meta">约 280+ 轻应用 · 正式包模拟器 · 对话列表打开创作时 boot 在 is-entering 下排好，正文在进场预算内挂上（空闲停车释放正文，避免真机 OOM）</p>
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
async function recordStudioEnter() {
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
    report = await session.eval(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.measureStudioEnter)return{error:'no_probe'};return p.measureStudioEnter()})()`,
    )
    await sleep(500)
  } finally {
    try {
      await rec.stop()
    } catch (e) {
      screencastError = e
      console.warn('[studio-enter] screencast stop', e?.message || e)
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
    console.log('[studio-enter] purge', purged)
  }

  const chunk = 25
  for (let done = 0; done < opts.count; done += chunk) {
    const n = Math.min(chunk, opts.count - done)
    const target = done + n
    const seeded = evalHost(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.seedCatalog)return{error:'no_probe'};return p.seedCatalog(${target})})()`,
      120_000,
    )
    console.log('[studio-enter] seed chunk', seeded)
    if (seeded?.error) process.exit(1)
  }

  // Do not call emu-cdp ready again here: emu:up / --skip-ready already did once;
  // a second ready can stall the WebView main thread (android-webview-cdp).

  const runMeasure = async () => {
    if (opts.record) {
      const { report: r, outputWebm } = await recordStudioEnter()
      writePreviewPage('videos/00-overview.webm')
      console.log('[studio-enter] video', outputWebm)
      console.log(
        '[studio-enter] preview',
        pathToFileURL(join(stagingPreview, 'index.html')).href,
      )
      return r
    }
    return evalHost(
      `(async()=>{const p=window.__sepzokHostProbe;if(!p?.measureStudioEnter)return{error:'no_probe'};return p.measureStudioEnter()})()`,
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
            firstChromeWhileEnteringMs: report.firstChromeWhileEnteringMs,
            firstBodyMs: report.firstBodyMs,
            enterEndedMs: report.enterEndedMs,
            chromeReadyDuringEnter: report.chromeReadyDuringEnter,
            bodyReadyWithinSlide: report.bodyReadyWithinSlide,
            preparingStayedInert: report.preparingStayedInert,
            sampleCount: Array.isArray(report.samples)
              ? report.samples.length
              : 0,
          }
        : null
      console.log(JSON.stringify(slim, null, 2))
      if (report?.error === 'no_probe') {
        console.error(
          '[studio-enter] measureStudioEnter missing — rebuild/sync Android assets',
        )
        process.exit(1)
      }
      if (!report?.ok) {
        console.error('[studio-enter] FAIL', report?.error)
        process.exit(1)
      }
      if (opts.record) {
        const opened = openLocalPreview(
          join(stagingPreview, 'index.html'),
          join(stagingPreview, 'videos', '00-overview.webm'),
        )
        console.log('[studio-enter] opened', opened)
      }
      console.log('[studio-enter] ok')
    })
    .catch((e) => {
      console.error(e)
      process.exit(1)
    })
}

main()
