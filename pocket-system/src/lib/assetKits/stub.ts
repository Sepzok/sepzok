import type { AppFileMap } from '../../types.ts'
import {
  type ExternalAssetKitId,
} from './hosted.ts'

export const ASSET_KIT_STUB_PREFIX = '/* sepzap-asset-kit:'

export type AssetKitStub = {
  id: string
  sha256: string
  bytes: number
}

export function formatAssetKitStub(stub: AssetKitStub): string {
  const sha = stub.sha256.trim().toLowerCase() || 'unknown'
  const bytes = Number.isFinite(stub.bytes) && stub.bytes > 0 ? Math.floor(stub.bytes) : 0
  return `${ASSET_KIT_STUB_PREFIX}id=${stub.id.trim()};sha256=${sha};bytes=${bytes} */\n`
}

export function isAssetKitStub(content: string | undefined): boolean {
  return typeof content === 'string' && content.startsWith(ASSET_KIT_STUB_PREFIX)
}

export function parseAssetKitStub(content: string): AssetKitStub | null {
  if (!isAssetKitStub(content)) return null
  const line = content.slice(ASSET_KIT_STUB_PREFIX.length).split('\n', 1)[0] ?? ''
  const id = /(?:^|[;,\s])id=([^;*\s]+)/.exec(line)?.[1]
  const sha256 = /sha256=([0-9a-fA-F]+|unknown)/.exec(line)?.[1]
  const bytesRaw = /bytes=(\d+)/.exec(line)?.[1]
  if (!id || !sha256 || bytesRaw == null) return null
  return { id, sha256: sha256.toLowerCase(), bytes: Number(bytesRaw) }
}

export function compactExternalAssetKitFiles(files: AppFileMap): AppFileMap {
  // A saved app owns its scripts, even after a plugin is removed.
  return { ...files }
}

export function stubForExternalKit(
  id: ExternalAssetKitId | string,
  meta: { sha256?: string; bytes?: number },
): string {
  return formatAssetKitStub({
    id,
    sha256: meta.sha256 || 'unknown',
    bytes: meta.bytes ?? 0,
  })
}
