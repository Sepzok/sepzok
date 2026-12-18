#!/usr/bin/env node
/**
 * Layout lock: .app-shell without has-bottom-nav must give main a non-zero
 * height when the page body is position:absolute (settings launcher).
 * Old `auto 1fr` + dropped :has() fix collapsed main to 0 on WebView Chrome 97.
 */
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const e2ePkg = join(
  dirname(fileURLToPath(import.meta.url)),
  '../e2e/package.json',
)
const require = createRequire(e2ePkg)
const { chromium } = require(
  join(dirname(e2ePkg), 'node_modules/playwright'),
)

const CSS = `
html, body { margin: 0; height: 100%; }
.app-shell {
  position: relative;
  min-height: 100vh;
  max-height: 100vh;
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  overflow: hidden;
}
.app-shell.has-bottom-nav {
  grid-template-rows: minmax(0, 1fr) auto;
}
.app-shell > main {
  position: relative;
  min-height: 0;
  overflow: auto;
}
.host-launcher-app {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.settings-groups { min-height: 200px; }
.bottom-tab-bar-slot[hidden] { display: none !important; }
.dock { height: 56px; }
`

const BUG_CSS = CSS.replace(
  'grid-template-rows: minmax(0, 1fr);',
  'grid-template-rows: auto 1fr;',
)

function pageHtml(css) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head>
<body>
<div class="app-shell" id="shell">
  <main id="main">
    <div class="host-launcher-app" id="launcher">
      <div class="settings-groups" id="groups">偏好 · 服务与数据 · 支持</div>
    </div>
  </main>
  <div class="bottom-tab-bar-slot" hidden><div class="dock">dock</div></div>
</div>
</body></html>`
}

async function measure(browser, css) {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(pageHtml(css))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const { port } = server.address()
  const page = await browser.newPage({ viewport: { width: 393, height: 851 } })
  await page.goto(`http://127.0.0.1:${port}/`)
  const sample = await page.evaluate(() => {
    const shell = document.getElementById('shell')
    const main = document.getElementById('main')
    const launcher = document.getElementById('launcher')
    return {
      rows: getComputedStyle(shell).gridTemplateRows,
      mainH: Math.round(main.getBoundingClientRect().height),
      launcherH: Math.round(launcher.getBoundingClientRect().height),
    }
  })
  await page.close()
  server.close()
  return sample
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const fixed = await measure(browser, CSS)
  const buggy = await measure(browser, BUG_CSS)
  if (!(fixed.mainH >= 400 && fixed.launcherH >= 400)) {
    console.error('FAIL fixed shell collapsed', fixed)
    process.exit(1)
  }
  if (!(buggy.mainH === 0 && buggy.launcherH === 0)) {
    console.error('FAIL expected buggy auto 1fr to collapse', buggy)
    process.exit(1)
  }
  if (!/minmax\(0px,\s*1fr\)|minmax\(0,\s*1fr\)|851px/.test(fixed.rows) && fixed.mainH < 400) {
    console.error('FAIL unexpected fixed rows', fixed)
    process.exit(1)
  }
  console.log(
    JSON.stringify({
      ok: true,
      fixed,
      buggy,
      note: 'minmax(0,1fr) keeps settings main painted; auto 1fr collapses absolute body',
    }),
  )
} finally {
  await browser.close()
}
