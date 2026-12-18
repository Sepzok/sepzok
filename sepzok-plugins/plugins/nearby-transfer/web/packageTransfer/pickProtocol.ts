/** One-to-one nearby pick: catalog and pick messages after join. Never a public shelf. */

import { t } from '../../../../src/lib/i18n/runtime.ts'
import {
  TRANSFER_JOIN_TEXT_PREFIX,
  type NearbyPickApp,
  type TransferJoinPayload,
} from '../../../../src/lib/transferTypes.ts'

export type { NearbyPickApp }

export const PICK_KIND = 'pick'

/** Wire TransferKind for light-app packages (legacy APKs still say sepzok-app). */
export function isPackageTransferKind(kind: string | undefined): boolean {
  return kind === 'pocket-app' || kind === 'sepzok-app' || kind === 'pick'
}

export const NEARBY_PICK_MAX_APPS = 80

export function catalogAppsFromList(
  apps: Array<{ id?: string; name?: string; version?: string; role?: string }>,
): NearbyPickApp[] {
  const out: NearbyPickApp[] = []
  for (const row of apps) {
    if (row.role === 'home') continue
    const id = String(row.id || '').trim()
    const name = String(row.name || id).trim()
    if (!id || !name) continue
    const item: NearbyPickApp = { id, name }
    const version = String(row.version || '').trim()
    if (version) item.version = version
    out.push(item)
    if (out.length >= NEARBY_PICK_MAX_APPS) break
  }
  return out
}

export function parseCatalogMessage(raw: unknown): NearbyPickApp[] | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  if (rec.type !== 'catalog') return null
  if (!Array.isArray(rec.apps)) return null
  return catalogAppsFromList(
    rec.apps.map((row) =>
      row && typeof row === 'object'
        ? (row as { id?: string; name?: string; version?: string })
        : {},
    ),
  )
}

export function parsePickMessage(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  if (rec.type !== 'pick') return null
  const id = typeof rec.id === 'string' ? rec.id.trim() : ''
  return id || null
}

export function catalogMessage(apps: NearbyPickApp[]): {
  type: 'catalog'
  apps: NearbyPickApp[]
} {
  return { type: 'catalog', apps }
}

export function pickMessage(id: string): { type: 'pick'; id: string } {
  return { type: 'pick', id: id.trim() }
}

const JOIN_TEXT_PREFIXES = [
  TRANSFER_JOIN_TEXT_PREFIX,
  'sepzap-transfer:v1:',
] as const

function decodeJoinJson(joinText: string): Record<string, unknown> {
  const raw = joinText.trim()
  const prefix = JOIN_TEXT_PREFIXES.find((p) => raw.startsWith(p))
  if (!prefix) {
    throw new Error(t('errors.transfer.joinTextRequired'))
  }
  const b64 = raw
    .slice(prefix.length)
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  const json = JSON.parse(atob(pad)) as unknown
  if (!json || typeof json !== 'object') {
    throw new Error(t('errors.transfer.joinInvalid'))
  }
  return json as Record<string, unknown>
}

/** Decode a nearby join payload. Throws if the text is not a transfer join. */
export function decodeTransferJoin(joinText: string): TransferJoinPayload {
  let rec: Record<string, unknown>
  try {
    rec = decodeJoinJson(joinText)
  } catch (err) {
    if (err instanceof Error && err.message === t('errors.transfer.joinTextRequired')) {
      throw err
    }
    throw new Error(t('errors.transfer.joinInvalid'))
  }
  const host = typeof rec.host === 'string' ? rec.host.trim() : ''
  const port = typeof rec.port === 'number' ? rec.port : Number(rec.port)
  const transferId = typeof rec.transferId === 'string' ? rec.transferId.trim() : ''
  const token = typeof rec.token === 'string' ? rec.token.trim() : ''
  const fileName = typeof rec.fileName === 'string' ? rec.fileName.trim() : ''
  const totalBytes =
    typeof rec.totalBytes === 'number' ? rec.totalBytes : Number(rec.totalBytes)
  const sha256 = typeof rec.sha256 === 'string' ? rec.sha256 : ''
  if (!host || !Number.isFinite(port) || port <= 0 || !transferId || !token) {
    throw new Error(t('errors.transfer.joinInvalid'))
  }
  const payload: TransferJoinPayload = {
    v: 1,
    host,
    port,
    transferId,
    token,
    fileName: fileName || 'file',
    totalBytes: Number.isFinite(totalBytes) ? totalBytes : 0,
    sha256,
  }
  if (
    rec.kind === 'file' ||
    rec.kind === 'pocket-app' ||
    rec.kind === 'sepzok-app' ||
    rec.kind === 'pick'
  ) {
    // Wire contract is pocket-app; older APKs still send sepzok-app.
    payload.kind = rec.kind === 'sepzok-app' ? 'pocket-app' : rec.kind
  }
  if (typeof rec.mime === 'string' && rec.mime.trim()) {
    payload.mime = rec.mime.trim()
  }
  return payload
}

/** Read kind from join text before connecting. */
export function peekJoinKind(joinText: string): string | undefined {
  try {
    return decodeTransferJoin(joinText).kind
  } catch {
    return undefined
  }
}
