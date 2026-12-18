import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { afterEach, describe, it } from 'node:test'
import { inflateSync } from 'node:zlib'
import {
  HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH,
  HOST_WALLPAPER_DEFAULT_PRESET_ID,
  HOST_WALLPAPER_DEFAULT_SRC,
  HOST_WALLPAPER_DEFAULT_TONE,
  HOST_WALLPAPER_DESKTOP_SOFT_PRISM_SRC,
  HOST_WALLPAPER_KEY,
  HOST_WALLPAPER_PRESETS,
  HOST_WALLPAPER_PRESET_KEY,
  applyHostWallpaperLayer,
  applyHostWallpaperPreset,
  blobFromImageDataUrl,
  clearHostWallpaper,
  createMemoryWallpaperBlobStore,
  hasHostWallpaper,
  hydrateHostWallpaperPreset,
  installHostWallpaperRuntime,
  loadHostWallpaperMeta,
  peekHostWallpaperObjectUrl,
  readHostWallpaperPresetId,
  resetHostWallpaperRuntimeForTests,
  resolveHostWallpaperPresetObjectUrl,
  saveHostWallpaper,
  setHostWallpaperBlobStoreForTests,
} from './hostWallpaper.ts'
import {
  HOST_WALLPAPER_DESKTOP_HEIGHT,
  HOST_WALLPAPER_DESKTOP_WIDTH,
  HOST_WALLPAPER_NIGHT_SLATE_FALLBACK,
  HOST_WALLPAPER_NIGHT_SLATE_HEIGHT,
  HOST_WALLPAPER_NIGHT_SLATE_WIDTH,
  HOST_WALLPAPER_SOFT_BLOOM_FALLBACK,
  HOST_WALLPAPER_SOFT_BLOOM_HEIGHT,
  HOST_WALLPAPER_SOFT_BLOOM_WIDTH,
  HOST_WALLPAPER_SOFT_PRISM_FALLBACK,
  paintNightSlateRgba,
  paintSoftBloomRgba,
  rgbaPixel,
} from './hostWallpaperPaint.ts'
import { toneFromRgbaBytes } from './hostWallpaperTone.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const memory = new Map<string, string>()

function chroma(rgb: readonly [number, number, number]): number {
  return Math.max(...rgb) - Math.min(...rgb)
}

function luma8(rgb: readonly [number, number, number]): number {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}

function decodePngRgba(buf: Buffer): {
  w: number
  h: number
  rgba: Buffer
} {
  if (buf.length < 24 || buf[0] !== 0x89 || buf.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error('not png')
  }
  const w = buf.readUInt32BE(16)
  const h = buf.readUInt32BE(20)
  let offset = 8
  const idats: Buffer[] = []
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset)
    const type = buf.toString('ascii', offset + 4, offset + 8)
    const data = buf.subarray(offset + 8, offset + 8 + len)
    if (type === 'IDAT') idats.push(data)
    if (type === 'IEND') break
    offset += 12 + len
  }
  const inflated = inflateSync(Buffer.concat(idats))
  const stride = w * 4 + 1
  const rgba = Buffer.alloc(w * h * 4)
  let prev = Buffer.alloc(w * 4)
  for (let y = 0; y < h; y++) {
    const rowStart = y * stride
    const filter = inflated[rowStart]
    const raw = inflated.subarray(rowStart + 1, rowStart + stride)
    const out = Buffer.alloc(w * 4)
    for (let i = 0; i < w * 4; i++) {
      const x = raw[i] ?? 0
      const a = i >= 4 ? (out[i - 4] ?? 0) : 0
      const b = prev[i] ?? 0
      const c = i >= 4 ? (prev[i - 4] ?? 0) : 0
      let val = x
      if (filter === 1) val = (x + a) & 255
      else if (filter === 2) val = (x + b) & 255
      else if (filter === 3) val = (x + Math.floor((a + b) / 2)) & 255
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
        val = (x + pr) & 255
      }
      out[i] = val
    }
    out.copy(rgba, y * w * 4)
    prev = out
  }
  return { w, h, rgba }
}


function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

const styleProps = new Map<string, string>()
const dataset: Record<string, string> = {}

function installDocumentMock() {
  styleProps.clear()
  for (const key of Object.keys(dataset)) delete dataset[key]
  const root = {
    dataset,
    style: {
      setProperty(name: string, value: string) {
        styleProps.set(name, value)
      },
      removeProperty(name: string) {
        styleProps.delete(name)
      },
      getPropertyValue(name: string) {
        return styleProps.get(name) ?? ''
      },
    },
  }
  Object.defineProperty(globalThis, 'document', {
    value: { documentElement: root },
    configurable: true,
  })
}

const createdUrls: string[] = []
const revokedUrls: string[] = []
let urlSeq = 0

function installObjectUrlMock() {
  createdUrls.length = 0
  revokedUrls.length = 0
  urlSeq = 0
  URL.createObjectURL = ((blob: Blob) => {
    const url = `blob:test/${++urlSeq}-${blob.size}`
    createdUrls.push(url)
    return url
  }) as typeof URL.createObjectURL
  URL.revokeObjectURL = ((url: string) => {
    revokedUrls.push(url)
  }) as typeof URL.revokeObjectURL
}

function tinyPngDataUrl(): string {
  return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='
}

const originalFetch = globalThis.fetch
let fetchMockInstalled = false

/** Hosted wallpapers use Content-Disposition: attachment; runtime fetch→blob. */
function installPresetFetchMock() {
  fetchMockInstalled = true
  const png = blobFromImageDataUrl(tinyPngDataUrl())
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (!url.includes('/host-wallpapers/')) {
      return new Response('not-found', { status: 404 })
    }
    const type = url.endsWith('.jpg') || url.endsWith('.jpeg')
      ? 'image/jpeg'
      : 'image/png'
    return new Response(png, {
      status: 200,
      headers: {
        'Content-Type': type,
        'Content-Disposition': 'attachment',
      },
    })
  }) as typeof fetch
}

afterEach(() => {
  memory.clear()
  resetHostWallpaperRuntimeForTests()
  if (fetchMockInstalled) {
    globalThis.fetch = originalFetch
    fetchMockInstalled = false
  }
})

describe('hostWallpaper', () => {
  it('saves metadata plus blob and applies a blob: object URL', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    const store = createMemoryWallpaperBlobStore()
    setHostWallpaperBlobStoreForTests(store)

    const blob = blobFromImageDataUrl(tinyPngDataUrl())
    await saveHostWallpaper({ blob, name: 'lake.png' })

    assert.equal(hasHostWallpaper(), true)
    const meta = loadHostWallpaperMeta()
    assert.ok(meta)
    assert.equal(meta.name, 'lake.png')
    assert.equal(typeof meta.updatedAt, 'number')
    const raw = localStorage.getItem(HOST_WALLPAPER_KEY) || ''
    assert.doesNotMatch(raw, /data:image/)
    assert.doesNotMatch(raw, /iVBORw0KGgo/)
    assert.ok((await store.get()) instanceof Blob)
    const url = peekHostWallpaperObjectUrl()
    assert.ok(url)
    assert.match(url, /^blob:/)
    assert.equal(dataset.hostWallpaper, '1')
    assert.match(dataset.hostWallpaperTone || '', /^(light|dark)$/)
    assert.match(styleProps.get('--host-wallpaper') || '', /^url\("blob:/)
    assert.equal(meta.crop, undefined)
  })

  it('persists a user cover crop on the original blob', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    const store = createMemoryWallpaperBlobStore()
    setHostWallpaperBlobStoreForTests(store)
    const blob = blobFromImageDataUrl(tinyPngDataUrl())
    const crop = { sx: 0, sy: 10, sw: 100, sh: 200 }
    await saveHostWallpaper({ blob, name: 'shot.png', crop })
    const stored = await store.get()
    assert.equal(stored, blob)
    const meta = loadHostWallpaperMeta()
    assert.deepEqual(meta?.crop, crop)
  })

  it('rejects a non-blob object URL on apply', () => {
    installDocumentMock()
    assert.throws(
      () => applyHostWallpaperLayer('data:image/jpeg;base64,AAAA'),
      /壁纸地址无效/,
    )
    assert.equal(dataset.hostWallpaper, undefined)
    assert.equal(dataset.hostWallpaperTone, undefined)
    assert.equal(styleProps.get('--host-wallpaper'), undefined)
  })

  it('does not treat a data URL stuffed into localStorage as a wallpaper', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    installPresetFetchMock()
    setHostWallpaperBlobStoreForTests(createMemoryWallpaperBlobStore())
    localStorage.setItem(HOST_WALLPAPER_KEY, tinyPngDataUrl())
    assert.equal(hasHostWallpaper(), false)
    await installHostWallpaperRuntime()
    assert.equal(hasHostWallpaper(), false)
    assert.match(peekHostWallpaperObjectUrl() || '', /^blob:/)
    assert.equal(dataset.hostWallpaper, '1')
    assert.equal(dataset.hostWallpaperTone, HOST_WALLPAPER_DEFAULT_TONE)
    assert.match(styleProps.get('--host-wallpaper') || '', /^url\("blob:/)
  })

  it('clears metadata and paints the default wallpaper when the blob is missing', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    installPresetFetchMock()
    setHostWallpaperBlobStoreForTests(createMemoryWallpaperBlobStore())
    localStorage.setItem(
      HOST_WALLPAPER_KEY,
      JSON.stringify({
        updatedAt: 1,
        dataUrl: tinyPngDataUrl(),
      }),
    )
    assert.equal(hasHostWallpaper(), true)
    await installHostWallpaperRuntime()
    assert.equal(hasHostWallpaper(), false)
    assert.match(peekHostWallpaperObjectUrl() || '', /^blob:/)
    assert.equal(dataset.hostWallpaper, '1')
    assert.equal(dataset.hostWallpaperTone, HOST_WALLPAPER_DEFAULT_TONE)
    assert.match(styleProps.get('--host-wallpaper') || '', /^url\("blob:/)
  })

  it('reapplies a stored blob on install', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    const store = createMemoryWallpaperBlobStore()
    setHostWallpaperBlobStoreForTests(store)
    await saveHostWallpaper({ blob: blobFromImageDataUrl(tinyPngDataUrl()) })
    applyHostWallpaperLayer(null)
    assert.equal(dataset.hostWallpaper, 'default')
    assert.equal(dataset.hostWallpaperTone, HOST_WALLPAPER_DEFAULT_TONE)
    await installHostWallpaperRuntime()
    assert.equal(hasHostWallpaper(), true)
    assert.match(peekHostWallpaperObjectUrl() || '', /^blob:/)
    assert.equal(dataset.hostWallpaper, '1')
    assert.match(dataset.hostWallpaperTone || '', /^(light|dark)$/)
  })

  it('clears an orphan blob when metadata is gone', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    installPresetFetchMock()
    const leftover = blobFromImageDataUrl(tinyPngDataUrl())
    const store = createMemoryWallpaperBlobStore(leftover)
    setHostWallpaperBlobStoreForTests(store)
    await installHostWallpaperRuntime()
    assert.equal(await store.get(), null)
    assert.equal(hasHostWallpaper(), false)
    assert.match(peekHostWallpaperObjectUrl() || '', /^blob:/)
    assert.equal(dataset.hostWallpaper, '1')
  })

  it('clearHostWallpaper removes user photo then hydrates packaged soft-prism', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    installPresetFetchMock()
    const store = createMemoryWallpaperBlobStore()
    setHostWallpaperBlobStoreForTests(store)
    await saveHostWallpaper({ blob: blobFromImageDataUrl(tinyPngDataUrl()) })
    const url = peekHostWallpaperObjectUrl()
    assert.ok(url)
    await clearHostWallpaper()
    assert.equal(hasHostWallpaper(), false)
    assert.equal(await store.get(), null)
    assert.ok(revokedUrls.includes(url))
    assert.match(peekHostWallpaperObjectUrl() || '', /^blob:/)
    assert.notEqual(peekHostWallpaperObjectUrl(), url)
    assert.equal(dataset.hostWallpaper, '1')
    assert.equal(dataset.hostWallpaperTone, HOST_WALLPAPER_DEFAULT_TONE)
    assert.match(styleProps.get('--host-wallpaper') || '', /^url\("blob:/)
  })

  it('hydrates packaged soft-prism to a blob URL for chrome', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    installPresetFetchMock()
    setHostWallpaperBlobStoreForTests(createMemoryWallpaperBlobStore())
    applyHostWallpaperLayer(null)
    assert.equal(dataset.hostWallpaper, 'default')
    assert.equal(
      styleProps.get('--host-wallpaper-fallback'),
      HOST_WALLPAPER_SOFT_PRISM_FALLBACK,
    )
    assert.match(
      styleProps.get('--host-wallpaper') || '',
      /host-wallpapers\/soft-prism\.png/,
    )
    await installHostWallpaperRuntime()
    assert.equal(hasHostWallpaper(), false)
    assert.equal(dataset.hostWallpaper, '1')
    assert.match(peekHostWallpaperObjectUrl() || '', /^blob:/)
    assert.match(styleProps.get('--host-wallpaper') || '', /^url\("blob:/)
  })

  it('prefetch fallback follows the active preset, not a hard-coded wash', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    installPresetFetchMock()
    setHostWallpaperBlobStoreForTests(createMemoryWallpaperBlobStore())
    await applyHostWallpaperPreset('night-slate')
    applyHostWallpaperLayer(null)
    assert.equal(dataset.hostWallpaper, 'default')
    assert.equal(
      styleProps.get('--host-wallpaper-fallback'),
      HOST_WALLPAPER_NIGHT_SLATE_FALLBACK,
    )
    await applyHostWallpaperPreset('soft-bloom')
    applyHostWallpaperLayer(null)
    assert.equal(
      styleProps.get('--host-wallpaper-fallback'),
      HOST_WALLPAPER_SOFT_BLOOM_FALLBACK,
    )
  })

  it('writes wallpaper tone before subscribers can read the dataset', () => {
    installDocumentMock()
    applyHostWallpaperLayer('blob:test/dark-photo', 'dark')
    assert.equal(dataset.hostWallpaper, '1')
    assert.equal(dataset.hostWallpaperTone, 'dark')
    applyHostWallpaperLayer(null, 'light')
    assert.equal(dataset.hostWallpaper, 'default')
    assert.equal(dataset.hostWallpaperTone, HOST_WALLPAPER_DEFAULT_TONE)
    assert.equal(HOST_WALLPAPER_DEFAULT_TONE, 'light')
  })

  it('chrome CSS opens the opaque host layers when wallpaper is on', async () => {
    const css = readStyleBundle(new URL('../styles/host-chrome.css', import.meta.url))
    assert.match(css, /html\[data-host-wallpaper\]::before/)
    assert.match(
      css,
      /html\[data-host-wallpaper='default'\]::before\s*\{[^}]*background-color:\s*var\(--host-wallpaper-fallback\)/s,
    )
    // No hard-coded soft-bloom radial wash under default prefetch.
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper='default'\][\s\S]{0,400}radial-gradient\([\s\S]*?110,\s*188,\s*228/,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper='1'\][^\n]*radial-gradient/,
    )
    assert.match(
      css,
      /Content-Disposition:\s*attachment/,
    )
    assert.match(css, /--host-wallpaper/)
    assert.match(
      css,
      /html\[data-host-wallpaper\](?:\s|,)[\s\S]*?\bbody\b[\s\S]*?background(?:-image)?:\s*(?:transparent|none)/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.app-shell(?:-immersive\s*>\s*main\.main-immersive)?[\s\S]*?transparent/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.app-shell\[data-status-bar-fill='chrome'\][\s\S]*?--host-sheet-bg/,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper\]\s+\.app-shell:not\(\.has-bottom-nav\)\s*\{[\s\S]*?linear-gradient\(\s*var\(--color-bg-elevated\),\s*var\(--color-bg-elevated\)\s*\)\s+bottom/,
    )
    assert.match(
      css,
      /html\.ios-shell\[data-host-wallpaper\]::before\s*\{[^}]*min-height:\s*var\(--ios-layout-height/s,
    )
    assert.match(
      css,
      /html\.android-shell\[data-host-wallpaper\]::before\s*\{[^}]*min-height:\s*var\(--android-layout-height/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.app-shell\[data-status-bar-fill='chrome'\][\s\S]*?linear-gradient\(\s*var\(--pocket-status-bar-bg,\s*var\(--host-sheet-bg\)\),\s*var\(--pocket-status-bar-bg,\s*var\(--host-sheet-bg\)\)\s*\)\s+bottom/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.app-shell:not\(\.has-bottom-nav\)\[data-status-bar-fill='chrome'\]\s*\{[^}]*--host-sheet-bottom:\s*max\(var\(--safe-bottom/s,
    )
    assert.doesNotMatch(css, /data-status-bar-fill='canvas'/)
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.app-shell\[data-status-bar-fill='wallpaper'\]\s*\{[^}]*padding-bottom:\s*0/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.host-launcher-app\s*\{[^}]*background:\s*var\(--host-sheet-bg\)/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.app-shell-immersive\s*>\s*main\.main-immersive[\s\S]*?transparent/,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper\]\s+\.app-shell:not\(\.app-shell-immersive\)/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.host-page\.in-use-home[\s\S]*?background:\s*transparent/,
    )
    const wallpaperHostPagesStart = css.indexOf(
      'html[data-host-wallpaper] .host-page:not(.in-use-home)',
    )
    assert.ok(wallpaperHostPagesStart >= 0)
    const wallpaperHostPages = css.slice(
      wallpaperHostPagesStart,
      css.indexOf('\n#root {', wallpaperHostPagesStart),
    )
    assert.match(wallpaperHostPages, /--host-sheet-bg/)
    assert.match(
      wallpaperHostPages,
      /html\[data-host-wallpaper\]\s+\.page\.settings-page\s*,[\s\S]*?background:\s*var\(--host-sheet-bg\)/,
    )
    assert.doesNotMatch(
      wallpaperHostPages,
      /background:\s*var\(--color-bg\)/,
    )
    assert.doesNotMatch(
      wallpaperHostPages,
      /html\[data-host-wallpaper\]\s+\.page\.settings-page\.host-page\s*,/,
    )
    assert.match(wallpaperHostPages, /\.studio\.studio-stage/)
    assert.match(wallpaperHostPages, /\.host-launcher-app/)
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.studio\s*\{[^}]*--color-bg:\s*var\(--host-sheet-bg\)/,
    )
    assert.doesNotMatch(wallpaperHostPages, /margin-top:\s*calc\(\s*-1 \* var\(--safe-top/)
    assert.doesNotMatch(wallpaperHostPages, /padding-top:\s*var\(--safe-top/)
    assert.match(
      css,
      /\.app-shell\s*\{[^}]*padding-top:\s*var\(--safe-top\)/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper\][^{]*\.app-shell:has\(/,
    )
    assert.doesNotMatch(css, /#f4f1ea|#fffdf8|#f6f1e8|#c45c26/)
    assert.match(css, /html\[data-host-wallpaper='default'\]::before/)
    assert.match(
      css,
      /html\[data-host-wallpaper='default'\]::before\s*\{[^}]*filter:\s*none/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper='default'\]::before\s*\{[^}]*brightness\(/s,
    )
    assert.match(css, /html\[data-host-wallpaper-tone='dark'\]/)
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper='1'\]::before\s*\{[^}]*filter/s,
    )
  })

  it('paints the default wallpaper before waiting on the host bridge', async () => {
    const main = await readFile(new URL('../main.tsx', import.meta.url), 'utf8')
    const applyAt = main.indexOf(
      'if (!hasHostWallpaper()) applyHostWallpaperLayer(null)',
    )
    const installAt = main.indexOf('void installHostWallpaperRuntime()')
    const bootAt = main.indexOf('void bootHost()')
    assert.ok(applyAt > 0)
    assert.ok(installAt > applyAt)
    assert.ok(bootAt > installAt)
  })

  it('ships the default soft-prism wallpaper in the install package', async () => {
    assert.equal(HOST_WALLPAPER_DEFAULT_PRESET_ID, 'soft-prism')
    assert.equal(
      HOST_WALLPAPER_DEFAULT_SRC,
      HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH,
    )
    assert.equal(
      HOST_WALLPAPER_PRESETS.find((row) => row.id === 'soft-prism')?.src,
      HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH,
    )
    const contentNames = await readdir(
      new URL('../../content/host-wallpapers', import.meta.url),
    )
    assert.equal(contentNames.includes('soft-prism.jpg'), false)
    assert.ok(contentNames.includes('soft-prism.png'))
    const publicPng = await readFile(
      new URL('../../public/host-wallpapers/soft-prism.png', import.meta.url),
    )
    assert.equal(publicPng.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    const { w, h } = decodePngRgba(publicPng)
    assert.equal(w, HOST_WALLPAPER_SOFT_BLOOM_WIDTH)
    assert.equal(h, HOST_WALLPAPER_SOFT_BLOOM_HEIGHT)
  })

  it('ships a 2560×1440 soft-prism-desktop canvas wallpaper', async () => {
    const png = await readFile(
      new URL(
        '../../content/host-wallpapers/soft-prism-desktop.png',
        import.meta.url,
      ),
    )
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    const { w, h } = decodePngRgba(png)
    assert.equal(w, HOST_WALLPAPER_DESKTOP_WIDTH)
    assert.equal(h, HOST_WALLPAPER_DESKTOP_HEIGHT)
    assert.equal(w, 2560)
    assert.equal(h, 1440)
    assert.ok(png.length > 80_000)
    assert.equal(HOST_WALLPAPER_DESKTOP_SOFT_PRISM_SRC, '')
  })

  it('keeps night-slate as a selectable clean navy preset', async () => {
    const png = await readFile(
      new URL('../../content/host-wallpapers/night-slate.png', import.meta.url),
    )
    const { w, h, rgba } = decodePngRgba(png)
    assert.equal(w, HOST_WALLPAPER_NIGHT_SLATE_WIDTH)
    assert.equal(h, HOST_WALLPAPER_NIGHT_SLATE_HEIGHT)
    const painted = paintNightSlateRgba(w, h)
    for (const [xn, yn] of [
      [0.76, 0.17],
      [0.22, 0.48],
      [0.5, 0.92],
    ] as const) {
      assert.deepEqual(rgbaPixel(rgba, w, h, xn, yn), rgbaPixel(painted, w, h, xn, yn))
    }

    const bloom = rgbaPixel(rgba, w, h, 0.76, 0.17)
    const field = rgbaPixel(rgba, w, h, 0.22, 0.48)
    const bottom = rgbaPixel(rgba, w, h, 0.5, 0.92)
    assert.equal(
      `#${field.map((c) => c.toString(16).padStart(2, '0')).join('')}`,
      HOST_WALLPAPER_NIGHT_SLATE_FALLBACK,
    )
    assert.ok(chroma(bloom) >= 70, `bloom chroma ${chroma(bloom)}`)
    assert.ok(bloom[2] - bloom[0] >= 40, `bloom B-R ${bloom[2] - bloom[0]}`)
    assert.ok(field[2] - field[0] >= 24, `field B-R ${field[2] - field[0]}`)
    const fieldY = luma8(field)
    assert.ok(fieldY >= 12 && fieldY <= 48, `field Y ${fieldY}`)
    const bottomY = luma8(bottom)
    assert.ok(bottomY >= 10 && bottomY <= 32, `bottom Y ${bottomY}`)
    assert.equal(toneFromRgbaBytes(rgba), 'dark')

    let sumR = 0
    let sumG = 0
    let n = 0
    for (let i = 0; i < rgba.length; i += 16) {
      sumR += rgba[i] ?? 0
      sumG += rgba[i + 1] ?? 0
      n += 1
    }
    assert.ok(sumR / n <= sumG / n + 4, 'kraft / warm gray')
  })

  it('paints soft-bloom as a clear light wash with soft arcs', async () => {
    const png = await readFile(
      new URL('../../content/host-wallpapers/soft-bloom.png', import.meta.url),
    )
    const { w, h, rgba } = decodePngRgba(png)
    assert.equal(w, HOST_WALLPAPER_SOFT_BLOOM_WIDTH)
    assert.equal(h, HOST_WALLPAPER_SOFT_BLOOM_HEIGHT)
    const painted = paintSoftBloomRgba(w, h)
    for (const [xn, yn] of [
      [0.5, 0.08],
      [0.22, 0.48],
      [0.78, 0.72],
      [0.5, 0.92],
    ] as const) {
      assert.deepEqual(rgbaPixel(rgba, w, h, xn, yn), rgbaPixel(painted, w, h, xn, yn))
    }

    assert.equal(HOST_WALLPAPER_SOFT_BLOOM_FALLBACK, '#e8eef5')
    assert.equal(HOST_WALLPAPER_SOFT_PRISM_FALLBACK, '#dfe9f7')
    assert.equal(
      HOST_WALLPAPER_PRESETS.find((row) => row.id === 'soft-bloom')?.fallback,
      HOST_WALLPAPER_SOFT_BLOOM_FALLBACK,
    )
    assert.equal(
      HOST_WALLPAPER_PRESETS.find((row) => row.id === 'soft-prism')?.fallback,
      HOST_WALLPAPER_SOFT_PRISM_FALLBACK,
    )
    assert.equal(toneFromRgbaBytes(rgba), 'light')

    let sumY = 0
    let mud = 0
    let brown = 0
    let n = 0
    for (let i = 0; i < rgba.length; i += 32) {
      const r = rgba[i] ?? 0
      const g = rgba[i + 1] ?? 0
      const b = rgba[i + 2] ?? 0
      const y = luma8([r, g, b])
      sumY += y
      n += 1
      const c = chroma([r, g, b])
      if (y < 140 && c < 18) mud += 1
      // Undiluted logo brown #ac724e neighbourhood
      if (r > 140 && r < 200 && g > 80 && g < 140 && b > 40 && b < 110 && y < 160) {
        brown += 1
      }
    }
    assert.ok(n > 0)
    assert.ok(sumY / n >= 185, `mean luma ${sumY / n}`)
    assert.ok(mud / n < 0.02, `mud fraction ${mud / n}`)
    assert.ok(brown / n < 0.01, `raw brown fraction ${brown / n}`)

    // Color masses must read at a glance (previous bake was too soft).
    let sumC = 0
    let maxC = 0
    for (let i = 0; i < rgba.length; i += 32) {
      const c = chroma([rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0])
      sumC += c
      if (c > maxC) maxC = c
    }
    assert.ok(sumC / n >= 14, `mean chroma ${sumC / n}`)
    assert.ok(maxC >= 36, `peak chroma ${maxC}`)

    // Soft arcs: neighbours should not jump like a hard rectangle edge.
    let hard = 0
    let edgeN = 0
    for (let y = 40; y < h - 40; y += 48) {
      for (let x = 40; x < w - 40; x += 48) {
        const i = (y * w + x) * 4
        const j = (y * w + x + 6) * 4
        const dr = Math.abs((rgba[i] ?? 0) - (rgba[j] ?? 0))
        const dg = Math.abs((rgba[i + 1] ?? 0) - (rgba[j + 1] ?? 0))
        const db = Math.abs((rgba[i + 2] ?? 0) - (rgba[j + 2] ?? 0))
        edgeN += 1
        if (dr + dg + db > 72) hard += 1
      }
    }
    assert.ok(edgeN > 0)
    assert.ok(hard / edgeN < 0.08, `hard step fraction ${hard / edgeN}`)
  })

  it('applies a bundled preset without treating it as a user photo', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    installPresetFetchMock()
    setHostWallpaperBlobStoreForTests(createMemoryWallpaperBlobStore())
    await applyHostWallpaperPreset('daylight')
    assert.equal(hasHostWallpaper(), false)
    assert.equal(readHostWallpaperPresetId(), 'daylight')
    assert.equal(dataset.hostWallpaper, 'default')
    assert.equal(dataset.hostWallpaperTone, 'light')
    assert.equal(styleProps.get('--host-wallpaper'), undefined)
    assert.equal(localStorage.getItem(HOST_WALLPAPER_PRESET_KEY), 'daylight')
    applyHostWallpaperLayer(null)
    assert.equal(dataset.hostWallpaper, 'default')
    assert.equal(styleProps.get('--host-wallpaper-fallback'), '#eef2f6')
    assert.equal(styleProps.get('--host-wallpaper'), undefined)
  })

  it('paints each gradient offline on selection, first paint and restart', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    const photo = blobFromImageDataUrl(tinyPngDataUrl())
    const store = createMemoryWallpaperBlobStore(photo)
    setHostWallpaperBlobStoreForTests(store)
    localStorage.setItem(HOST_WALLPAPER_KEY, JSON.stringify({ updatedAt: 1 }))
    applyHostWallpaperLayer('blob:photo', 'dark')
    const requested: string[] = []
    fetchMockInstalled = true
    globalThis.fetch = async (input) => {
      requested.push(String(input))
      return new Response(photo)
    }
    const gradients = HOST_WALLPAPER_PRESETS.filter((row) => row.gradient)
    assert.deepEqual(gradients.map((row) => row.id), ['rainbow-mist', 'apricot', 'mint', 'lavender'])
    for (const { id, gradient } of gradients) {
      assert.match(gradient!, /^linear-gradient\(/)
      await applyHostWallpaperPreset(id)
      assert.equal(hasHostWallpaper(), false)
      assert.equal(await store.get(), null)
      assert.equal(peekHostWallpaperObjectUrl(), null)
      assert.equal(readHostWallpaperPresetId(), id)
      assert.equal(styleProps.get('--host-wallpaper'), gradient)
      assert.equal(dataset.hostWallpaperTone, 'light')
      installDocumentMock()
      applyHostWallpaperLayer(null)
      assert.equal(styleProps.get('--host-wallpaper'), gradient)
      await installHostWallpaperRuntime()
      assert.equal(styleProps.get('--host-wallpaper'), gradient)
    }
    assert.deepEqual(requested, [])
    assert.deepEqual(revokedUrls, ['blob:photo'])
    assert.deepEqual(createdUrls, [])
    await saveHostWallpaper({ blob: photo })
    assert.match(styleProps.get('--host-wallpaper') ?? '', /^url\("blob:/)
    await clearHostWallpaper()
    assert.equal(readHostWallpaperPresetId(), HOST_WALLPAPER_DEFAULT_PRESET_ID)
    assert.deepEqual(requested, [HOST_WALLPAPER_DEFAULT_SRC])
  })

  it('ignores a late default wallpaper download after a gradient is chosen', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    setHostWallpaperBlobStoreForTests(createMemoryWallpaperBlobStore())
    let finish!: (response: Response) => void
    fetchMockInstalled = true
    globalThis.fetch = () => new Promise<Response>((resolve) => { finish = resolve })
    const loading = hydrateHostWallpaperPreset()
    await applyHostWallpaperPreset('mint')
    finish(new Response(blobFromImageDataUrl(tinyPngDataUrl())))
    await loading
    assert.equal(styleProps.get('--host-wallpaper'), 'linear-gradient(125deg,#e3edd3,#a5d6cb)')
    assert.equal(peekHostWallpaperObjectUrl(), null)
  })

  it('ignores a startup photo still being sampled when a gradient is chosen', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    const photo = blobFromImageDataUrl(tinyPngDataUrl())
    setHostWallpaperBlobStoreForTests(createMemoryWallpaperBlobStore(photo))
    localStorage.setItem(HOST_WALLPAPER_KEY, JSON.stringify({ updatedAt: 1 }))
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap')
    let finish!: () => void
    const sampling = new Promise<void>((resolve) => {
      Object.defineProperty(globalThis, 'createImageBitmap', {
        configurable: true,
        value: () => new Promise((_, reject) => {
          finish = () => reject(new Error('image decode cancelled'))
          resolve()
        }),
      })
    })
    try {
      const loading = installHostWallpaperRuntime()
      await sampling
      await applyHostWallpaperPreset('lavender')
      finish()
      await loading
      assert.equal(styleProps.get('--host-wallpaper'), 'linear-gradient(130deg,#eae9fb,#bebcde)')
      assert.equal(peekHostWallpaperObjectUrl(), null)
    } finally {
      if (previous) Object.defineProperty(globalThis, 'createImageBitmap', previous)
      else Reflect.deleteProperty(globalThis, 'createImageBitmap')
    }
  })

  it('resolves hosted presets to blob URLs under Content-Disposition attachment', async () => {
    installObjectUrlMock()
    installPresetFetchMock()
    const row = HOST_WALLPAPER_PRESETS.find((item) => item.id === 'daylight')
    assert.ok(row)
    const saved = row.src
    row.src =
      'https://example.test/host-wallpapers/daylight.jpg'
    try {
      assert.equal(await resolveHostWallpaperPresetObjectUrl(''), null)
      const thumb = await resolveHostWallpaperPresetObjectUrl(row.src)
      assert.match(thumb || '', /^blob:/)
      const again = await resolveHostWallpaperPresetObjectUrl(row.src)
      assert.equal(again, thumb)
      await applyHostWallpaperPreset('daylight')
      const chrome = peekHostWallpaperObjectUrl()
      assert.match(chrome || '', /^blob:/)
      assert.notEqual(chrome, thumb)
    } finally {
      row.src = saved
    }
  })

  it('does not paint an empty hosted wallpaper url', () => {
    installLocalStorageMock()
    installDocumentMock()
    localStorage.setItem(HOST_WALLPAPER_PRESET_KEY, 'daylight')
    const row = HOST_WALLPAPER_PRESETS.find((item) => item.id === 'daylight')
    assert.ok(row)
    const saved = row.src
    row.src = ''
    try {
      applyHostWallpaperLayer(null)
      assert.equal(styleProps.get('--host-wallpaper'), undefined)
      assert.equal(styleProps.get('--host-wallpaper-fallback'), '#eef2f6')
    } finally {
      row.src = saved
    }
  })

  it('maps retired ink and graphite ids back to night-slate', () => {
    installLocalStorageMock()
    installDocumentMock()
    localStorage.setItem(HOST_WALLPAPER_PRESET_KEY, 'ink')
    assert.equal(readHostWallpaperPresetId(), 'night-slate')
    applyHostWallpaperLayer(null)
    // Hosted-only presets stay on fallback until fetch; no packaged src.
    assert.equal(styleProps.get('--host-wallpaper'), undefined)
    localStorage.setItem(HOST_WALLPAPER_PRESET_KEY, 'graphite')
    assert.equal(readHostWallpaperPresetId(), 'night-slate')
  })

  it('restore default clears a photo and returns to soft-prism', async () => {
    installLocalStorageMock()
    installDocumentMock()
    installObjectUrlMock()
    installPresetFetchMock()
    setHostWallpaperBlobStoreForTests(createMemoryWallpaperBlobStore())
    await applyHostWallpaperPreset('landscape')
    await saveHostWallpaper({ blob: blobFromImageDataUrl(tinyPngDataUrl()) })
    assert.equal(hasHostWallpaper(), true)
    await clearHostWallpaper()
    assert.equal(hasHostWallpaper(), false)
    assert.equal(readHostWallpaperPresetId(), 'soft-prism')
    assert.match(styleProps.get('--host-wallpaper') || '', /^url\("blob:/)
    assert.equal(dataset.hostWallpaper, '1')
  })

  it('bundles only the default soft-prism wallpaper in the APK public tree', async () => {
    assert.deepEqual(
      HOST_WALLPAPER_PRESETS.map((row) => row.id),
      [
        'soft-prism',
        'rainbow-mist',
        'apricot',
        'mint',
        'lavender',
        'warm-crane',
        'clean-fronds',
        'soft-bloom',
        'night-slate',
        'daylight',
        'landscape',
      ],
    )
    assert.equal(
      HOST_WALLPAPER_PRESETS.find((row) => row.id === 'soft-prism')?.tone,
      'light',
    )
    assert.equal(
      HOST_WALLPAPER_PRESETS.find((row) => row.id === 'daylight')?.tone,
      'light',
    )
    const hostedNames = (await readdir(
      new URL('../../content/host-wallpapers', import.meta.url),
    ))
      .filter((name) => !name.startsWith('.') && name !== 'README.md')
      .sort()
    assert.deepEqual(hostedNames, [
      'night-slate.png',
      'soft-bloom.png',
      'soft-prism-desktop.png',
      'soft-prism.png',
    ])
    const publicWallpaperNames = (
      await readdir(new URL('../../public/host-wallpapers', import.meta.url))
    )
      .filter((name) => !name.startsWith('.'))
      .sort()
    assert.deepEqual(publicWallpaperNames, ['soft-prism.png'])
    assert.equal(
      HOST_WALLPAPER_PRESETS.find((row) => row.id === 'soft-prism')?.src,
      HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH,
    )
    assert.equal(HOST_WALLPAPER_DEFAULT_SRC, HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH)
    for (const row of HOST_WALLPAPER_PRESETS) {
      if (row.id === 'soft-prism') continue
      assert.equal(row.src, '')
    }
  })
})

