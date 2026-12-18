/**
 * Proxy flowdoc bridge (127.0.0.1:4761) through the Sepzok node so phones on LAN
 * can open document previews without Cordis / DSH web.
 */

const DEFAULT_BRIDGE = 'http://127.0.0.1:4761'

/**
 * Page base is `/v1/p/<ticket>`; flowdoc pages only exist under a ticket.
 *
 * @param {string} pageBase
 */
function requirePageBase(pageBase) {
  const base = String(pageBase || '').trim()
  if (!/^\/v1\/p\/[0-9a-f]{32}$/.test(base)) {
    throw new Error('flowdoc bridge needs a page ticket base')
  }
  return base
}

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
export function flowdocBridgeOrigin(env = process.env) {
  const raw = String(env.FLOWDOC_BRIDGE_URL || DEFAULT_BRIDGE)
    .trim()
    .replace(/\/+$/, '')
  return raw || DEFAULT_BRIDGE
}

/**
 * Rewrite bridge-local /asset URLs so the phone hits the node wire origin.
 * Idempotent: already-prefixed paths stay.
 *
 * @param {string} html
 * @param {string} bridgeOrigin
 * @param {string} pageBase `/v1/p/<ticket>`
 */
export function rewritePreviewAssetsForPhone(html, bridgeOrigin, pageBase) {
  const PHONE_ASSET_PREFIX = `${requirePageBase(pageBase)}/flowdoc-bridge/asset?`
  let out = String(html || '')
  const origin = String(bridgeOrigin || '')
    .trim()
    .replace(/\/+$/, '')
  if (origin) {
    const esc = origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`${esc}/asset\\?`, 'g'), PHONE_ASSET_PREFIX)
  }
  out = out.replace(
    /http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):4761\/asset\?/g,
    PHONE_ASSET_PREFIX,
  )
  // Protect already-rewritten paths, then map bare /asset?
  const guard = '@@FLOWDOC_PHONE_ASSET@@'
  out = out.replaceAll(PHONE_ASSET_PREFIX, guard)
  out = out.replace(/\/asset\?/g, PHONE_ASSET_PREFIX)
  out = out.replaceAll(guard, PHONE_ASSET_PREFIX)
  return out
}

/**
 * @param {{
 *   bridgeOrigin?: string,
 *   spaceId: string,
 *   signal?: AbortSignal,
 *   fetchImpl?: typeof fetch,
 * }} opts
 */
export async function ensureFlowdocBridge(opts) {
  const origin = String(opts.bridgeOrigin || flowdocBridgeOrigin()).replace(/\/+$/, '')
  const spaceId = String(opts.spaceId || '').trim()
  if (!spaceId) {
    const err = new Error('flowdoc_bridge_space_required')
    // @ts-expect-error attach
    err.status = 400
    throw err
  }
  const fetchImpl = opts.fetchImpl || fetch
  const res = await fetchImpl(`${origin}/ensure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ spaceId }),
    signal: opts.signal,
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(
      String(
        /** @type {{ message?: string }} */ (body).message ||
          `flowdoc_bridge_ensure_${res.status}`,
      ),
    )
    // @ts-expect-error attach
    err.status = res.status
    // @ts-expect-error attach
    err.detail = body
    throw err
  }
  return body
}

/**
 * @param {{
 *   bridgeOrigin?: string,
 *   spaceId: string,
 *   entry: string,
 *   pageBase: string,
 *   tree?: string,
 *   signal?: AbortSignal,
 *   fetchImpl?: typeof fetch,
 * }} opts
 */
export async function fetchFlowdocPreviewHtml(opts) {
  const origin = String(opts.bridgeOrigin || flowdocBridgeOrigin()).replace(/\/+$/, '')
  const entry = String(opts.entry || '').trim()
  const tree = String(opts.tree || 'staging').trim() || 'staging'
  if (!entry) {
    const err = new Error('缺少入口')
    // @ts-expect-error attach
    err.status = 400
    throw err
  }
  if (tree !== 'staging' && tree !== 'published') {
    const err = new Error('tree 只能是 staging 或 published')
    // @ts-expect-error attach
    err.status = 400
    throw err
  }
  await ensureFlowdocBridge({
    bridgeOrigin: origin,
    spaceId: opts.spaceId,
    signal: opts.signal,
    fetchImpl: opts.fetchImpl,
  })
  const fetchImpl = opts.fetchImpl || fetch
  const url = `${origin}/preview?entry=${encodeURIComponent(entry)}&tree=${encodeURIComponent(tree)}`
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: { Accept: 'text/html,*/*' },
    signal: opts.signal,
  })
  const text = await res.text()
  if (!res.ok) {
    let message = text
    try {
      const j = JSON.parse(text)
      message = String(j.message || j.error || text)
    } catch {
      /* keep text */
    }
    const err = new Error(message || `preview_${res.status}`)
    // @ts-expect-error attach
    err.status = res.status
    throw err
  }
  return rewritePreviewAssetsForPhone(text, origin, opts.pageBase)
}

/**
 * @param {{
 *   bridgeOrigin?: string,
 *   search: string,
 *   signal?: AbortSignal,
 *   fetchImpl?: typeof fetch,
 * }} opts
 */
export async function fetchFlowdocAsset(opts) {
  const origin = String(opts.bridgeOrigin || flowdocBridgeOrigin()).replace(/\/+$/, '')
  const search = String(opts.search || '')
  const q = search.startsWith('?') ? search : search ? `?${search}` : ''
  if (!q.includes('pathname=')) {
    const err = new Error('缺少 pathname')
    // @ts-expect-error attach
    err.status = 400
    throw err
  }
  const fetchImpl = opts.fetchImpl || fetch
  const res = await fetchImpl(`${origin}/asset${q}`, {
    method: 'GET',
    signal: opts.signal,
  })
  const buf = Buffer.from(await res.arrayBuffer())
  if (!res.ok) {
    let message = buf.toString('utf8')
    try {
      const j = JSON.parse(message)
      message = String(j.message || j.error || message)
    } catch {
      /* keep */
    }
    const err = new Error(message || `asset_${res.status}`)
    // @ts-expect-error attach
    err.status = res.status
    throw err
  }
  const contentType =
    res.headers.get('content-type') || 'application/octet-stream'
  return { buf, contentType }
}

/**
 * Visible failure page when preview cannot load (bridge down / no staging).
 *
 * @param {{ title?: string, message: string }} opts
 */
export function renderFlowdocPreviewErrorHtml(opts) {
  const title = String(opts.title || '文档')
  const message = String(opts.message || '打开失败')
  const esc = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${esc(title)}</title>
<style>
  body { margin:0; font:15px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color:#1a1d24; background:#f7f8fa; padding:24px 16px; }
  .card { background:#fff; border:1px solid #e3e6eb; border-radius:12px; padding:16px; max-width:28rem; }
  h1 { margin:0 0 8px; font-size:17px; }
  p { margin:0; color:#5c6570; white-space:pre-wrap; word-break:break-word; }
</style>
</head>
<body>
<div class="card">
  <h1>${esc(title)}</h1>
  <p>${esc(message)}</p>
</div>
</body>
</html>`
}

/**
 * @param {Record<string, unknown>} record
 */
export function flowdocEntryKey(record) {
  if (!record || typeof record !== 'object') return ''
  return String(record.external_key || '').trim()
}

/**
 * @param {string} entryKey
 * @param {string} tree
 * @param {string} pageBase `/v1/p/<ticket>`
 */
export function flowdocPreviewPath(entryKey, tree, pageBase) {
  const entry = String(entryKey || '').trim()
  if (!entry) return ''
  const t = String(tree || 'staging').trim() || 'staging'
  return `${requirePageBase(pageBase)}/flowdoc-bridge/preview?entry=${encodeURIComponent(entry)}&tree=${encodeURIComponent(t)}`
}
