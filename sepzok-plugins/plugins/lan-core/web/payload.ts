import {
  LAN_JOIN_TEXT_PREFIX,
  type LanJoinPayload,
} from './types'
import { t } from '../../../src/lib/i18n/runtime.ts'

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  if (typeof btoa !== 'function') {
    throw new Error(t('errors.lan.noBtoa'))
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4))
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + pad
  if (typeof atob !== 'function') {
    throw new Error(t('errors.lan.noAtob'))
  }
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function encodeJoinText(payload: LanJoinPayload): string {
  const json = JSON.stringify(payload)
  const bytes = new TextEncoder().encode(json)
  return `${LAN_JOIN_TEXT_PREFIX}${bytesToBase64Url(bytes)}`
}

export function isLanJoinPayload(value: unknown): value is LanJoinPayload {
  if (!value || typeof value !== 'object') return false
  const p = value as LanJoinPayload
  return (
    p.v === 1 &&
    typeof p.host === 'string' &&
    p.host.length > 0 &&
    typeof p.port === 'number' &&
    Number.isInteger(p.port) &&
    p.port > 0 &&
    p.port <= 65535 &&
    typeof p.roomId === 'string' &&
    p.roomId.length > 0 &&
    typeof p.appId === 'string' &&
    p.appId.length > 0 &&
    typeof p.token === 'string' &&
    p.token.length > 0
  )
}

/**
 * Parse joinText / JSON string / object into LanJoinPayload.
 * roomCode alone is not a portable join key.
 */
export function parseJoinInput(input: {
  joinPayload?: unknown
  joinText?: unknown
  roomCode?: unknown
}): LanJoinPayload {
  if (input.joinPayload != null) {
    let raw = input.joinPayload
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw) as unknown
      } catch {
        throw new Error(t('errors.lan.joinPayloadInvalidJson'))
      }
    }
    if (!isLanJoinPayload(raw)) {
      throw new Error(t('errors.lan.joinPayloadMissingFields'))
    }
    return raw
  }

  if (typeof input.joinText === 'string' && input.joinText.trim()) {
    return parseJoinText(input.joinText.trim())
  }

  if (typeof input.roomCode === 'string' && input.roomCode.trim()) {
    const code = input.roomCode.trim()
    if (code.startsWith(LAN_JOIN_TEXT_PREFIX)) {
      return parseJoinText(code)
    }
    throw new Error(t('errors.lan.roomCodeNotPortable'))
  }

  throw new Error(t('errors.lan.joinNeedsPayloadOrText'))
}

export function parseJoinText(text: string): LanJoinPayload {
  const trimmed = text.trim()
  if (!trimmed.startsWith(LAN_JOIN_TEXT_PREFIX)) {
    // Allow raw JSON join payload as paste convenience
    try {
      const raw = JSON.parse(trimmed) as unknown
      if (isLanJoinPayload(raw)) return raw
    } catch {
      /* fall through */
    }
    throw new Error(t('errors.lan.joinTextInvalidFormat'))
  }
  const b64 = trimmed.slice(LAN_JOIN_TEXT_PREFIX.length)
  let json: string
  try {
    json = new TextDecoder().decode(base64UrlToBytes(b64))
  } catch {
    throw new Error(t('errors.lan.joinTextDecodeFailed'))
  }
  let raw: unknown
  try {
    raw = JSON.parse(json) as unknown
  } catch {
    throw new Error(t('errors.lan.joinTextInnerJsonInvalid'))
  }
  if (!isLanJoinPayload(raw)) {
    throw new Error(t('errors.lan.joinTextMissingFields'))
  }
  return raw
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length
}
