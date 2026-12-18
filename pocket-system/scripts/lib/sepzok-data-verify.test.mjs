import assert from 'node:assert/strict'
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { createEmptyAppAtRoot } from './sepzok-data-app-create.mjs'
import {
  parseVerifyCliArgs,
  runSyntaxGate,
  verifyAppAtRoot,
  installChromeGateRunners,
  uninstallChromeGateRunners,
} from './sepzok-data-verify.mjs'
import { runPreviewCheck, setPreviewCheckRunner } from '../../src/lib/agent/previewCheck.ts'

const dirs = []

afterEach(() => {
  uninstallChromeGateRunners()
  setPreviewCheckRunner(null)
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-verify-'))
  dirs.push(dir)
  return dir
}

describe('parseVerifyCliArgs', () => {
  it('requires --app', () => {
    const r = parseVerifyCliArgs([])
    assert.equal(r.ok, false)
  })

  it('parses app and only', () => {
    const r = parseVerifyCliArgs(['--app', 'abc', '--only=syntax'])
    assert.equal(r.ok, true)
    assert.equal(r.appId, 'abc')
    assert.equal(r.only, 'syntax')
  })

  it('parses --require-tests', () => {
    const r = parseVerifyCliArgs(['--app', 'abc', '--require-tests'])
    assert.equal(r.ok, true)
    assert.equal(r.requireTests, true)
  })
})

describe('runSyntaxGate', () => {
  it('fails on bad JS', () => {
    const r = runSyntaxGate({
      'index.html': '<!doctype html><script src="./main.js"></script>',
      'main.js': 'const x = ;\n',
    })
    assert.equal(r.ok, false)
    assert.ok(r.errors.length > 0)
  })

  it('passes empty starter-like files', () => {
    const r = runSyntaxGate({
      'index.html':
        '<!doctype html><html><body><main id="app"></main><script src="./main.js"></script></body></html>',
      'main.js': "document.getElementById('app');\n",
      'styles.css': 'body{margin:0}',
    })
    assert.equal(r.ok, true)
  })
})

describe('verifyAppAtRoot unsupported contract', () => {
  it('must not treat Node unsupported preview as pass when runner missing', async () => {
    // Without Chrome runner, runPreviewCheck returns unsupported.
    // verifyAppAtRoot installs the Chrome runner; simulate a broken install
    // by clearing it mid-flight via a custom path: call runPreviewCheck alone.
    const result = await runPreviewCheck({
      files: { 'index.html': '<!doctype html><title>t</title>' },
      entry: 'index.html',
      waitMs: 50,
    })
    assert.equal(result.unsupported, true)
    assert.equal(result.ok, false)
  })

  it('installChromeGateRunners prevents unsupported from Node document gap', async () => {
    installChromeGateRunners()
    const result = await runPreviewCheck({
      files: {
        'index.html':
          '<!doctype html><html><body><main id="app">ok</main><script src="./main.js"></script></body></html>',
        'main.js': "document.getElementById('app');\n",
      },
      entry: 'index.html',
      waitMs: 400,
    })
    assert.notEqual(result.unsupported, true, JSON.stringify(result))
    assert.equal(result.ok, true, JSON.stringify(result))
  })
})

describe('verifyAppAtRoot', () => {
  it('reports tests skipped when no tests/ and syntax-only green path', async () => {
    const root = tmp()
    const created = createEmptyAppAtRoot(root, { name: '验证跳过测试' })
    // Empty starter uses type=module which classic gate may flag — rewrite to classic.
    const filesDir = join(root, 'apps', created.id, 'files')
    writeFileSync(
      join(filesDir, 'index.html'),
      `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>验证跳过测试</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main id="app"><h1>验证跳过测试</h1><button type="button" id="btn">点</button></main>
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

    const syntaxOnly = await verifyAppAtRoot({
      root,
      appId: created.id,
      only: 'syntax',
    })
    assert.equal(syntaxOnly.ok, true, JSON.stringify(syntaxOnly))
    assert.equal(syntaxOnly.syntax.ok, true)

    const full = await verifyAppAtRoot({
      root,
      appId: created.id,
      only: 'all',
    })
    assert.equal(full.tests, 'skipped', JSON.stringify(full))
    assert.equal(full.ok, true, JSON.stringify(full))
    assert.equal(full.preview?.ok, true, JSON.stringify(full.preview))

    const required = await verifyAppAtRoot({
      root,
      appId: created.id,
      only: 'test',
      requireTests: true,
    })
    assert.equal(required.ok, false, JSON.stringify(required))
    assert.equal(required.requireTests, true)
    assert.equal(
      /** @type {{ status?: string }} */ (required.tests)?.status,
      'failed',
    )
  })

  it('fails verify on broken JS via syntax', async () => {
    const root = tmp()
    const created = createEmptyAppAtRoot(root, { name: '坏语法' })
    const filesDir = join(root, 'apps', created.id, 'files')
    writeFileSync(join(filesDir, 'main.js'), 'const x = ;\n')
    const report = await verifyAppAtRoot({
      root,
      appId: created.id,
      only: 'syntax',
    })
    assert.equal(report.ok, false)
    assert.equal(report.syntax.ok, false)
    assert.ok(report.syntax.errors.length > 0)
  })

  it('fails meta when icon stripped; fails when quickActions lack consume', async () => {
    const root = tmp()
    const created = createEmptyAppAtRoot(root, { name: '缺图标' })
    const appDir = join(root, 'apps', created.id)
    const metaPath = join(appDir, 'meta.json')
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
    delete meta.icon
    writeFileSync(metaPath, `${JSON.stringify(meta)}\n`)
    const noIcon = await verifyAppAtRoot({
      root,
      appId: created.id,
      only: 'meta',
    })
    assert.equal(noIcon.ok, false)
    assert.equal(noIcon.meta.ok, false)

    meta.icon = {
      kind: 'catalog',
      id: 'music',
      color: '#eee',
      background: '#111',
    }
    meta.quickActions = [{ id: 'play', label: '播放' }]
    writeFileSync(metaPath, `${JSON.stringify(meta)}\n`)
    writeFileSync(join(appDir, 'files', 'main.js'), 'var x = 1\n')
    const noConsume = await verifyAppAtRoot({
      root,
      appId: created.id,
      only: 'meta',
    })
    assert.equal(noConsume.ok, false)
    assert.ok(noConsume.meta.errors.some((e) => /consume/.test(e)))
  })
})
