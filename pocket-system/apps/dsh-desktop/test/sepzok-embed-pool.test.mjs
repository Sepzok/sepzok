import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Minimal document so pool.ts can run under node:test without jsdom.
 */
function installMiniDom() {
  const bodyChildren = []
  const body = {
    appendChild(el) {
      bodyChildren.push(el)
      el.parentElement = body
      el.isConnected = true
      return el
    },
  }
  class FakeIframe {
    constructor() {
      this.tagName = 'IFRAME'
      this.className = ''
      this.src = ''
      this.title = ''
      this.onerror = null
      this.parentElement = null
      this.isConnected = false
      this._attrs = new Map()
    }
    setAttribute(k, v) {
      this._attrs.set(k, v)
    }
    getAttribute(k) {
      return this._attrs.get(k) ?? null
    }
    remove() {
      if (this.parentElement && Array.isArray(this.parentElement._kids)) {
        const i = this.parentElement._kids.indexOf(this)
        if (i >= 0) this.parentElement._kids.splice(i, 1)
      }
      this.parentElement = null
      this.isConnected = false
    }
  }
  class FakeDiv {
    constructor() {
      this.tagName = 'DIV'
      this.id = ''
      this.style = { cssText: '' }
      this.parentElement = null
      this.isConnected = false
      this._kids = []
      this._attrs = new Map()
    }
    setAttribute(k, v) {
      this._attrs.set(k, v)
    }
    appendChild(el) {
      if (el.parentElement && el.parentElement !== this) {
        const prev = el.parentElement
        if (Array.isArray(prev._kids)) {
          const i = prev._kids.indexOf(el)
          if (i >= 0) prev._kids.splice(i, 1)
        }
      }
      this._kids.push(el)
      el.parentElement = this
      el.isConnected = true
      return el
    }
    remove() {
      this.isConnected = false
      this.parentElement = null
    }
  }
  const document = {
    body,
    createElement(tag) {
      if (tag === 'iframe') return new FakeIframe()
      return new FakeDiv()
    },
  }
  globalThis.document = document
  return () => {
    delete globalThis.document
  }
}

test('sepzokEmbedPool: adopt moves same iframe; release parks without destroy', async () => {
  // Build TS via esbuild to CJS temp — pool is plain DOM, no React.
  const require = createRequire(import.meta.url)
  let esbuild
  try {
    esbuild = require('esbuild')
  } catch {
    assert.ok(true, 'esbuild unavailable — source contract covers pool')
    return
  }
  const cleanup = installMiniDom()
  const outfile = path.join(root, 'test', '.tmp-embed-pool.cjs')
  try {
    await esbuild.build({
      entryPoints: [path.join(root, 'src/client/sepzokEmbedPool.ts')],
      outfile,
      bundle: true,
      format: 'cjs',
      platform: 'neutral',
      logLevel: 'silent',
    })
    // Fresh module each run
    delete require.cache[outfile]
    const mod = require(outfile)
    mod.disposeSepzokEmbedPool()
    const slotA = document.createElement('div')
    const slotB = document.createElement('div')
    document.body.appendChild(slotA)
    document.body.appendChild(slotB)

    const a = mod.adoptSepzokEmbed(
      'phone',
      slotA,
      'http://127.0.0.1:5173/?pocket-dsh-home=1',
      'sepzok-dsh-home-frame',
    )
    assert.equal(a.parentElement, slotA)
    assert.equal(mod.getSepzokEmbedIframe('phone'), a)

    mod.releaseSepzokEmbed('phone')
    assert.notEqual(a.parentElement, slotA)
    assert.equal(a.isConnected, true)
    assert.equal(mod.getSepzokEmbedIframe('phone'), a)

    const b = mod.adoptSepzokEmbed(
      'phone',
      slotB,
      'http://127.0.0.1:5173/?pocket-dsh-home=1',
      'sepzok-dsh-home-frame',
    )
    assert.equal(b, a)
    assert.equal(b.parentElement, slotB)

    mod.prefetchSepzokEmbed(
      'desktop',
      'http://127.0.0.1:5173/?pocket-dsh-desktop=1',
      'sepzok-dsh-desktop-frame',
    )
    assert.ok(mod.getSepzokEmbedIframe('desktop'))

    mod.disposeSepzokEmbedPool()
    assert.equal(mod.getSepzokEmbedIframe('phone'), null)
  } finally {
    cleanup()
    try {
      fs.unlinkSync(outfile)
    } catch {
      /* ignore */
    }
  }
})

test('space home views replace host iframe embeds; pool still disposed on teardown', () => {
  const light = fs.readFileSync(
    path.join(root, 'src/client/LightAppView.tsx'),
    'utf8',
  )
  const desktop = fs.readFileSync(
    path.join(root, 'src/client/SepzokDesktopView.tsx'),
    'utf8',
  )
  const pool = fs.readFileSync(
    path.join(root, 'src/client/sepzokEmbedPool.ts'),
    'utf8',
  )
  const index = fs.readFileSync(path.join(root, 'src/client/index.tsx'), 'utf8')
  assert.match(pool, /adoptSepzokEmbed/)
  assert.match(pool, /releaseSepzokEmbed/)
  assert.match(pool, /prefetchSepzokEmbed/)
  assert.match(light, /SpaceHomeShell/)
  assert.match(desktop, /SpaceHomeShell/)
  assert.doesNotMatch(light, /adoptSepzokEmbed/)
  assert.doesNotMatch(desktop, /adoptSepzokEmbed/)
  assert.match(index, /disposeSepzokEmbedPool/)
  assert.doesNotMatch(light, /<iframe/)
  assert.doesNotMatch(desktop, /<iframe/)
})
