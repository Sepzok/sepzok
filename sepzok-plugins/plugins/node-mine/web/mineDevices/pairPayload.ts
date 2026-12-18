/**
 * Pairing text for 「我的」device join (QR + paste share the same string).
 * Prefix: sepzok-device:v1: + JSON { sepzokDevice, deviceId, name?, origin?, anonymousId? }
 *
 * Only for mine-circle join (proposeMineJoin). Linked / stranger pair-codes
 * must not parse as this payload.
 */
import { pickFriendlyDeviceName } from '../../../node-nearby/web/friendlyDeviceName.ts'
import { MINE_DEVICE_PAIR_PREFIX } from '../../../../src/lib/mineBridge.ts'
export { MINE_DEVICE_PAIR_PREFIX }
import type { MineDevicePairDraft, ParseMineDevicePairResult } from '../../../../src/lib/mineBridge.ts'
export type { MineDevicePairDraft, ParseMineDevicePairResult } from '../../../../src/lib/mineBridge.ts'

export const MINE_DEVICE_PAIR_VERSION = 'v1' as const





export function encodeMineDevicePairPayload(
  draft: MineDevicePairDraft,
): string {
  const deviceId = String(draft.deviceId || '').trim()
  if (!deviceId) throw new Error('mine device pair: deviceId required')
  const body: Record<string, string> = {
    sepzokDevice: MINE_DEVICE_PAIR_VERSION,
    deviceId,
  }
  const name = String(draft.suggestedName || '').trim().slice(0, 64)
  if (name) body.name = name
  const origin = String(draft.origin || '')
    .trim()
    .replace(/\/+$/, '')
  if (origin) body.origin = origin
  const anonymousId = String(draft.anonymousId || '').trim()
  if (anonymousId) body.anonymousId = anonymousId
  return MINE_DEVICE_PAIR_PREFIX + JSON.stringify(body)
}

function parseBody(raw: unknown): MineDevicePairDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw as Record<string, unknown>
  const ver = typeof o.sepzokDevice === 'string' ? o.sepzokDevice.trim() : ''
  if (ver !== MINE_DEVICE_PAIR_VERSION) return null
  const deviceId = typeof o.deviceId === 'string' ? o.deviceId.trim() : ''
  if (!deviceId) return null
  const origin =
    typeof o.origin === 'string' && o.origin.trim()
      ? o.origin.trim().replace(/\/+$/, '')
      : undefined
  const anonymousId =
    typeof o.anonymousId === 'string' && o.anonymousId.trim()
      ? o.anonymousId.trim()
      : undefined
  const rawName = typeof o.name === 'string' ? o.name.trim().slice(0, 64) : ''
  const suggestedName =
    pickFriendlyDeviceName({
      candidates: [rawName],
      rejectIds: [deviceId, anonymousId],
      skipShortCode: true,
      fallback: '设备',
    }) || '设备'
  return {
    deviceId,
    suggestedName,
    ...(origin ? { origin } : {}),
    ...(anonymousId ? { anonymousId } : {}),
  }
}

export function looksLikeMineDevicePair(raw: string): boolean {
  return String(raw || '')
    .trim()
    .includes(MINE_DEVICE_PAIR_PREFIX)
}

export function parseMineDevicePairPayload(
  raw: string,
): ParseMineDevicePairResult {
  const text = String(raw || '').trim()
  if (!text) return { ok: false, error: 'empty' }
  const idx = text.indexOf(MINE_DEVICE_PAIR_PREFIX)
  if (idx < 0) return { ok: false, error: 'not_mine_device_pair' }
  const matchedText = text.slice(idx).trim()
  const jsonPart = matchedText.slice(MINE_DEVICE_PAIR_PREFIX.length)
  try {
    const draft = parseBody(JSON.parse(jsonPart) as unknown)
    if (!draft) return { ok: false, error: 'bad_body' }
    return { ok: true, draft, matchedText }
  } catch {
    return { ok: false, error: 'bad_json' }
  }
}

/** Build the string this installation shows for others to scan / paste. */
export function buildLocalMineDevicePairText(input: {
  deviceId: string
  suggestedName: string
  origin?: string
  anonymousId?: string
}): string {
  return encodeMineDevicePairPayload({
    deviceId: input.deviceId,
    suggestedName: input.suggestedName,
    origin: input.origin,
    anonymousId: input.anonymousId,
  })
}
