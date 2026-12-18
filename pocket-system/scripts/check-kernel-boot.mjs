#!/usr/bin/env node
/**
 * Kernel-only build check. Not a shipping channel.
 * Builds the SPA with an empty channel-plugin list and opens the home page.
 */
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const outDir = join(root, 'dist-kernel')
const viteBin = join(root, 'node_modules/vite/bin/vite.js')

/** Drop every Vite slot except the kernel flag, then start from that environment. */
export function kernelBootEnv(base = process.env) {
  const env = { ...base, VITE_KERNEL_BOOT: '1' }
  for (const key of Object.keys(env)) {
    if (key.startsWith('VITE_') && key !== 'VITE_KERNEL_BOOT') delete env[key]
  }
  return env
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])
if (isMain) {
  await boot()
}

async function boot() {
const env = kernelBootEnv()

const build = spawnSync(
  process.execPath,
  [viteBin, 'build', '--mode', 'android', '--outDir', 'dist-kernel', '--emptyOutDir'],
  { cwd: root, env, stdio: 'inherit' },
)
if (build.status !== 0) {
  process.exit(build.status ?? 1)
}

const indexHtml = join(outDir, 'index.html')
if (!existsSync(indexHtml)) {
  console.error('kernel boot: dist-kernel/index.html is missing')
  process.exit(1)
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

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const address = server.address()
const port = typeof address === 'object' && address ? address.port : 0
const require = createRequire(join(root, 'e2e/package.json'))
const { chromium } = require('playwright')

/** @type {import('playwright').Browser | undefined} */
let browser
  const pageErrors = []
  const consoleLines = []
  try {
    try {
      browser = await chromium.launch({ channel: 'chrome', headless: true })
    } catch {
      browser = await chromium.launch({ headless: true })
    }
    const page = await browser.newPage()
    page.on('pageerror', (err) => pageErrors.push(err instanceof Error ? err.message : String(err)))
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') {
        consoleLines.push(`${msg.type()}: ${msg.text()}`)
      }
    })
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('[data-testid="home-env-volume"]', { state: 'visible', timeout: 20000 })
  } catch (err) {
    console.error(err instanceof Error ? err.message : err)
    if (pageErrors.length) console.error(pageErrors.join('\n'))
    if (consoleLines.length) console.error(consoleLines.slice(0, 40).join('\n'))
    if (browser) {
      const pages = browser.contexts()[0]?.pages() ?? []
      const page = pages[0]
      if (page) {
        const text = await page.locator('body').innerText().catch(() => '')
        console.error(text.slice(0, 1500))
      }
    }
    process.exitCode = 1
  } finally {
  if (pageErrors.length) {
    console.error(pageErrors.join('\n'))
    process.exitCode = 1
  }
  await browser?.close()
  await new Promise((resolve) => server.close(resolve))
}
if (process.exitCode) process.exit(process.exitCode)
console.log('kernel boot reached the home page')
}
