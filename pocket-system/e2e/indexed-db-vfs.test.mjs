// From pocket-system, with dependencies installed in this directory and e2e:
// node --test e2e/indexed-db-vfs.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { build } from 'vite'

test('static browser files survive reload, serialize commits across tabs and isolate origins', async t => {
  const output = await build({
    configFile: false, logLevel: 'error', publicDir: false,
    build: {
      write: false, minify: false,
      lib: {
        entry: fileURLToPath(new URL('../src/lib/durableStore/indexedDbVfs.ts', import.meta.url)),
        formats: ['iife'], name: 'files',
      },
    },
  })
  const bundle = output.flatMap(result => result.output).find(file => file.type === 'chunk').code
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const context = await browser.newContext()
  await context.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  const errors = []
  async function open(origin = 'https://example.test') {
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(origin)
    await connect(page)
    return page
  }
  async function connect(page) {
    await page.addScriptTag({ content: bundle })
    await page.evaluate(async () => {
      window.vfs = await files.openIndexedDbVfs()
      window.write = (name, text) => vfs.writeBytes(name, new TextEncoder().encode(text))
      window.read = async name => {
        const value = await vfs.readBytes(name)
        return value && new TextDecoder().decode(value)
      }
    })
  }
  const [first, second] = await Promise.all([open(), open()])
  const head = 'apps/test/db/meta.json'
  for (const next of ['one', 'two']) {
    const pages = [first, second]
    const prior = await first.evaluate(name => read(name), head)
    const results = await Promise.all(pages.map((page, i) => page.evaluate(async ({ i, head, prior, next }) => {
      const temp = head + '.tmp-' + i
      await write(temp, next + '-' + i)
      return vfs.commitHead(temp, head, prior)
    }, { i, head, prior, next })))
    assert.equal(results.filter(Boolean).length, 1)
    const winner = results.indexOf(true)
    for (const page of pages) {
      assert.equal(await page.evaluate(name => read(name), head), next + '-' + winner)
      assert.equal(await page.evaluate(name => read(name), head + '.tmp-' + winner), null)
      const loser = 1 - winner
      assert.equal(await page.evaluate(name => read(name), head + '.tmp-' + loser), next + '-' + loser)
    }
  }
  await assert.rejects(first.evaluate(async name => vfs.commitHead('missing', name, await read(name)), head), /Missing source/)
  const before = await first.evaluate(name => read(name), head)
  assert.match(before, /^two-[01]$/)
  await first.evaluate(async () => {
    await write('apps/test/meta.json', JSON.stringify({ name: 'test', messages: ['skip'], files: { a: true } }))
    const bytes = new Uint8Array(1048579)
    bytes[1] = 44
    bytes[1048577] = 99
    await vfs.writeBytes('apps/test/parts/photo', bytes.subarray(1, 1048578))
    await vfs.mkdir('apps/test/empty/nested')
    await write('apps/test2/keep', 'unrelated')
    await write('backup/old', 'old')
    await vfs.rename('apps/test', 'backup')
  })
  await second.reload()
  await connect(second)
  assert.equal(await second.evaluate(() => read('backup/db/meta.json')), before)
  assert.equal(await second.evaluate(() => read('backup/old')), null)
  assert.deepEqual(await second.evaluate(() => vfs.list('backup')), ['db', 'empty', 'meta.json', 'parts'])
  assert.deepEqual(await second.evaluate(() => vfs.list('backup/empty')), ['nested'])
  assert.deepEqual(await second.evaluate(async () => {
    const data = await vfs.readBytes('backup/parts/photo')
    return [data.length, data[0], data[data.length - 1]]
  }), [1048577, 44, 99])
  await assert.rejects(second.evaluate(() => vfs.rename('backup', 'backup/a')), /Overlapping/)
  await assert.rejects(second.evaluate(() => vfs.mkdir('backup/meta.json/a/b')), /file occupies/)
  assert.equal(await second.evaluate(() => vfs.exists('backup/meta.json/a')), false)
  await assert.rejects(second.evaluate(() => vfs.rmrf('backup/../apps')), /invalid durable path/)
  assert.deepEqual(await (await open('https://other.test')).evaluate(() => vfs.list('')), [])
  await second.evaluate(() => vfs.rename('backup', 'apps/restored'))
  assert.deepEqual(await first.evaluate(() => vfs.listAppMetas()), [{ id: 'restored', name: 'test' }])
  await first.evaluate(async () => {
    await write('apps/restored/meta.json', 'new')
    await write('apps/restored/latest', 'updated')
    await vfs.rename('apps/restored/latest', 'apps/restored/meta.json')
    await vfs.delete('apps/restored/parts/photo')
  })
  assert.equal(await second.evaluate(() => read('apps/restored/meta.json')), 'updated')
  assert.equal(await second.evaluate(() => read('apps/restored/parts/photo')), null)
  await second.evaluate(() => vfs.rmrf('apps/restored'))
  assert.deepEqual(await first.evaluate(() => vfs.list('apps')), ['test2'])
  assert.equal(await first.evaluate(() => read('apps/test2/keep')), 'unrelated')
  assert.deepEqual(errors, [])
})
