/**
 * Android on-device WebGL core kits via SepzokAndroid.assetKitRpc.
 * Do not return module JS over the Binder RPC (1 MB cap). Fetch the virtual HTTPS URL.
 */
import { sha256HexText as sha256Hex } from '../bytes.ts'
import { addHostCustomEventListener } from '../bridgeChannel.ts'
import { t } from '../i18n/runtime.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../nativeHostBridge.ts'
import { hostedAssetKitModuleUrl } from './hosted.ts'
import { assertShaMatch } from './parse.ts'
import { saveRemoteModule } from './store.ts'
import {
  WEBGL_CORE_ONDEVICE_FILES,
  WEBGL_CORE_ONDEVICE_PACK_ID,
  isWebglCoreOnDeviceModuleId,
  nativeWebglCoreModuleUrl,
  webglCoreOnDeviceFile,
} from './webglCorePack.ts'

export const ASSET_KIT_NATIVE_EVENT = 'sepzap-asset-kit-native'

const WAIT_MS = 120_000
const POLL_MS = 400

export type AssetKitNativeEvent = {
  event: 'progress' | 'done' | 'error' | 'status'
  packId?: string
  received?: number
  total?: number
  error?: string
  code?: string
  installed?: boolean
  downloading?: boolean
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    code?: string
    started?: boolean
    available?: boolean
    installed?: boolean
    downloading?: boolean
    packId?: string
  }
}

export type AssetKitOnDeviceStatus = {
  available: boolean
  installed: boolean
  downloading: boolean
  packId: string
}

export function canUseOnDeviceAssetKit(): boolean {
  if (!hasNativeHostRpc('assetKitRpc')) return false
  const env = callAssetKitRpc('available')
  return Boolean(env.ok && env.body.available)
}

/** Swap CloudBase core-kit script srcs for the native PathHandler URLs. */
export function replaceHostedCoreKitUrlsWithNative(html: string): string {
  let out = html
  for (const row of WEBGL_CORE_ONDEVICE_FILES) {
    const cloud = hostedAssetKitModuleUrl(row.id)
    if (!cloud) continue
    out = out.split(cloud).join(nativeWebglCoreModuleUrl(row.id))
  }
  return out
}

/** Installed Android: load core kits from the on-device pack, not hosting. */
export function applyOnDeviceCoreKitScriptSrcs(html: string): string {
  const status = readOnDeviceAssetKitStatus()
  if (!status?.available || !status.installed) return html
  return replaceHostedCoreKitUrlsWithNative(html)
}

function callAssetKitRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('assetKitRpc', method, JSON.stringify(body))
  if (raw == null) {
    return {
      ok: false,
      status: 501,
      body: { error: 'assetKitRpc unavailable', code: 'engine_missing' },
    }
  }
  try {
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return {
        ok: false,
        status: 500,
        body: { error: 'invalid envelope', code: 'asset_kit_internal' },
      }
    }
    if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
    return parsed
  } catch {
    return {
      ok: false,
      status: 500,
      body: { error: 'bridge call failed', code: 'asset_kit_internal' },
    }
  }
}

export class OnDeviceAssetKitError extends Error {
  readonly code: string
  constructor(message: string, code = 'ondevice_asset_kit') {
    super(message)
    this.name = 'OnDeviceAssetKitError'
    this.code = code
  }
}

function throwFrom(env: RpcEnvelope): never {
  const message =
    typeof env.body.error === 'string' && env.body.error
      ? env.body.error
      : t('settings.ondevice.downloadFailed')
  throw new OnDeviceAssetKitError(
    message,
    typeof env.body.code === 'string' ? env.body.code : 'ondevice_asset_kit',
  )
}

function parseStatus(body: Record<string, unknown>): AssetKitOnDeviceStatus {
  return {
    available: Boolean(body.available),
    installed: Boolean(body.installed),
    downloading: Boolean(body.downloading),
    packId:
      typeof body.packId === 'string' && body.packId.trim()
        ? body.packId
        : WEBGL_CORE_ONDEVICE_PACK_ID,
  }
}

export function readOnDeviceAssetKitStatus(): AssetKitOnDeviceStatus | null {
  if (!hasNativeHostRpc('assetKitRpc')) return null
  const env = callAssetKitRpc('available')
  if (!env.ok) return null
  return parseStatus(env.body)
}

export function startOnDeviceAssetKitDownload(): void {
  if (!canUseOnDeviceAssetKit()) {
    throw new OnDeviceAssetKitError(
      t('settings.ondevice.downloadFailed'),
      'need_installed',
    )
  }
  const env = callAssetKitRpc('download', {
    packId: WEBGL_CORE_ONDEVICE_PACK_ID,
  })
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceAssetKitDownload(): void {
  if (!hasNativeHostRpc('assetKitRpc')) return
  const env = callAssetKitRpc('cancel', { packId: WEBGL_CORE_ONDEVICE_PACK_ID })
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceAssetKitPack(): void {
  if (!hasNativeHostRpc('assetKitRpc')) {
    throw new OnDeviceAssetKitError(
      t('settings.ondevice.downloadFailed'),
      'need_installed',
    )
  }
  const env = callAssetKitRpc('remove', { packId: WEBGL_CORE_ONDEVICE_PACK_ID })
  if (!env.ok) throwFrom(env)
}

export function subscribeOnDeviceAssetKitNative(
  onEvent: (ev: AssetKitNativeEvent) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<AssetKitNativeEvent>).detail
    if (!detail || typeof detail !== 'object') return
    onEvent(detail)
  }
  return addHostCustomEventListener(ASSET_KIT_NATIVE_EVENT, handler)
}

export async function fetchNativeWebglCoreModule(
  moduleId: string,
): Promise<{ body: string; sha256: string }> {
  const row = webglCoreOnDeviceFile(moduleId)
  if (!row) {
    throw new OnDeviceAssetKitError(`unknown webgl core module: ${moduleId}`, 'unknown_pack')
  }
  const url = nativeWebglCoreModuleUrl(row.id)
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new OnDeviceAssetKitError(
      `立体游戏素材 ${row.id} 读取失败`,
      'native_fetch',
    )
  }
  if (!res.ok) {
    throw new OnDeviceAssetKitError(
      `立体游戏素材 ${row.id} 读取失败`,
      'native_fetch',
    )
  }
  const body = await res.text()
  const sha256 = (await sha256Hex(body)).toLowerCase()
  assertShaMatch(sha256, row.sha256, row.id)
  await saveRemoteModule(row.id, body, sha256)
  return { body, sha256 }
}

export async function ensureOnDeviceWebglCorePack(): Promise<void> {
  if (!canUseOnDeviceAssetKit()) {
    throw new OnDeviceAssetKitError(
      t('settings.ondevice.downloadFailed'),
      'need_installed',
    )
  }
  const first = readOnDeviceAssetKitStatus()
  if (first?.installed) return
  startOnDeviceAssetKitDownload()
  await waitUntilInstalled()
}

function waitUntilInstalled(): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    let settled = false
    const finishOk = () => {
      if (settled) return
      settled = true
      clearInterval(poll)
      unsub()
      resolve()
    }
    const finishErr = (err: Error) => {
      if (settled) return
      settled = true
      clearInterval(poll)
      unsub()
      reject(err)
    }
    const unsub = subscribeOnDeviceAssetKitNative((ev) => {
      if (ev.packId && ev.packId !== WEBGL_CORE_ONDEVICE_PACK_ID) return
      if (ev.event === 'done') {
        finishOk()
        return
      }
      if (ev.event === 'error') {
        finishErr(
          new OnDeviceAssetKitError(
            ev.error || t('settings.ondevice.downloadFailed'),
            ev.code || 'ondevice_asset_kit',
          ),
        )
      }
    })
    const poll = setInterval(() => {
      if (Date.now() - started > WAIT_MS) {
        finishErr(
          new OnDeviceAssetKitError(
            t('settings.ondevice.downloadFailed'),
            'timeout',
          ),
        )
        return
      }
      const status = readOnDeviceAssetKitStatus()
      if (status?.installed) finishOk()
    }, POLL_MS)
  })
}

export async function resolveWebglCoreModuleFromNative(
  moduleId: string,
): Promise<{ body: string; sha256: string; source: 'remote' }> {
  if (!isWebglCoreOnDeviceModuleId(moduleId)) {
    throw new OnDeviceAssetKitError(`unknown webgl core module: ${moduleId}`, 'unknown_pack')
  }
  await ensureOnDeviceWebglCorePack()
  const { body, sha256 } = await fetchNativeWebglCoreModule(moduleId)
  return { body, sha256, source: 'remote' }
}

/** Fire-and-forget when Studio opens 立体游戏. Missing bridge is a no-op. */
export function queueWebglCoreOnDeviceDownload(): void {
  try {
    if (!canUseOnDeviceAssetKit()) return
    const status = readOnDeviceAssetKitStatus()
    if (status?.installed) return
    startOnDeviceAssetKitDownload()
  } catch {
    /* no-op: preview / missing bridge / already in flight */
  }
}
