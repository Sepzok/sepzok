import { isBridgeSource } from './bridgeChannel.ts'
/**
 * Host-side vault for paired connections shared across light apps.
 * The publishing app is recorded by the host. Another app reads the payload
 * only after the user confirms.
 */

import { CONNECTIONS_SECRET_KEY, hostSecretGet, hostSecretSet } from './durableStore/secureKv.ts'
import { requestHostConfirm } from './hostDialog.ts'
import { t } from './i18n/runtime.ts'

export const CONNECTIONS_STORAGE_KEY = CONNECTIONS_SECRET_KEY

const KIND_RE = /^[a-z][a-z0-9-]{1,47}$/
const PAYLOAD_KEY_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/
const MAX_ITEMS = 32
const MAX_PAYLOAD_KEYS = 16
const MAX_VALUE_LEN = 2048
const MAX_LABEL = 48

export type ConnectionsBridgeMethod = 'publish' | 'list' | 'get' | 'revoke'

export interface ConnectionsBridgeRequest {
  source: 'sepzap-connections'
  type: 'request'
  id: number
  method: ConnectionsBridgeMethod
  params?: Record<string, unknown>
}

export interface ConnectionPublic {
  id: string
  kind: string
  label: string
  updatedAt: number
}

export interface ConnectionRecord extends ConnectionPublic {
  payload: Record<string, string>
  /** Host-recorded writer. Absent on rows saved before binding. */
  publisherAppId?: string
}

export type ConnectionSecretAction = 'get' | 'publish' | 'revoke'

type SecretConfirm = (
  action: ConnectionSecretAction,
  row: ConnectionPublic,
) => Promise<boolean>

let secretConfirmOverride: SecretConfirm | null = null

/** Tests install a resolver. Production uses the host confirm dialog. */
export function __setConnectionSecretConfirmForTests(
  confirm: SecretConfirm | null,
): void {
  secretConfirmOverride = confirm
}

const APP_ID_RE = /^[A-Za-z0-9._:-]{1,80}$/

function nowMs() {
  return Date.now()
}

function readConnectionsRaw(): string | null {
  return hostSecretGet(CONNECTIONS_STORAGE_KEY)
}

function writeConnectionsRaw(raw: string): void {
  hostSecretSet(CONNECTIONS_STORAGE_KEY, raw)
}

function clip(value: unknown, max: number) {
  return String(value ?? '')
    .trim()
    .slice(0, max)
}

function normalizeKind(value: unknown) {
  const kind = clip(value, 48)
  if (!KIND_RE.test(kind)) {
    throw new Error('连接种类无效')
  }
  return kind
}

function normalizeId(value: unknown, fallback: string) {
  const id = clip(value, 48) || fallback
  if (!KIND_RE.test(id)) {
    throw new Error('连接编号无效')
  }
  return id
}

function requireAppId(appId: string): string {
  const id = String(appId ?? '').trim()
  if (!APP_ID_RE.test(id)) throw new Error(t('errors.connections.needApp'))
  return id
}

function readPublisherAppId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const id = value.trim()
  return APP_ID_RE.test(id) ? id : undefined
}

function normalizePayload(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('连接内容无效')
  }
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!PAYLOAD_KEY_RE.test(key)) continue
    const text = clip(value, MAX_VALUE_LEN)
    if (!text) continue
    out[key] = text
    if (Object.keys(out).length >= MAX_PAYLOAD_KEYS) break
  }
  return out
}

function loadAll(): ConnectionRecord[] {
  const raw = readConnectionsRaw()
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    const out: ConnectionRecord[] = []
    for (const row of parsed) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue
      const rec = row as Partial<ConnectionRecord>
      try {
        out.push({
          id: normalizeId(rec.id, ''),
          kind: normalizeKind(rec.kind),
          label: clip(rec.label, MAX_LABEL) || normalizeKind(rec.kind),
          payload: normalizePayload(rec.payload || {}),
          publisherAppId: readPublisherAppId(rec.publisherAppId),
          updatedAt: Number(rec.updatedAt) || 0,
        })
      } catch {
        /* drop a corrupt row */
      }
      if (out.length >= MAX_ITEMS) break
    }
    return out
  } catch {
    return []
  }
}

function saveAll(rows: ConnectionRecord[]) {
  writeConnectionsRaw(JSON.stringify(rows.slice(0, MAX_ITEMS)))
}

function publicRow(row: ConnectionRecord): ConnectionPublic {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    updatedAt: row.updatedAt,
  }
}

/** Bridge result. The publisher id stays on the host record. */
function visibleRow(row: ConnectionRecord): ConnectionRecord {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    payload: row.payload,
    updatedAt: row.updatedAt,
  }
}

function confirmCopy(
  action: ConnectionSecretAction,
  label: string,
): { title: string; body: string } {
  if (action === 'publish') {
    return {
      title: t('errors.connections.publishConfirmTitle'),
      body: t('errors.connections.publishConfirmBody', { label }),
    }
  }
  if (action === 'revoke') {
    return {
      title: t('errors.connections.revokeConfirmTitle'),
      body: t('errors.connections.revokeConfirmBody', { label }),
    }
  }
  return {
    title: t('errors.connections.getConfirmTitle'),
    body: t('errors.connections.getConfirmBody', { label }),
  }
}

async function confirmSecret(
  action: ConnectionSecretAction,
  row: ConnectionPublic,
): Promise<boolean> {
  if (secretConfirmOverride) return secretConfirmOverride(action, row)
  const copy = confirmCopy(action, row.label || row.kind)
  return requestHostConfirm({
    title: copy.title,
    body: copy.body,
    confirmLabel: t('chrome.common.confirm'),
    cancelLabel: t('chrome.common.cancel'),
  })
}

function deniedError(action: ConnectionSecretAction): Error {
  if (action === 'publish') return new Error(t('errors.connections.publishDenied'))
  if (action === 'revoke') return new Error(t('errors.connections.revokeDenied'))
  return new Error(t('errors.connections.getDenied'))
}

export async function publishConnection(
  params: Record<string, unknown> = {},
  appId = '',
): Promise<{ id: string }> {
  const caller = requireAppId(appId)
  const kind = normalizeKind(params.kind)
  const id = normalizeId(params.id, kind)
  const label = clip(params.label, MAX_LABEL) || kind
  const payload = normalizePayload(params.payload)
  const existing = loadAll().find((row) => row.id === id)
  if (existing && existing.publisherAppId !== caller) {
    const ok = await confirmSecret('publish', publicRow(existing))
    if (!ok) throw deniedError('publish')
  }
  const next: ConnectionRecord = {
    id,
    kind,
    label,
    payload,
    publisherAppId: caller,
    updatedAt: nowMs(),
  }
  const rows = loadAll().filter((row) => row.id !== id)
  rows.unshift(next)
  saveAll(rows)
  return { id }
}

export function listConnections(params: Record<string, unknown> = {}): {
  items: ConnectionPublic[]
} {
  const kind = clip(params.kind, 48)
  if (kind && !KIND_RE.test(kind)) {
    throw new Error('连接种类无效')
  }
  const items = loadAll()
    .filter((row) => !kind || row.kind === kind)
    .map(publicRow)
  return { items }
}

export async function getConnection(
  params: Record<string, unknown> = {},
  appId = '',
): Promise<ConnectionRecord | null> {
  const caller = requireAppId(appId)
  const id = clip(params.id, 48)
  if (!id) throw new Error('需要连接编号')
  const row = loadAll().find((item) => item.id === id)
  if (!row) return null
  if (row.publisherAppId === caller || Object.keys(row.payload).length === 0) {
    return visibleRow(row)
  }
  const ok = await confirmSecret('get', publicRow(row))
  if (!ok) throw deniedError('get')
  return visibleRow(row)
}

export async function revokeConnection(
  params: Record<string, unknown> = {},
  appId = '',
): Promise<{ ok: true }> {
  const caller = requireAppId(appId)
  const id = clip(params.id, 48)
  if (!id) throw new Error('需要连接编号')
  const rows = loadAll()
  const row = rows.find((item) => item.id === id)
  if (row && row.publisherAppId !== caller) {
    const ok = await confirmSecret('revoke', publicRow(row))
    if (!ok) throw deniedError('revoke')
  }
  saveAll(rows.filter((item) => item.id !== id))
  return { ok: true }
}

export function isConnectionsBridgeRequest(
  data: unknown,
): data is ConnectionsBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as ConnectionsBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-connections') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleConnectionsBridgeRequest(
  req: ConnectionsBridgeRequest,
  appId = '',
): Promise<unknown> {
  const params = req.params && typeof req.params === 'object' ? req.params : {}
  if (req.method === 'publish') return publishConnection(params, appId)
  if (req.method === 'list') return listConnections(params)
  if (req.method === 'get') return getConnection(params, appId)
  if (req.method === 'revoke') return revokeConnection(params, appId)
  throw new Error(`未知连接簿方法：${req.method}`)
}
