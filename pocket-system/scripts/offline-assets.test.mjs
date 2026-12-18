import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { getActiveAssetKitCatalog } from '../src/lib/assetKits/active.ts'
import { ensureWorkspaceAssetModule } from '../src/lib/assetKits/ensure.ts'
import { hydrateLocalReferences } from '../src/lib/assetKits/local.ts'
import { compactExternalAssetKitFiles, formatAssetKitStub } from '../src/lib/assetKits/stub.ts'
import { assembleAppHtml, getAssembleWorkspaceJs } from '../src/lib/runtime/assembleWorkspace.mjs'
import { core, coreBody, verify } from './asset-plugins.mjs'
import { materialize } from './materialize-samples.mjs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const blank = () => ({ 'index.html': '<body><script src="./main.js"></script></body>', 'main.js': 'window.done=true' })

test('offline module creation, save and reopen with exactly the installed inventory', async t => {
  const catalog = await getActiveAssetKitCatalog()
  const installed = JSON.parse(read('src/lib/assetKits/installed.json'))
  const plugins = JSON.parse(read('asset-plugins/catalog.json'))
  assert.equal(plugins.length, 15)
  assert.deepEqual(catalog.modules.map(m => m.id).sort(), [...Object.keys(core), ...installed.map(m => m.id)].sort())
  const baseURI = 'https://local.invalid/'
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.origin, 'https://local.invalid')
    assert.match(url.pathname, /^\/asset-plugins\/[a-f0-9]{64}\.txt$/)
    return { ok: true, text: () => read('public' + url.pathname) }
  })
  globalThis.document = { baseURI }
  t.after(() => { delete globalThis.document })
  for (const meta of catalog.modules) {
    const files = blank()
    const result = await ensureWorkspaceAssetModule(files, meta.id, { preferCloud: true })
    assert.equal(result.written, true)
    assert.equal(result.previousBody, null)
    assert.equal(result.previousHtml, blank()['index.html'])
    assert.equal(result.htmlPatched, true)
    verify(meta, compactExternalAssetKitFiles(files)[meta.workspacePath])
    assert.equal((await ensureWorkspaceAssetModule(files, meta.id)).written, false)
    assert.ok(files['index.html'].indexOf(meta.workspacePath) < files['index.html'].indexOf('main.js'))
    if (!Object.hasOwn(core, meta.id)) continue
    const app = { files: { [meta.workspacePath]: formatAssetKitStub(meta) } }
    const restored = await hydrateLocalReferences(app)
    assert.notEqual(app, restored)
    verify(meta, restored.files[meta.workspacePath])
  }
  for (const meta of plugins) {
    if (installed.some(m => m.id === meta.id)) continue
    const files = blank()
    await assert.rejects(ensureWorkspaceAssetModule(files, meta.id), /未知/)
    assert.deepEqual(files, blank())
  }
})

test('saved scripts take priority in both preview and projected guest', () => {
  const guest = runInNewContext(getAssembleWorkspaceJs() + '\nassembleAppHtml')
  const definitions = {
    'lib/starterAssets.js': coreBody('textures-core'),
    'lib/cc0Pbr.js': 'window.PocketWebGLCc0Pbr = {}',
    'lib/thirdParty.js': 'window.thirdParty = true',
  }
  for (const [path, script] of Object.entries(definitions)) {
    const files = blank()
    files[path] = script + '\nwindow.savedAsset = 42'
    files['index.html'] = '<script src="./' + path + '"></script>' + files['index.html']
    for (const assemble of [assembleAppHtml, guest]) {
      const html = assemble(compactExternalAssetKitFiles(files), 'index.html')
      assert.match(html, /window.savedAsset = 42/)
      assert.doesNotMatch(html, /asset-kits\/modules/)
    }
  }
})

test('every bundled sample assembles with verified files offline', () => {
  const rows = JSON.parse(read('vendor/sepzok-samples/catalog.json')).apps.filter(m => m.file)
  const recipes = rows.filter(row => row.file.endsWith('.recipe.json'))
  assert.equal(rows.length, 101)
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length)
  assert.ok(rows.some(row => row.id === 'hello-official'))
  for (const row of rows) {
    const item = JSON.parse(materialize(row))
    if (item.format === 'sepzok-skin') {
      assert.ok(item.skin)
      continue
    }
    const files = item.app.files
    assert.ok(files[item.app.entry], row.id + ' missing entry')
    assert.ok(Object.values(files).every(body => typeof body === 'string'), row.id)
    if (!recipes.includes(row)) continue
    assert.ok(files['lib/three.min.js'])
    for (const [, name] of files['index.html'].matchAll(/<script[^>]* src="\.\/([^"]+)"/g)) {
      assert.ok(files[name], row.id + ' missing ' + name)
    }
  }
})
