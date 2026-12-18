import { isBridgeSource } from './bridgeChannel.ts'
import type { PocketApp } from '../types.ts'
import {
  classifyDisplayScanPayload,
  currentCastBridge,
} from './castBridge.ts'
import {
  looksLikeMineConnect,
  type MineConnectDraft,
} from './cloud/mineConnect.ts'
import {
  currentMineBridge,
  looksLikeMineDevicePair,
  parseMineDevicePairPayload,
  type MineDevicePairDraft,
} from './mineBridge.ts'
import { currentTransferBridge, nearbyTransferShipped } from './transferBridge.ts'

export const ACCEPT_SCAN_PREFIX_MAX = 96
export const ACCEPT_SCAN_PREFIXES_MAX = 8

export type HostScanKind =
  | 'display'
  | 'transfer'
  | 'lan'
  | 'mine'
  | 'mineDevice'
  | 'app'

export type ClassifiedHostScan =
  | { kind: 'display'; code: string; rawValue: string }
  | { kind: 'transfer'; rawValue: string }
  | { kind: 'lan'; rawValue: string }
  | { kind: 'mineDevice'; rawValue: string; draft: MineDevicePairDraft }
  | { kind: 'mine'; rawValue: string; draft: MineConnectDraft }
  | { kind: 'app'; rawValue: string }
  | { kind: 'unknown'; rawValue: string }

export type HostScanAction =
  | { kind: 'display'; code: string }
  | { kind: 'transfer'; joinText: string }
  | { kind: 'mineDevice'; draft: MineDevicePairDraft; rawValue: string }
  | { kind: 'mine'; draft: MineConnectDraft; rawValue: string }
  | { kind: 'openApp'; appId: string; rawValue: string; scanKind: HostScanKind }
  | { kind: 'unknown' }

export interface AcceptScan {
  prefixes: string[]
}

export type PendingScan = {
  rawValue: string
  kind: HostScanKind
}

export type ScanBridgeMethod = 'getPending' | 'consume'

export interface ScanBridgeRequest {
  source: 'sepzap-scan'
  type: 'request'
  id: number
  method: ScanBridgeMethod
  params?: Record<string, unknown>
}

const TRANSFER_PREFIX = 'sepzok-transfer:v1:'
const LAN_PREFIX = 'sepzap-lan:v1:'

const LAN_IDS = ['demo-lan-room'] as const

let pending: { appId: string; scan: PendingScan } | null = null

export function classifyHostScan(raw: string): ClassifiedHostScan {
  const rawValue = String(raw || '').trim()
  if (!rawValue) return { kind: 'unknown', rawValue }

  const display = classifyDisplayScanPayload(rawValue)
  if (display.kind === 'display') {
    return { kind: 'display', code: display.code, rawValue }
  }
  if (rawValue.startsWith(TRANSFER_PREFIX)) {
    return { kind: 'transfer', rawValue }
  }
  if (rawValue.startsWith(LAN_PREFIX)) {
    return { kind: 'lan', rawValue }
  }
  if (looksLikeMineDevicePair(rawValue)) {
    const parsed = parseMineDevicePairPayload(rawValue)
    if (parsed.ok) {
      return {
        kind: 'mineDevice',
        rawValue: parsed.matchedText,
        draft: parsed.draft,
      }
    }
  }
  if (looksLikeMineConnect(rawValue)) {
    return { kind: 'unknown', rawValue }
  }
  return { kind: 'app', rawValue }
}

function stripMarkup(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

export function normalizeAcceptScanArg(raw: unknown): AcceptScan {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('acceptScan 须为 { prefixes }，或传 null 清除')
  }
  const prefixesRaw = (raw as { prefixes?: unknown }).prefixes
  if (!Array.isArray(prefixesRaw) || prefixesRaw.length === 0) {
    throw new Error('acceptScan.prefixes 须为非空字符串数组')
  }
  if (prefixesRaw.length > ACCEPT_SCAN_PREFIXES_MAX) {
    throw new Error(`acceptScan.prefixes 最多 ${ACCEPT_SCAN_PREFIXES_MAX} 项`)
  }
  const prefixes: string[] = []
  const seen = new Set<string>()
  for (const item of prefixesRaw) {
    const prefix = stripMarkup(typeof item === 'string' ? item : '')
    if (!prefix) throw new Error('acceptScan.prefixes 不能为空')
    if (prefix.length > ACCEPT_SCAN_PREFIX_MAX) {
      throw new Error(`acceptScan.prefixes 每项最多 ${ACCEPT_SCAN_PREFIX_MAX} 字`)
    }
    if (seen.has(prefix)) continue
    seen.add(prefix)
    prefixes.push(prefix)
  }
  if (!prefixes.length) throw new Error('acceptScan.prefixes 须为非空字符串数组')
  return { prefixes }
}

export function normalizeAcceptScan(
  raw: unknown,
): AcceptScan | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const prefixesRaw = (raw as { prefixes?: unknown }).prefixes
  if (!Array.isArray(prefixesRaw) || prefixesRaw.length === 0) return undefined
  const prefixes: string[] = []
  const seen = new Set<string>()
  for (const item of prefixesRaw.slice(0, ACCEPT_SCAN_PREFIXES_MAX)) {
    const prefix = stripMarkup(typeof item === 'string' ? item : '')
    if (!prefix || prefix.length > ACCEPT_SCAN_PREFIX_MAX || seen.has(prefix)) {
      continue
    }
    seen.add(prefix)
    prefixes.push(prefix)
  }
  return prefixes.length ? { prefixes } : undefined
}

export function templateIdOf(app: PocketApp): string {
  const origin = app.origin
  if (
    origin &&
    (origin.type === 'official-copy' ||
      origin.type === 'official-trial' ||
      origin.type === 'legacy-preset')
  ) {
    return origin.templateId
  }
  return app.presetId || ''
}

function pickNewest(apps: PocketApp[]): PocketApp | null {
  if (!apps.length) return null
  return [...apps].sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null
}

export function findAppsByTemplate(
  apps: PocketApp[],
  templateIds: readonly string[],
): PocketApp[] {
  const wanted = new Set(templateIds)
  return apps.filter((app) => {
    if (wanted.has(templateIdOf(app))) return true
    const key = app.packageKey || ''
    return templateIds.some((id) => key === `pocket.${id}`)
  })
}

export function matchAcceptScanApp(
  apps: PocketApp[],
  rawValue: string,
): PocketApp | null {
  let best: { app: PocketApp; len: number } | null = null
  for (const app of apps) {
    const prefixes = app.acceptScan?.prefixes
    if (!prefixes?.length) continue
    for (const prefix of prefixes) {
      const hit =
        rawValue.startsWith(prefix) ||
        (prefix.startsWith('/') && rawValue.includes(prefix))
      if (!hit) continue
      if (
        !best ||
        prefix.length > best.len ||
        (prefix.length === best.len && app.updatedAt > best.app.updatedAt)
      ) {
        best = { app, len: prefix.length }
      }
    }
  }
  return best?.app ?? null
}

// The dev host registers all bridges, including those disabled by the channel.
function canScanTransfer(): boolean {
  return nearbyTransferShipped() && currentTransferBridge() != null
}

/**
 * Home「扫一扫」follows host plugins that consume QR (cast / transfer / mine).
 * When none are installed (e.g. mainland CN channels), the entry stays hidden.
 */
export function homeHostScanAvailable(): boolean {
  return (
    currentCastBridge() != null ||
    canScanTransfer() ||
    currentMineBridge() != null
  )
}

export function resolveHostScanAction(
  raw: string,
  apps: PocketApp[],
): HostScanAction {
  const classified = classifyHostScan(raw)
  if (classified.kind === 'display') {
    if (!currentCastBridge()) return { kind: 'unknown' }
    return { kind: 'display', code: classified.code }
  }
  if (classified.kind === 'transfer') {
    if (!canScanTransfer()) return { kind: 'unknown' }
    return { kind: 'transfer', joinText: classified.rawValue }
  }
  if (classified.kind === 'mineDevice') {
    if (!currentMineBridge()) return { kind: 'unknown' }
    return {
      kind: 'mineDevice',
      draft: classified.draft,
      rawValue: classified.rawValue,
    }
  }
  if (classified.kind === 'lan') {
    const declared = matchAcceptScanApp(apps, classified.rawValue)
    if (declared) {
      return {
        kind: 'openApp',
        appId: declared.id,
        rawValue: classified.rawValue,
        scanKind: 'lan',
      }
    }
    const hit = pickNewest(findAppsByTemplate(apps, LAN_IDS))
    if (hit) {
      return {
        kind: 'openApp',
        appId: hit.id,
        rawValue: classified.rawValue,
        scanKind: 'lan',
      }
    }
    return { kind: 'unknown' }
  }

  const declared = matchAcceptScanApp(apps, classified.rawValue)
  if (declared) {
    return {
      kind: 'openApp',
      appId: declared.id,
      rawValue: classified.rawValue,
      scanKind: 'app',
    }
  }
  return { kind: 'unknown' }
}

export function setPendingScan(
  appId: string,
  scan: PendingScan,
): void {
  const id = appId.trim()
  if (!id || !scan.rawValue.trim()) return
  pending = { appId: id, scan: { rawValue: scan.rawValue, kind: scan.kind } }
}

export function peekPendingScan(appId: string): PendingScan | null {
  if (!pending || pending.appId !== appId) return null
  return pending.scan
}

export function consumePendingScan(appId: string): PendingScan | null {
  if (!pending || pending.appId !== appId) return null
  const scan = pending.scan
  pending = null
  return scan
}

export function clearPendingScan(): void {
  pending = null
}

export function isScanBridgeRequest(data: unknown): data is ScanBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as ScanBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-scan') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export function handleScanBridgeRequest(
  appId: string,
  req: ScanBridgeRequest,
): PendingScan | null {
  switch (req.method) {
    case 'getPending':
      return peekPendingScan(appId)
    case 'consume':
      return consumePendingScan(appId)
    default:
      throw new Error(
        `未知扫码方法：${String((req as ScanBridgeRequest).method)}`,
      )
  }
}
