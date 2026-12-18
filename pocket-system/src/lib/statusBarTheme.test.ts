import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, it } from 'node:test'
import {
  applyAppStatusBarTheme,
  clearAppStatusBarTheme,
  luminanceOfHex,
  normalizeColorScheme,
  normalizeThemeColor,
  resolveColorScheme,
  statusBarThemeFromApp,
  themeColorFromDocumentHtml,
} from './statusBarTheme.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('normalizeThemeColor', () => {
  it('expands #RGB and lowercases #RRGGBB', () => {
    assert.equal(normalizeThemeColor('#0b1'), '#00bb11')
    assert.equal(normalizeThemeColor('#0B1220'), '#0b1220')
    assert.equal(normalizeThemeColor('#0b1220ff'), '#0b1220')
  })

  it('rejects invalid', () => {
    assert.equal(normalizeThemeColor('red'), undefined)
    assert.equal(normalizeThemeColor('#gg0000'), undefined)
    assert.equal(normalizeThemeColor(null), undefined)
  })
})

describe('normalizeColorScheme / resolveColorScheme', () => {
  it('accepts light|dark', () => {
    assert.equal(normalizeColorScheme('light'), 'light')
    assert.equal(normalizeColorScheme('dark'), 'dark')
    assert.equal(normalizeColorScheme('auto'), undefined)
  })

  it('infers from luminance when omitted', () => {
    assert.equal(resolveColorScheme('#0b1220'), 'dark')
    assert.equal(resolveColorScheme('#f7f1e8'), 'light')
    assert.ok(luminanceOfHex('#ffffff') > 0.9)
  })
})

describe('statusBarThemeFromApp', () => {
  const whack =
    '<meta name="viewport" content="width=device-width" />\n' +
    '<meta name="theme-color" content="#0b2416" />'

  it('reads theme-color when set_meta omitted', () => {
    assert.equal(themeColorFromDocumentHtml(whack), '#0b2416')
    assert.deepEqual(statusBarThemeFromApp({ indexHtml: whack }), {
      themeColor: '#0b2416',
    })
  })

  it('keeps set_meta ahead of the document meta', () => {
    assert.deepEqual(
      statusBarThemeFromApp({
        themeColor: '#f4f6fa',
        colorScheme: 'light',
        indexHtml: whack,
      }),
      { themeColor: '#f4f6fa', colorScheme: 'light' },
    )
  })

  it('stays empty when neither source has a color', () => {
    assert.equal(themeColorFromDocumentHtml('<meta name="theme-color">'), undefined)
    assert.deepEqual(statusBarThemeFromApp({ indexHtml: '<html></html>' }), {})
  })
})

describe('applyAppStatusBarTheme (web path)', () => {
  afterEach(() => {
    try {
      clearAppStatusBarTheme()
    } catch {
      // ignore
    }
    delete (globalThis as { window?: unknown }).window
    delete (globalThis as { document?: unknown }).document
  })

  function installDom() {
    const styles = new Map<string, string>()
    const meta = { content: '#f7f1e8', setAttribute(_k: string, v: string) {
      meta.content = v
    } }
    const documentElement = {
      style: {
        setProperty: (k: string, v: string) => {
          styles.set(k, v)
        },
        removeProperty: (k: string) => {
          styles.delete(k)
        },
        colorScheme: 'light',
      },
      dataset: {} as Record<string, string>,
    }
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    ;(globalThis as { document: unknown }).document = {
      documentElement,
      querySelector: (sel: string) =>
        sel === 'meta[name="theme-color"]' ? meta : null,
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: '',
      SepzokAndroid: undefined,
      SepzokIos: undefined,
      navigator: { userAgent: 'Mozilla/5.0' },
    }
    return { styles, meta, documentElement }
  }

  it('sets CSS var and meta theme-color without host colorScheme', () => {
    const { styles, meta, documentElement } = installDom()
    const beforeScheme = documentElement.style.colorScheme
    const path = applyAppStatusBarTheme({
      themeColor: '#0B1220',
      colorScheme: 'dark',
    })
    assert.equal(path, 'web')
    assert.equal(styles.get('--pocket-status-bar-bg'), '#0b1220')
    assert.equal(meta.content, '#0b1220')
    assert.equal(documentElement.style.colorScheme, beforeScheme)
  })

  it('clears override when themeColor missing', () => {
    const { styles } = installDom()
    applyAppStatusBarTheme({ themeColor: '#112233', colorScheme: 'dark' })
    assert.ok(styles.has('--pocket-status-bar-bg'))
    applyAppStatusBarTheme(null)
    assert.ok(!styles.has('--pocket-status-bar-bg'))
  })
})

describe('immersive host chrome matches status-bar theme', () => {
  it('paints app-shell-immersive and runner with --pocket-status-bar-bg', () => {
    const chrome = readStyleBundle(join(here, '../styles/host-chrome.css'))
    assert.match(
      chrome,
      /\.app-shell-immersive\s*\{[^}]*background:\s*var\(--pocket-status-bar-bg,\s*var\(--color-bg\)\)/s,
    )
    assert.match(
      chrome,
      /\.app-shell-immersive\s+\.runner-shell[\s\S]*?background:\s*var\(--pocket-status-bar-bg,\s*var\(--color-bg\)\)/,
    )
    assert.match(
      chrome,
      /\.app-shell-immersive\s+\.runner-shell-bare\s+\.runner-frame[\s\S]*?background:\s*var\(--pocket-status-bar-bg,\s*var\(--color-bg\)\)/,
    )
  })
})
