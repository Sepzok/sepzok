#!/usr/bin/env node
/**
 * Startup time measurement. Measure only: no thresholds, not wired into lint.
 *
 * For each target: build the SPA, serve the output statically, then take cold
 * samples (fresh browser context each time) measuring from navigation start to
 * the first render of the home-env-volume element.
 *
 *   node scripts/measure-startup.mjs [--samples N] [--targets kernel,android-oss-sideload,android-oss-x-sideload] [--json path]
 */
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { cpus, arch, platform } from 'node:os'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { kernelBootEnv } from './check-kernel-boot.mjs'
import { summarize } from './lib/startup-budget.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const viteBin = join(root, 'node_modules/vite/bin/vite.js')
const startupRoot = join(root, 'dist-startup')
const logDir = join(startupRoot, 'logs')
const HOME_SELECTOR = '[data-testid="home-env-volume"]'
const CHANNEL_TARGETS = ['android-oss-sideload', 'android-oss-x-sideload']
const ALL_TARGETS = ['kernel', ...CHANNEL_TARGETS]
const SAMPLE_TIMEOUT_MS = 30000

/** Channel build env: drop every VITE_* slot except the channel id, and drop the assembly root. */
export function channelBootEnv(channel, base = process.env) {
  const env = { ...base, VITE_CHANNEL_ID: channel }
  for (const key of Object.keys(env)) {
    if (key.startsWith('VITE_') && key !== 'VITE_CHANNEL_ID') delete env[key]
  }
  delete env.SEPZOK_ASSEMBLY_ROOT
  return env
}

function parseArgs(argv) {
  const opts = { samples: 7, targets: ALL_TARGETS, json: null }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${arg} needs a value`)
      return v
    }
    if (arg === '--samples') {
      const n = Number(next())
      if (!Number.isInteger(n) || n < 1) throw new Error('--samples must be a positive integer')
      opts.samples = n
    } else if (arg === '--targets') {
      const list = next().split(',').map((s) => s.trim()).filter(Boolean)
      for (const t of list) {
        if (!ALL_TARGETS.includes(t)) throw new Error(`unknown target: ${t}`)
      }
      if (list.length === 0) throw new Error('--targets is empty')
      opts.targets = list
    } else if (arg === '--json') {
      opts.json = next()
    } else {
      throw new Error(`unknown argument: ${arg}`)
    }
  }
  return opts
}

function buildTarget(target) {
  const outDir = join(startupRoot, target)
  const env = target === 'kernel' ? kernelBootEnv() : channelBootEnv(target)
  mkdirSync(logDir, { recursive: true })
  const logPath = join(logDir, `${target}.log`)
  const logFd = openSync(logPath, 'w')
  let status
  try {
    const r = spawnSync(
      process.execPath,
      [viteBin, 'build', '--mode', 'android', '--outDir', outDir, '--emptyOutDir'],
      { cwd: root, env, stdio: ['ignore', logFd, logFd] },
    )
    status = r.status
  } finally {
    closeSync(logFd)
  }
  if (status !== 0) {
    throw new Error(`build failed (exit ${status}), log: ${logPath}`)
  }
  if (!existsSync(join(outDir, 'index.html'))) {
    throw new Error(`build produced no index.html in ${outDir}`)
  }
  return outDir
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

async function serveStatic(outDir) {
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    const file = resolve(outDir, rel || 'index.html')
    const rooted = file === outDir || file.startsWith(`${outDir}${sep}`)
    if (!rooted || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404)
      res.end('not found')
      return
    }
    res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise((resolveClose) => server.close(resolveClose)),
  }
}

/** Init script: record performance.now() the moment the home element first appears. */
const initScript = (selector) => {
  const check = () => {
    if (window.__startupMs !== undefined) return
    if (document.querySelector(selector)) {
      window.__startupMs = performance.now()
      observer.disconnect()
    }
  }
  const observer = new MutationObserver(check)
  observer.observe(document, { childList: true, subtree: true })
  check()
}

async function takeSample(browser, url) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.addInitScript(initScript, HOME_SELECTOR)
    await page.goto(url, { waitUntil: 'commit' })
    await page.waitForFunction(() => window.__startupMs !== undefined, null, { timeout: SAMPLE_TIMEOUT_MS })
    const ms = await page.evaluate(() => window.__startupMs)
    if (typeof ms !== 'number' || !Number.isFinite(ms)) {
      throw new Error(`bad startup value: ${String(ms)}`)
    }
    return ms
  } finally {
    await context.close()
  }
}

function machineInfo() {
  const cpuList = cpus()
  return {
    platform: platform(),
    arch: arch(),
    cpuModel: cpuList[0]?.model ?? 'unknown',
    cpus: cpuList.length,
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const { chromium } = createRequire(join(root, 'e2e/package.json'))('playwright')
  rmDistStartup()

  /** @type {import('playwright').Browser | undefined} */
  let browser
  /** @type {Record<string, { samples: number[], summary: ReturnType<typeof summarize> }>} */
  const results = {}
  let failed = false
  let stage = 'launch browser'
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    for (const target of opts.targets) {
      stage = `${target}: build`
      const outDir = buildTarget(target)
      stage = `${target}: serve`
      const server = await serveStatic(outDir)
      try {
        stage = `${target}: warmup`
        await takeSample(browser, server.url)
        const samples = []
        for (let i = 0; i < opts.samples; i++) {
          stage = `${target}: sample ${i + 1}/${opts.samples}`
          samples.push(await takeSample(browser, server.url))
        }
        const summary = summarize(samples)
        results[target] = { samples: samples.map((v) => Math.round(v * 10) / 10), summary }
        console.log(
          `${target.padEnd(14)}n=${summary.n}  min=${summary.min}ms median=${summary.median}ms p90=${summary.p90}ms max=${summary.max}ms`,
        )
        console.log(`  samples: ${results[target].samples.map((v) => `${v}`).join(' ')}`)
      } finally {
        await server.close()
      }
    }
  } catch (err) {
    failed = true
    console.error(`measure-startup failed at ${stage}: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    await browser?.close()
  }

  if (failed) {
    process.exitCode = 1
    return
  }
  if (opts.json) {
    const payload = {
      machine: machineInfo(),
      samples: opts.samples,
      targets: results,
    }
    writeFileSync(resolve(opts.json), `${JSON.stringify(payload, null, 2)}\n`)
    console.log(`wrote ${opts.json}`)
  }
}

function rmDistStartup() {
  // Fresh output per run; the directory is gitignored.
  rmSync(startupRoot, { recursive: true, force: true })
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])
if (isMain) {
  await main()
}
