import { t } from '../../../../src/lib/i18n/runtime.ts'
import { ensureHostPermission } from '../../../../src/lib/hostPermissions.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../../../../src/lib/nativeHostBridge.ts'
import type { DisplayRequestFn } from './api.ts'
import { lanGuestPages } from './guestHtml.ts'

export type DisplayLanKind = 'native-bridge' | 'preview' | 'unavailable'

/** Known encodings for host tests. 6-digit 192.168.1.8 → 000264; 8-digit 10.2.0.1. */
export const DISPLAY_LAN_PREVIEW_SIX_HOST = '192.168.1.8'
export const DISPLAY_LAN_PREVIEW_EIGHT_HOST = '10.2.0.1'

export type DisplayLanStartResult = {
  lanUrl: string
  loopbackUrl: string
  port: number
}

export type DisplayLanStatus = {
  available: boolean
  listening: boolean
  lanUrl?: string
  loopbackUrl?: string
  port?: number
  roomCode?: string | null
  deskCode?: string | null
  claimNonce?: string | null
  phase?: string
}

export type DisplayLanTransport = {
  kind: DisplayLanKind
  isAvailable(): Promise<boolean>
  start(): Promise<DisplayLanStartResult>
  status(): Promise<DisplayLanStatus>
  stop(): Promise<void>
}

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

function nativeDisplayLanRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('displayLanRpc', method, JSON.stringify(body))
  if (raw == null) {
    throw new Error(t('errors.display.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.display.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.display.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
  return parsed
}

function throwIfFailed(env: RpcEnvelope): Record<string, unknown> {
  if (!env.ok) {
    throw new Error(
      env.body.error || t('errors.display.failedHttp', { status: env.status }),
    )
  }
  return env.body
}

function createNativeTransport(): DisplayLanTransport {
  return {
    kind: 'native-bridge',
    async isAvailable() {
      try {
        const body = throwIfFailed(nativeDisplayLanRpc('available'))
        return body.available === true
      } catch {
        return false
      }
    },
    async start() {
      await ensureHostPermission('nearby_wifi')
      const pages = lanGuestPages()
      const body = throwIfFailed(
        nativeDisplayLanRpc('start', {
          landingHtml: pages.landingHtml,
          guestHtml: pages.guestHtml,
          claimHtml: pages.claimHtml,
        }),
      )
      const lanUrl = String(body.lanUrl || '')
      const loopbackUrl = String(body.loopbackUrl || '')
      const port = Number(body.port || 0)
      if (!lanUrl || !loopbackUrl || !port) {
        throw new Error(t('errors.display.lanStartFailed'))
      }
      return { lanUrl, loopbackUrl, port }
    },
    async status() {
      const body = throwIfFailed(nativeDisplayLanRpc('status'))
      return {
        available: body.available === true,
        listening: body.listening === true,
        lanUrl: body.lanUrl != null ? String(body.lanUrl) : undefined,
        loopbackUrl:
          body.loopbackUrl != null ? String(body.loopbackUrl) : undefined,
        port: body.port != null ? Number(body.port) : undefined,
        roomCode: body.roomCode != null ? String(body.roomCode) : null,
        deskCode: body.deskCode != null ? String(body.deskCode) : null,
        claimNonce: body.claimNonce != null ? String(body.claimNonce) : null,
        phase: body.phase != null ? String(body.phase) : undefined,
      }
    },
    async stop() {
      throwIfFailed(nativeDisplayLanRpc('stop'))
    },
  }
}

function createUnavailableTransport(reason: string): DisplayLanTransport {
  return {
    kind: 'unavailable',
    async isAvailable() {
      return false
    },
    async start(): Promise<DisplayLanStartResult> {
      throw new Error(reason)
    },
    async status() {
      return { available: false, listening: false }
    },
    async stop() {
      return
    },
  }
}

const DEV_LAN_CONTROL = '/__sepzok_display_lan'

async function callDevLanControl(
  path: 'available' | 'start' | 'status' | 'stop',
  body?: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const url = `${DEV_LAN_CONTROL}/${path}`
  const init: RequestInit =
    path === 'available' || path === 'status'
      ? { method: 'GET' }
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body || {}),
        }
  let res: Response
  try {
    res = await fetch(url, init)
  } catch {
    throw new Error(t('errors.display.lanWebOnly'))
  }
  let data: Record<string, unknown> = {}
  try {
    data = (await res.json()) as Record<string, unknown>
  } catch {
    data = {}
  }
  if (!res.ok) {
    throw new Error(String(data.error || data.message || t('errors.display.lanStartFailed')))
  }
  return data
}

function createPreviewTransport(): DisplayLanTransport {
  return {
    kind: 'preview',
    async isAvailable() {
      try {
        const body = await callDevLanControl('available')
        return body.available === true
      } catch {
        return false
      }
    },
    async start() {
      const pages = lanGuestPages()
      const body = await callDevLanControl('start', pages)
      const lanUrl = String(body.lanUrl || '')
      const loopbackUrl = String(body.loopbackUrl || '')
      const port = Number(body.port || 0)
      if (!lanUrl || !loopbackUrl || !port) {
        throw new Error(t('errors.display.lanStartFailed'))
      }
      return { lanUrl, loopbackUrl, port }
    },
    async status() {
      try {
        const body = await callDevLanControl('status')
        return {
          available: body.available === true,
          listening: body.listening === true,
          lanUrl: body.lanUrl != null ? String(body.lanUrl) : undefined,
          loopbackUrl:
            body.loopbackUrl != null ? String(body.loopbackUrl) : undefined,
          port: body.port != null ? Number(body.port) : undefined,
          roomCode: body.roomCode != null ? String(body.roomCode) : null,
          deskCode: body.deskCode != null ? String(body.deskCode) : null,
          claimNonce: body.claimNonce != null ? String(body.claimNonce) : null,
          phase: body.phase != null ? String(body.phase) : undefined,
        }
      } catch {
        return { available: false, listening: false }
      }
    },
    async stop() {
      try {
        await callDevLanControl('stop')
      } catch {
        return
      }
    },
  }
}

let testTransport: DisplayLanTransport | null = null
let previewForTests: boolean | null = null

export function __setDisplayLanTransportForTests(
  transport: DisplayLanTransport | null,
): void {
  testTransport = transport
}

/** Force or forbid the DEV wait-page transport. `null` follows `import.meta.env.DEV`. */
export function __setDisplayLanPreviewForTests(on: boolean | null): void {
  previewForTests = on
}

function isDisplayLanPreviewHost(): boolean {
  if (previewForTests != null) return previewForTests
  try {
    return import.meta.env.DEV === true
  } catch {
    return false
  }
}

export function resolveDisplayLanTransport(): DisplayLanTransport {
  if (testTransport) return testTransport
  if (hasNativeHostRpc('displayLanRpc')) return createNativeTransport()
  if (isDisplayLanPreviewHost()) return createPreviewTransport()
  return createUnavailableTransport(t('errors.display.lanWebOnly'))
}

export type LanIncomingSave = {
  ok: boolean
  fileName?: string
  where?: 'pictures' | 'downloads'
}

/** Write a ready to-phone file from the LAN mailbox onto this phone. */
export function saveLanIncomingFile(): LanIncomingSave | null {
  if (!hasNativeHostRpc('displayLanRpc')) return null
  try {
    const body = throwIfFailed(nativeDisplayLanRpc('takeIncoming'))
    if (body.kind !== 'file' || !body.fileName) return { ok: false }
    return {
      ok: true,
      fileName: String(body.fileName),
      where: body.where === 'pictures' ? 'pictures' : 'downloads',
    }
  } catch {
    return { ok: false }
  }
}

export async function isDisplayLanAvailable(): Promise<boolean> {
  return resolveDisplayLanTransport().isAvailable()
}

/** Phone talks to the LAN room through the native bridge (HTTPS WebView cannot fetch HTTP). */
export function createLanDisplayRequest(): DisplayRequestFn {
  return async (path, init = {}) => {
    const headers: Record<string, string> = {}
    const raw = init.headers
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      if (raw instanceof Headers) {
        raw.forEach((value, key) => {
          headers[key] = value
        })
      } else {
        for (const [key, value] of Object.entries(raw)) {
          if (typeof value === 'string') headers[key] = value
        }
      }
    }
    const env = nativeDisplayLanRpc('http', {
      method: String(init.method || 'GET'),
      path,
      headers,
      body: typeof init.body === 'string' ? init.body : '',
    })
    return { status: env.status, data: env.body }
  }
}
