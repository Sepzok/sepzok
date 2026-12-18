import { hasNativeHostRpc, invokeNativeHostRpc } from '../nativeHostBridge.ts'
import type { NetworkAuditEntry } from './types.ts'

type Envelope = {
  ok?: boolean
  status?: number
  body?: {
    blocked?: boolean
    entries?: unknown
    error?: string
  }
}

function callNative(method: string, body: Record<string, unknown>): Envelope | null {
  if (!hasNativeHostRpc('networkAuditRpc')) return null
  try {
    const raw = invokeNativeHostRpc('networkAuditRpc', method, JSON.stringify(body))
    if (raw == null) return null
    const parsed = JSON.parse(raw) as Envelope
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function syncNetworkBlockedToNative(blocked: boolean): void {
  callNative('setBlocked', { blocked })
}

export function readNativeNetworkAuditTail(): NetworkAuditEntry[] {
  const env = callNative('tail', {})
  const rows = env?.body?.entries
  if (!Array.isArray(rows)) return []
  const out: NetworkAuditEntry[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const item = row as NetworkAuditEntry
    if (
      typeof item.id === 'string' &&
      typeof item.ts === 'number' &&
      typeof item.method === 'string' &&
      typeof item.url === 'string'
    ) {
      out.push({
        id: item.id,
        ts: item.ts,
        method: item.method,
        url: item.url,
        source: 'native',
        outcome:
          item.outcome === 'blocked' || item.outcome === 'error'
            ? item.outcome
            : 'ok',
        status: typeof item.status === 'number' ? item.status : undefined,
        error: typeof item.error === 'string' ? item.error : undefined,
        kind: 'http',
      })
    }
  }
  return out
}

export function clearNativeNetworkAudit(): void {
  callNative('clear', {})
}
