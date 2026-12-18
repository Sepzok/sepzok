/**
 * Phone-readable HTML for session-data list/form leaves (served by the node).
 * flowdoc.entry rows link to node-proxied bridge preview (no Cordis).
 */

import {
  isPhoneListSurface,
  unwrapActionRecord,
  unwrapViewRecord,
} from './spaceOpen.mjs'
import {
  flowdocEntryKey,
  flowdocPreviewPath,
} from './flowdocBridgeProxy.mjs'

export { isPhoneListSurface }

/**
 * @param {string} s
 */
export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * @param {{
 *   sessionDataUrl: string,
 *   spaceId: string,
 *   actionId: string,
 *   signal?: AbortSignal,
 * }} opts
 */
export async function loadActionForPhoneUi(opts) {
  const headers = {
    'x-space-id': opts.spaceId,
    Accept: 'application/json',
  }
  const actionRes = await fetch(
    `${opts.sessionDataUrl}/v1/actions/${encodeURIComponent(opts.actionId)}`,
    { headers, signal: opts.signal },
  )
  const actionBody = await actionRes.json().catch(() => ({}))
  if (!actionRes.ok) {
    const err = new Error('action_upstream')
    // @ts-expect-error attach
    err.status = actionRes.status
    // @ts-expect-error attach
    err.detail = actionBody
    throw err
  }
  const action = unwrapActionRecord(actionBody)
  const model = String(action.res_model || action.resModel || '').trim()
  const title = String(action.title || action.name || opts.actionId).trim()
  // space-open already gated phone policy; serve any non-host model-backed leaf.
  const modes = String(action.view_mode ?? action.viewMode ?? '')
  const hostChrome =
    typeof action.view_mode === 'object' && Array.isArray(action.view_mode)
      ? action.view_mode.some((m) => String(m).startsWith('sepzok-'))
      : modes.includes('sepzok-')
  if (!model || model === 'web_pages.page' || hostChrome) {
    const err = new Error('not_list_surface')
    // @ts-expect-error attach
    err.status = 422
    throw err
  }
  return { action, model, title }
}

/**
 * @param {{
 *   sessionDataUrl: string,
 *   spaceId: string,
 *   model: string,
 *   signal?: AbortSignal,
 * }} opts
 */
export async function loadListColumns(opts) {
  const headers = {
    'x-space-id': opts.spaceId,
    Accept: 'application/json',
  }
  const viewsRes = await fetch(
    `${opts.sessionDataUrl}/v1/views?model=${encodeURIComponent(opts.model)}`,
    { headers, signal: opts.signal },
  )
  const viewsBody = await viewsRes.json().catch(() => ({}))
  const views = Array.isArray(viewsBody)
    ? viewsBody
    : Array.isArray(viewsBody.views)
      ? viewsBody.views
      : []
  /** @type {Array<{ name: string, title: string }>} */
  let columns = []
  for (const raw of views) {
    const v =
      raw && typeof raw === 'object' && raw.view
        ? unwrapViewRecord(raw)
        : raw && typeof raw === 'object'
          ? /** @type {Record<string, unknown>} */ (raw)
          : {}
    if (String(v.type || '').toLowerCase() !== 'list') continue
    const arch =
      v.arch && typeof v.arch === 'object' && !Array.isArray(v.arch)
        ? /** @type {Record<string, unknown>} */ (v.arch)
        : {}
    const cols = Array.isArray(arch.columns) ? arch.columns : []
    for (const c of cols) {
      if (!c || typeof c !== 'object') continue
      const name = String(
        /** @type {Record<string, unknown>} */ (c).name || '',
      ).trim()
      if (!name) continue
      columns.push({
        name,
        title: String(
          /** @type {Record<string, unknown>} */ (c).title || name,
        ),
      })
    }
    if (columns.length) break
  }
  if (!columns.length) columns = [{ name: 'name', title: '名称' }]
  return columns.slice(0, 4)
}

/**
 * @param {{
 *   sessionDataUrl: string,
 *   spaceId: string,
 *   model: string,
 *   limit?: number,
 *   signal?: AbortSignal,
 * }} opts
 */
export async function loadRecords(opts) {
  const headers = {
    'x-space-id': opts.spaceId,
    Accept: 'application/json',
  }
  const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 100)
  const searchRes = await fetch(
    `${opts.sessionDataUrl}/v1/models/${encodeURIComponent(opts.model)}/search?limit=${limit}`,
    { headers, signal: opts.signal },
  )
  const searchBody = await searchRes.json().catch(() => ({}))
  if (!searchRes.ok) {
    const err = new Error('search_upstream')
    // @ts-expect-error attach
    err.status = searchRes.status
    // @ts-expect-error attach
    err.detail = searchBody
    throw err
  }
  const records = Array.isArray(searchBody.records) ? searchBody.records : []
  return records
}

/**
 * @param {{
 *   sessionDataUrl: string,
 *   spaceId: string,
 *   model: string,
 *   recordId: string,
 *   signal?: AbortSignal,
 * }} opts
 */
export async function loadRecord(opts) {
  const headers = {
    'x-space-id': opts.spaceId,
    Accept: 'application/json',
  }
  const res = await fetch(
    `${opts.sessionDataUrl}/v1/models/${encodeURIComponent(opts.model)}/records/${encodeURIComponent(opts.recordId)}`,
    { headers, signal: opts.signal },
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error('record_upstream')
    // @ts-expect-error attach
    err.status = res.status
    // @ts-expect-error attach
    err.detail = body
    throw err
  }
  const record =
    body && typeof body === 'object' && body.record
      ? body.record
      : body && typeof body === 'object'
        ? body
        : {}
  return /** @type {Record<string, unknown>} */ (record)
}

/**
 * @param {{
 *   title: string,
 *   actionId: string,
 *   pageBase: string,
 *   columns: Array<{ name: string, title: string }>,
 *   records: unknown[],
 *   model?: string,
 * }} opts
 */
export function renderListHtml(opts) {
  const isFlowdocEntry = String(opts.model || '').trim() === 'flowdoc.entry'
  const rows = opts.records
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return ''
      const r = /** @type {Record<string, unknown>} */ (raw)
      const id = String(r.id || '').trim()
      if (!id) return ''
      const cells = opts.columns
        .map((c) => {
          const v = r[c.name]
          const text =
            v == null || v === ''
              ? '—'
              : typeof v === 'boolean'
                ? v
                  ? '是'
                  : '否'
                : String(v)
          return `<td>${escapeHtml(text)}</td>`
        })
        .join('')
      const detailHref = `${opts.pageBase}/space-ui/${encodeURIComponent(opts.actionId)}/r/${encodeURIComponent(id)}`
      const entryKey = isFlowdocEntry ? flowdocEntryKey(r) : ''
      const previewHref = entryKey ? flowdocPreviewPath(entryKey, 'staging', opts.pageBase) : ''
      const actions = previewHref
        ? `<a href="${previewHref}">阅读</a><span class="sep">·</span><a class="secondary" href="${detailHref}">详情</a>`
        : `<a href="${detailHref}">打开</a>`
      return `<tr data-id="${escapeHtml(id)}"><td class="link">${actions}</td>${cells}</tr>`
    })
    .filter(Boolean)
    .join('\n')
  const head = opts.columns
    .map((c) => `<th>${escapeHtml(c.title)}</th>`)
    .join('')
  const empty = rows
    ? ''
    : '<p class="empty">还没有记录。</p>'
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escapeHtml(opts.title)}</title>
<style>
  :root { color-scheme: light; --ink:#1a1d24; --muted:#5c6570; --line:#e3e6eb; --bg:#f7f8fa; --card:#fff; --accent:#2563eb; }
  * { box-sizing: border-box; }
  body { margin:0; font: 15px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  header { padding:14px 16px 10px; background:var(--card); border-bottom:1px solid var(--line); position:sticky; top:0; }
  h1 { margin:0; font-size:17px; font-weight:600; }
  .meta { margin:4px 0 0; color:var(--muted); font-size:12px; }
  main { padding:12px 16px 32px; }
  table { width:100%; border-collapse:collapse; background:var(--card); border:1px solid var(--line); border-radius:10px; overflow:hidden; }
  th, td { text-align:left; padding:10px 12px; border-bottom:1px solid var(--line); vertical-align:top; word-break:break-word; }
  th { font-size:12px; color:var(--muted); font-weight:600; background:#f0f2f5; }
  tr:last-child td { border-bottom:0; }
  td.link { width:7.5em; white-space:nowrap; }
  a { color:var(--accent); text-decoration:none; font-weight:600; }
  a.secondary { font-weight:500; color:var(--muted); }
  .sep { color:var(--muted); margin:0 4px; font-weight:400; }
  .empty { color:var(--muted); margin:24px 8px; }
</style>
</head>
<body>
<header>
  <h1>${escapeHtml(opts.title)}</h1>
  <p class="meta">${escapeHtml(String(opts.records.length))} 条</p>
</header>
<main>
${empty || `<table><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table>`}
</main>
</body>
</html>`
}

/**
 * @param {{
 *   title: string,
 *   actionId: string,
 *   pageBase: string,
 *   record: Record<string, unknown>,
 *   model?: string,
 * }} opts
 */
export function renderFormHtml(opts) {
  const skip = new Set([
    'id',
    'create_uid',
    'write_uid',
    'create_date',
    'write_date',
    '__last_update',
  ])
  const entries = Object.entries(opts.record).filter(([k]) => !skip.has(k))
  const fields = entries
    .map(([k, v]) => {
      const text =
        v == null
          ? '—'
          : typeof v === 'boolean'
            ? v
              ? '是'
              : '否'
            : typeof v === 'object'
              ? JSON.stringify(v, null, 2)
              : String(v)
      return `<div class="field"><div class="label">${escapeHtml(k)}</div><div class="value">${escapeHtml(text)}</div></div>`
    })
    .join('\n')
  const back = `${opts.pageBase}/space-ui/${encodeURIComponent(opts.actionId)}`
  const name = String(opts.record.name || opts.record.title || opts.record.id || '')
  const isFlowdocEntry = String(opts.model || '').trim() === 'flowdoc.entry'
  const previewHref =
    isFlowdocEntry && flowdocEntryKey(opts.record)
      ? flowdocPreviewPath(flowdocEntryKey(opts.record), 'staging', opts.pageBase)
      : ''
  const readCta = previewHref
    ? `<p class="cta"><a class="primary" href="${previewHref}">打开文档</a></p>`
    : ''
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escapeHtml(name || opts.title)}</title>
<style>
  :root { color-scheme: light; --ink:#1a1d24; --muted:#5c6570; --line:#e3e6eb; --bg:#f7f8fa; --card:#fff; --accent:#2563eb; }
  * { box-sizing: border-box; }
  body { margin:0; font: 15px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  header { padding:14px 16px 10px; background:var(--card); border-bottom:1px solid var(--line); position:sticky; top:0; }
  a.back { color:var(--accent); text-decoration:none; font-size:14px; font-weight:600; }
  h1 { margin:8px 0 0; font-size:17px; font-weight:600; }
  main { padding:12px 16px 32px; display:flex; flex-direction:column; gap:10px; }
  .cta { margin:0; }
  a.primary { display:inline-flex; align-items:center; justify-content:center; min-height:44px; min-width:8rem; padding:0 16px; border-radius:10px; background:var(--accent); color:#fff; text-decoration:none; font-weight:600; }
  .field { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:12px 14px; }
  .label { font-size:12px; color:var(--muted); margin-bottom:4px; }
  .value { white-space:pre-wrap; word-break:break-word; }
</style>
</head>
<body>
<header>
  <a class="back" href="${back}">返回列表</a>
  <h1>${escapeHtml(name || opts.title)}</h1>
</header>
<main>
${readCta}
${fields || '<p class="value">没有字段。</p>'}
</main>
</body>
</html>`
}
