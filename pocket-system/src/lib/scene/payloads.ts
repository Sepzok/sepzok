import type {
  PortDecl,
  PortHostNotice,
  PortPayload,
  PortPayloadType,
} from './types'

export function validatePortPayload(
  decl: PortDecl,
  payload: PortPayload,
): void {
  if (payload.type !== decl.payloadType) {
    throw new Error(
      `端口 ${decl.id} 需要类型 ${decl.payloadType}，收到 ${payload.type}`,
    )
  }
  switch (payload.type) {
    case 'text':
      if (typeof payload.text !== 'string') {
        throw new Error(`端口 ${decl.id}：text 无效`)
      }
      break
    case 'url':
      if (typeof payload.url !== 'string' || !payload.url.trim()) {
        throw new Error(`端口 ${decl.id}：url 无效`)
      }
      break
    case 'image':
      if (!payload.dataUrl?.trim() || !payload.mimeType?.trim()) {
        throw new Error(`端口 ${decl.id}：image 无效`)
      }
      break
    case 'sharePayload':
      if (!payload.mimeType?.trim()) {
        throw new Error(`端口 ${decl.id}：sharePayload.mimeType 无效`)
      }
      break
    case 'periodRef':
      if (!payload.periodId?.trim()) {
        throw new Error(`端口 ${decl.id}：periodId 无效`)
      }
      break
    case 'data':
      if (!payload.mimeType?.trim() || !payload.json || typeof payload.json !== 'object') {
        throw new Error(`端口 ${decl.id}：data 载荷无效`)
      }
      if (decl.mimeType && payload.mimeType !== decl.mimeType) {
        throw new Error(
          `端口 ${decl.id}：需要 mimeType ${decl.mimeType}，收到 ${payload.mimeType}`,
        )
      }
      break
    default:
      throw new Error(`未知载荷类型`)
  }
}

export function portsCompatible(from: PortDecl, to: PortDecl): boolean {
  if (from.direction !== 'output' || to.direction !== 'input') return false
  if (from.payloadType !== to.payloadType) return false
  if (from.payloadType === 'data') {
    return Boolean(from.mimeType && to.mimeType && from.mimeType === to.mimeType)
  }
  return true
}

export function isPortPayloadType(v: unknown): v is PortPayloadType {
  return (
    v === 'text' ||
    v === 'url' ||
    v === 'image' ||
    v === 'sharePayload' ||
    v === 'periodRef' ||
    v === 'data'
  )
}

export const HANDLER_SOURCE_MAX_BYTES = 16 * 1024

export function parsePortHandlerPath(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null || raw === '') return null
  if (typeof raw !== 'string') return undefined
  const p = raw.trim().replace(/^\.\//, '')
  if (
    !p ||
    p.length > 180 ||
    p.includes('..') ||
    p.includes('\\') ||
    p.startsWith('/') ||
    !/\.js$/i.test(p)
  ) {
    return undefined
  }
  return p
}

export function parsePortHostNotice(raw: unknown): PortHostNotice | null | undefined {
  if (raw === undefined || raw === null || raw === '') return null
  if (raw === 'offer-open' || raw === 'none') return raw
  return undefined
}

export function normalizePortDecl(raw: unknown): PortDecl | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = typeof o.id === 'string' ? o.id.trim() : ''
  const direction = o.direction === 'input' || o.direction === 'output' ? o.direction : null
  if (!id || !direction || !isPortPayloadType(o.payloadType)) return null
  const decl: PortDecl = {
    id,
    direction,
    payloadType: o.payloadType,
  }
  if (typeof o.mimeType === 'string' && o.mimeType.trim()) {
    decl.mimeType = o.mimeType.trim()
  }
  if (o.from === 'os-share') decl.from = 'os-share'
  if (typeof o.label === 'string' && o.label.trim()) decl.label = o.label.trim()
  if (decl.payloadType === 'data' && !decl.mimeType) return null
  if ('handler' in o) {
    const handler = parsePortHandlerPath(o.handler)
    if (handler === undefined) return null
    if (handler) {
      if (direction !== 'input') return null
      decl.handler = handler
    }
  }
  if ('hostNotice' in o) {
    const notice = parsePortHostNotice(o.hostNotice)
    if (notice === undefined) return null
    if (notice) decl.hostNotice = notice
  }
  return decl
}

export function normalizePorts(raw: unknown): PortDecl[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: PortDecl[] = []
  for (const item of raw) {
    const d = normalizePortDecl(item)
    if (d) out.push(d)
  }
  return out.length ? out : undefined
}

export function normalizePackageKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const key = raw.trim()
  if (!key || /\s/.test(key) || key.length > 128) return null
  return key
}

export function normalizePackageVersion(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const v = raw.trim()
  if (!v || v.length > 32) return null
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(v)) return null
  return v
}

export const PORT_PAYLOAD_MAX_BYTES = 64 * 1024

export function portPayloadByteLength(payload: PortPayload): number {
  return new TextEncoder().encode(JSON.stringify(payload)).length
}

export function assertPortPayloadSize(payload: PortPayload): void {
  const n = portPayloadByteLength(payload)
  if (n > PORT_PAYLOAD_MAX_BYTES) {
    throw new Error(`端口载荷过大（${n} 字节，上限 ${PORT_PAYLOAD_MAX_BYTES}）`)
  }
}
