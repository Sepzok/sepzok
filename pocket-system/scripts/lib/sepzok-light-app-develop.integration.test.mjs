/**
 * Disk kit path: create → write tests/ui.js → version commit → verify --require-tests.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { createEmptyAppAtRoot } from './sepzok-data-app-create.mjs'
import {
  commitVersionAtRoot,
  listVersionsAtRoot,
} from './sepzok-data-app-versions.mjs'
import { verifyAppAtRoot } from './sepzok-data-verify.mjs'

const dirs = []

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-kit-int-'))
  dirs.push(dir)
  return dir
}

function writeRunnableShell(filesDir, title) {
  writeFileSync(
    join(filesDir, 'index.html'),
    `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${title}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main id="app"><h1>${title}</h1><button type="button" id="btn">点一下</button></main>
  <script src="./main.js"></script>
</body>
</html>
`,
  )
  writeFileSync(
    join(filesDir, 'styles.css'),
    'body{margin:0;font-family:system-ui;background:#f6f7f9;color:#111}main{padding:24px}button{min-height:44px}',
  )
  writeFileSync(
    join(filesDir, 'main.js'),
    "var btn = document.getElementById('btn');\nif (btn) btn.onclick = function () { btn.textContent = '已点'; };\n",
  )
}

describe('disk kit create → version → verify require-tests', () => {
  it('greens with tests/ui.js and reds without', async () => {
    const root = tmp()
    const created = createEmptyAppAtRoot(root, { name: '集成测' })
    const appDir = join(root, 'apps', created.id)
    const filesDir = join(appDir, 'files')
    writeRunnableShell(filesDir, '集成测')

    writeFileSync(
      join(appDir, 'meta.json'),
      `${JSON.stringify({
        name: '集成测',
        icon: {
          kind: 'catalog',
          id: 'music',
          color: '#eee',
          background: '#111',
        },
      })}\n`,
    )

    const missing = await verifyAppAtRoot({
      root,
      appId: created.id,
      only: 'test',
      requireTests: true,
    })
    assert.equal(missing.ok, false, JSON.stringify(missing))

    mkdirSync(join(filesDir, 'tests'), { recursive: true })
    writeFileSync(
      join(filesDir, 'tests', 'ui.js'),
      `pocketTest.run(async function () {
  pocketTest.expectText('h1', '集成测');
  pocketTest.click('#btn');
  pocketTest.expectText('#btn', '已点');
});
`,
    )

    const committed = await commitVersionAtRoot({
      root,
      appId: created.id,
      label: 'first',
    })
    assert.equal(committed.ok, true)
    assert.ok(committed.version)

    const versions = await listVersionsAtRoot({ root, appId: created.id })
    assert.equal(versions.ok, true)
    assert.ok(versions.versions.length >= 1)

    const ok = await verifyAppAtRoot({
      root,
      appId: created.id,
      only: 'all',
      requireTests: true,
    })
    assert.equal(ok.ok, true, JSON.stringify(ok))
    assert.notEqual(ok.tests, 'skipped')
  })
})
