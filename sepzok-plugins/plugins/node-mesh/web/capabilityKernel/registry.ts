/**
 * Device-slot registry. The JSON file is the only source.
 * A missing or invalid field fails at load; nothing is filled in.
 */
import raw from './registry-v2.json' with { type: 'json' }
import type {
  BlobField,
  CapabilityRow,
  ConsentLevel,
  DeliveryHome,
  RouteStrategy,
  ShareClass,
  TransportKind,
} from './contract.ts'

const SHARE: readonly ShareClass[] = ['compute', 'sensor', 'session', 'module', 'app']
const CONSENT: readonly ConsentLevel[] = ['none', 'confirm', 'gesture']
const DELIVERY: readonly DeliveryHome[] = ['initiator', 'runtime', 'chosen']
const TRANSPORT: readonly TransportKind[] = ['rpc', 'session', 'todo']
const ROUTE: readonly RouteStrategy[] = [
  'localFirst',
  'localDefaultSwitchable',
  'includeLocalInPick',
  'explicit',
]

function oneOf<T extends string>(value: unknown, allowed: readonly T[], label: string, id: string): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T
  }
  throw new Error(`能力登记行${label}无效：${id || '(无 id)'}`)
}

function parseBlob(value: unknown, id: string): BlobField {
  if (!value || typeof value !== 'object') {
    throw new Error(`能力登记行二进制字段无效：${id}`)
  }
  const rec = value as Record<string, unknown>
  if (typeof rec.field !== 'string' || rec.field.length === 0) {
    throw new Error(`能力登记行二进制字段名无效：${id}`)
  }
  if (typeof rec.contentType !== 'string' || rec.contentType.length === 0) {
    throw new Error(`能力登记行内容类型无效：${id}`)
  }
  return { field: rec.field, contentType: rec.contentType }
}

function parseRow(value: unknown): CapabilityRow {
  if (!value || typeof value !== 'object') throw new Error('能力登记行不是对象')
  const rec = value as Record<string, unknown>
  const id = typeof rec.id === 'string' ? rec.id.trim() : ''
  if (!id) throw new Error('能力登记行缺少 id')
  if (!Array.isArray(rec.sessionFreeMethods) || rec.sessionFreeMethods.some((m) => typeof m !== 'string')) {
    throw new Error(`能力登记行 sessionFreeMethods 无效：${id}`)
  }
  if (!Array.isArray(rec.blobFields)) {
    throw new Error(`能力登记行 blobFields 无效：${id}`)
  }
  return {
    id,
    shareClass: oneOf(rec.shareClass, SHARE, '分享类别', id),
    consent: oneOf(rec.consent, CONSENT, '同意等级', id),
    sessionFreeMethods: rec.sessionFreeMethods as string[],
    delivery: oneOf(rec.delivery, DELIVERY, '交付落点', id),
    transport: oneOf(rec.transport, TRANSPORT, '传输形态', id),
    route: oneOf(rec.route, ROUTE, '路由策略', id),
    blobFields: rec.blobFields.map((item) => parseBlob(item, id)),
  }
}

if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { rows?: unknown }).rows)) {
  throw new Error('能力登记册缺少 rows')
}

export const CAPABILITY_REGISTRY: readonly CapabilityRow[] = (raw as { rows: unknown[] }).rows.map(parseRow)

const byId = new Map(CAPABILITY_REGISTRY.map((row) => [row.id, row]))

export function capabilityRow(id: string): CapabilityRow | undefined {
  return byId.get(id)
}

export function capabilityRowsByShareClass(shareClass: ShareClass): readonly CapabilityRow[] {
  return CAPABILITY_REGISTRY.filter((row) => row.shareClass === shareClass)
}
