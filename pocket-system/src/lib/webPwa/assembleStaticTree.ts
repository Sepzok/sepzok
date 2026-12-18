import type { PocketApp } from '../../types.ts'
import { base64ToBytes } from '../bytes.ts'
import { ensurePackageIdentity } from '../exportImport.ts'
import {
  WEB_PWA_ICON_192,
  WEB_PWA_ICON_512,
  WEB_PWA_MANIFEST,
  WEB_PWA_RUNTIME_SCRIPT,
  WEB_PWA_SERVICE_WORKER,
} from './constants.ts'
import { buildThinRuntimeScript } from './thinRuntime.ts'

const DATA_URL_RE = /^data:([^;,]+)?((?:;[^;,]+)*)?(;base64)?,([\s\S]*)$/i

function normalizeRelPath(path: string): string {
  return path.replace(/^\/+/, '').replace(/\\/g, '/')
}

function decodeDataUrl(body: string): Uint8Array | null {
  const m = DATA_URL_RE.exec(body)
  if (!m) return null
  const isBase64 = Boolean(m[3])
  const data = m[4] || ''
  try {
    if (isBase64) {
      const bin = atob(data)
      const out = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
      return out
    }
    return new TextEncoder().encode(decodeURIComponent(data))
  } catch {
    return null
  }
}

function textToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function injectHeadLinks(html: string, chunk: string): string {
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, () => `${chunk}\n</head>`)
  }
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}\n${chunk}`)
  }
  return `<!doctype html>\n<html><head>${chunk}</head><body>${html}</body></html>`
}

function injectBeforeBodyClose(html: string, chunk: string): string {
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, () => `${chunk}\n</body>`)
  }
  return `${html}\n${chunk}`
}

function ensureViewport(html: string): string {
  if (/name=["']viewport["']/i.test(html)) return html
  return injectHeadLinks(
    html,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
  )
}

function buildManifest(app: Pick<PocketApp, 'name' | 'description' | 'themeColor'>): string {
  const name = app.name?.trim() || 'App'
  const manifest = {
    name,
    short_name: name.slice(0, 12),
    description: app.description?.trim() || name,
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: app.themeColor?.trim() || '#1a2330',
    icons: [
      {
        src: './icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: './icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  }
  return `${JSON.stringify(manifest, null, 2)}\n`
}

function buildServiceWorker(): string {
  return `/* Sepzok static PWA shell cache */
const CACHE = 'sepzok-web-pwa-v1';
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(['./', './index.html', './${WEB_PWA_MANIFEST}', './${WEB_PWA_RUNTIME_SCRIPT}']).catch(() => undefined),
    ),
  );
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).catch(() => caches.match('./index.html'))),
  );
});
`
}

export type StaticPwaTree = Record<string, Uint8Array>

export type AssembleStaticPwaInput = {
  app: PocketApp
  /** PNG base64 without data: prefix; optional — placeholder used if missing. */
  iconPngBase64?: string | null
}

/** Minimal solid PNG (1×1) expanded by browser as icon fallback — prefer real icons. */
function placeholderPng(): Uint8Array {
  // 192-ish valid tiny PNG (1x1 grey) — same bytes for both sizes when no icon.
  const b64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  return base64ToBytes(b64)
}

/**
 * Assemble a static file tree for hosting: app files + thin runtime + manifest + icons.
 */
export function assembleStaticPwaTree(input: AssembleStaticPwaInput): StaticPwaTree {
  const { app } = input
  const identity = ensurePackageIdentity(app)
  const tree: StaticPwaTree = {}
  const entry = (app.entry || 'index.html').replace(/^\/+/, '')

  for (const [rawPath, body] of Object.entries(app.files || {})) {
    const path = normalizeRelPath(rawPath)
    if (!path || typeof body !== 'string') continue
    const decoded = decodeDataUrl(body)
    tree[path] = decoded ?? textToBytes(body)
  }

  const entryPath = tree[entry]
    ? entry
    : tree['index.html']
      ? 'index.html'
      : Object.keys(tree).find((p) => /\.html?$/i.test(p)) || 'index.html'

  let html = new TextDecoder().decode(tree[entryPath] || textToBytes('<!doctype html><html><head></head><body></body></html>'))
  html = ensureViewport(html)
  const headBits = [
    `<link rel="manifest" href="./${WEB_PWA_MANIFEST}" />`,
    `<meta name="apple-mobile-web-app-capable" content="yes" />`,
    `<meta name="mobile-web-app-capable" content="yes" />`,
    `<meta name="apple-mobile-web-app-title" content="${escapeAttr(app.name || 'App')}" />`,
    `<link rel="apple-touch-icon" href="./${WEB_PWA_ICON_192}" />`,
    `<link rel="icon" type="image/png" sizes="192x192" href="./${WEB_PWA_ICON_192}" />`,
  ].join('\n')
  html = injectHeadLinks(html, headBits)
  html = injectBeforeBodyClose(
    html,
    `<script src="./${WEB_PWA_RUNTIME_SCRIPT}" defer></script>\n<script>if('serviceWorker' in navigator){navigator.serviceWorker.register('./${WEB_PWA_SERVICE_WORKER}').catch(function(){})}</script>`,
  )
  // Prefer root index.html for static hosts / A2HS.
  tree['index.html'] = textToBytes(html)
  if (entryPath !== 'index.html') {
    tree[entryPath] = textToBytes(html)
  }

  tree[WEB_PWA_RUNTIME_SCRIPT] = textToBytes(
    buildThinRuntimeScript({
      appName: app.name || 'App',
      packageKey: identity.packageKey,
    }),
  )
  tree[WEB_PWA_MANIFEST] = textToBytes(buildManifest(app))
  tree[WEB_PWA_SERVICE_WORKER] = textToBytes(buildServiceWorker())

  const iconBytes = input.iconPngBase64
    ? base64ToBytes(input.iconPngBase64)
    : placeholderPng()
  tree[WEB_PWA_ICON_192] = iconBytes
  tree[WEB_PWA_ICON_512] = iconBytes

  return tree
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
}
