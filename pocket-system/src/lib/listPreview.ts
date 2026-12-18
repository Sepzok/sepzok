import { isBridgeSource } from './bridgeChannel.ts'
import { getApp, putApp } from './db.ts'
import type { AppListPreview, PocketApp } from '../types.ts'

import { LIST_PREVIEW_MAX_CHARS } from './library/conversationMeta.ts'
export { LIST_PREVIEW_MAX_CHARS }

export type ListPreviewBridgeMethod = 'set' | 'get' | 'clear'

export interface ListPreviewBridgeRequest {
  source: 'sepzap-list-preview'
  type: 'request'
  id: number
  method: ListPreviewBridgeMethod
  params?: Record<string, unknown>
}

export function isListPreviewBridgeRequest(
  data: unknown,
): data is ListPreviewBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as ListPreviewBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-list-preview') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

function stripMarkup(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Accept only a plain-text `{ text, at? }` payload.
 * Structured HTML (`html` without `text`) is rejected.
 */
export function normalizeListPreview(
  input: unknown,
  now = Date.now(),
): AppListPreview | null {
  if (input == null || typeof input !== 'object' || Array.isArray(input)) {
    return null
  }
  const rec = input as Record<string, unknown>
  if ('html' in rec && rec.text == null) return null
  if (rec.text != null && typeof rec.text !== 'string') return null
  const text = stripMarkup(typeof rec.text === 'string' ? rec.text : '')
  if (!text) return null
  const clipped =
    text.length > LIST_PREVIEW_MAX_CHARS
      ? text.slice(0, LIST_PREVIEW_MAX_CHARS)
      : text
  const at =
    typeof rec.at === 'number' && Number.isFinite(rec.at) ? rec.at : now
  return { text: clipped, at }
}

function callerPassedAt(input: unknown): boolean {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const at = (input as Record<string, unknown>).at
  return typeof at === 'number' && Number.isFinite(at)
}

/**
 * Same text without an explicit `at` keeps the stored timestamp so opening
 * an app (boot republish) does not make the home row look newly edited.
 */
export function resolveListPreviewSet(
  current: AppListPreview | undefined,
  input: unknown,
  now = Date.now(),
): AppListPreview | null {
  const next = normalizeListPreview(input, now)
  if (!next) return null
  if (!current || current.text !== next.text || callerPassedAt(input)) {
    return next
  }
  return { text: current.text, at: current.at }
}

/** Patch listPreview without bumping updatedAt. */
export function withListPreview(
  app: PocketApp,
  preview: AppListPreview | null,
): PocketApp {
  if (!preview) {
    if (!app.listPreview) return app
    const { listPreview: _drop, ...rest } = app
    return rest
  }
  return { ...app, listPreview: preview }
}

export function homeListSubtitle(
  app: Pick<PocketApp, 'listPreview' | 'description'>,
  fallback: string,
): string {
  const live = app.listPreview?.text?.trim()
  if (live) return live
  const desc = app.description?.trim()
  if (desc) return desc
  return fallback
}

export function homeListTime(
  app: Pick<PocketApp, 'listPreview' | 'updatedAt'>,
): number {
  const at = app.listPreview?.at
  if (typeof at === 'number' && Number.isFinite(at) && at > 0) return at
  return app.updatedAt
}

/** Clear home-list previews for many apps. Returns how many records changed. */
export async function clearListPreviews(ids: string[]): Promise<number> {
  const unique = [...new Set(ids.filter(Boolean))]
  let count = 0
  for (const id of unique) {
    const app = await getApp(id)
    if (!app?.listPreview) continue
    await putApp(withListPreview(app, null))
    count += 1
  }
  return count
}

/** Preview session: accept the same payload, never write the real app record. */
export function handlePreviewListPreviewBridgeRequest(
  req: ListPreviewBridgeRequest,
): unknown {
  switch (req.method) {
    case 'set': {
      const next = resolveListPreviewSet(undefined, req.params)
      if (!next) throw new Error('需要非空 text')
      return next
    }
    case 'get':
      return null
    case 'clear':
      return { ok: true }
    default:
      throw new Error(
        `未知列表摘要方法：${String((req as ListPreviewBridgeRequest).method)}`,
      )
  }
}

export async function handleListPreviewBridgeRequest(
  appId: string,
  req: ListPreviewBridgeRequest,
): Promise<unknown> {
  const app = await getApp(appId)
  if (!app) throw new Error('应用不存在')
  switch (req.method) {
    case 'set': {
      const next = resolveListPreviewSet(app.listPreview, req.params)
      if (!next) throw new Error('需要非空 text')
      if (
        app.listPreview?.text === next.text &&
        app.listPreview?.at === next.at
      ) {
        return next
      }
      await putApp(withListPreview(app, next))
      return next
    }
    case 'get':
      return app.listPreview ?? null
    case 'clear': {
      if (app.listPreview) await putApp(withListPreview(app, null))
      return { ok: true }
    }
    default:
      throw new Error(
        `未知列表摘要方法：${String((req as ListPreviewBridgeRequest).method)}`,
      )
  }
}
