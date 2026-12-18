import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { parsePackage, packageToApp } from '../src/lib/exportImport.ts'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [360, 768]) {
    for (const slug of ['sepzok-ledger', 'journal-sticker', 'english-practice']) {
      const raw = readFileSync(new URL('../vendor/sepzok-samples/' + slug + '.sepzok.json', import.meta.url), 'utf8')
      const { files, requestedCapabilities, presetId } = packageToApp(parsePackage(raw))
      assert.equal(presetId, slug)
      assert.ok(requestedCapabilities.some(c => c.connectionId === 'sepzok-llm'))
      const page = await browser.newPage({ viewport: { width, height: 760 } })
      page.setDefaultTimeout(3000)
      const errors = []
      page.on('pageerror', e => errors.push(String(e)))
      await page.route('**/*', route => {
        const file = new URL(route.request().url()).pathname.slice(1)
        if (!files[file]) return route.abort()
        const contentType = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html'
        return route.fulfill({ body: files[file], contentType: contentType + '; charset=utf-8' })
      })
      await page.goto('https://localhost/index.html')
      assert.deepEqual(errors, [])
      const ledger = slug === 'sepzok-ledger'
      const journal = slug === 'journal-sticker'
      const compose = async () => {
        if (ledger) {
          await page.click('#btn-add')
          await page.fill('#amount', '42')
          await page.fill('#note', 'private note')
        } else {
          if (journal) await page.click('#btn-compose')
          await page.fill('#entry', 'I go yesterday')
        }
      }
      await compose()
      await page.click(ledger || journal ? '#btn-save' : '#save')
      await page.reload()
      assert.ok((await page.textContent('body')).includes(ledger ? 'private note' : 'I go yesterday'))
      await page.evaluate(() => {
        window.calls = []
        window.sepzok = { ai: { chat: async input => {
          window.calls.push(input)
          if (window.calls.length === 1) throw Error('offline')
          return { choices: [{ message: { content: 'reply' } }] }
        } } }
      })
      if (!ledger) await compose()
      assert.equal(await page.evaluate(() => window.calls.length), 0)
      await page.click('#ask-ai')
      assert.match(await page.textContent('#ai-answer'), /重试/)
      await page.click('#ask-ai')
      assert.equal(await page.textContent('#ai-answer'), 'reply')
      const calls = await page.evaluate(() => window.calls)
      assert.equal(calls.length, 2)
      assert.ok(!JSON.stringify(calls).includes('private note'))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.deepEqual(errors, [])
      console.log(slug, width, 'ok')
      await page.close()
    }
  }
} finally {
  await browser.close()
}
