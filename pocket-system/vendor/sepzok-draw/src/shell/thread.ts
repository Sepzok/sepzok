import type { DrawDoc } from '../doc/types.ts'

export type ThreadMsg = {
  role: 'user' | 'assistant'
  text: string
  at?: number
  retry?: boolean
  resume?: boolean
  live?: boolean
}

const VISIBLE_MAX = 40

export function threadKey(doc: DrawDoc): string {
  return `sepzok-draw.thread.v1:${doc.kind}:${doc.name}:${doc.width}x${doc.height}`
}

export function loadThread(doc: DrawDoc): ThreadMsg[] {
  try {
    const raw = localStorage.getItem(threadKey(doc))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((row): row is ThreadMsg => {
        if (!row || typeof row !== 'object') return false
        const item = row as ThreadMsg
        return (item.role === 'user' || item.role === 'assistant') && typeof item.text === 'string'
      })
      .slice(-VISIBLE_MAX)
  } catch {
    return []
  }
}

export function saveThread(doc: DrawDoc, thread: ThreadMsg[]): void {
  try {
    localStorage.setItem(
      threadKey(doc),
      JSON.stringify(thread.filter((row) => !row.live).slice(-VISIBLE_MAX)),
    )
  } catch {
    /* quota / private mode */
  }
}

export function visibleHistory(thread: ThreadMsg[]): Array<{ role: 'user' | 'assistant'; text: string }> {
  return thread.filter((row) => !row.retry && !row.live).slice(-16)
}

export function lastUserText(thread: ThreadMsg[], fallback: string): string {
  if (fallback.trim()) return fallback
  for (let i = thread.length - 1; i >= 0; i -= 1) {
    if (thread[i]!.role === 'user') return thread[i]!.text
  }
  return ''
}
