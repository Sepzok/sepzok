/**
 * Share payload between cloud-todo-store and cloud-todo-client.
 * No API root — peer must already add the same My service.
 */
export const CLOUD_TODO_SHARE_PREFIX = 'sepzok-cloud-todo:v1:'

export type CloudTodoShareDraft = {
  fnId: string
  label?: string
}

export type ParseCloudTodoShareResult =
  | { ok: true; draft: CloudTodoShareDraft; matchedText: string }
  | { ok: false; error: string }

const FN_ID_RE = /^fn_[A-Za-z0-9_-]{8,40}$/

export function encodeCloudTodoShare(draft: CloudTodoShareDraft): string {
  const fnId = String(draft.fnId || '').trim()
  if (!FN_ID_RE.test(fnId)) throw new Error('cloud todo: bad fnId')
  const body: Record<string, string> = {
    sepzokCloudTodo: 'v1',
    fnId,
  }
  const label = (draft.label || '').trim().slice(0, 40)
  if (label) body.label = label
  return CLOUD_TODO_SHARE_PREFIX + JSON.stringify(body)
}

export function parseCloudTodoShare(raw: string): ParseCloudTodoShareResult {
  const text = String(raw || '').trim()
  if (!text) return { ok: false, error: 'empty' }
  let jsonText = text
  if (text.startsWith(CLOUD_TODO_SHARE_PREFIX)) {
    jsonText = text.slice(CLOUD_TODO_SHARE_PREFIX.length)
  } else if (!text.startsWith('{')) {
    return { ok: false, error: 'not cloud todo share' }
  }
  try {
    const o = JSON.parse(jsonText) as Record<string, unknown>
    if (o.sepzokCloudTodo !== 'v1') return { ok: false, error: 'bad version' }
    const fnId = typeof o.fnId === 'string' ? o.fnId.trim() : ''
    if (!FN_ID_RE.test(fnId)) return { ok: false, error: 'bad fnId' }
    const label =
      typeof o.label === 'string' ? o.label.trim().slice(0, 40) : undefined
    const draft = label ? { fnId, label } : { fnId }
    return {
      ok: true,
      draft,
      matchedText: encodeCloudTodoShare(draft),
    }
  } catch {
    return { ok: false, error: 'invalid json' }
  }
}

export function looksLikeCloudTodoShare(raw: string): boolean {
  return parseCloudTodoShare(raw).ok
}
