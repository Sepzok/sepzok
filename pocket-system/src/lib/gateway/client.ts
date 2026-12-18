import {
  isNativeGatewayTransport,
  nativeGatewayRpc,
  resolveGatewayTransport,
} from './androidBridge'
import { dispatchHostEventBoth } from '../bridgeChannel.ts'
import { t } from '../i18n/runtime.ts'
import {
  acquireTaskKeepAlive,
  ensureTaskKeepAliveNotificationPermission,
  releaseTaskKeepAlive,
  type TaskKeepAliveHandle,
} from '../taskKeepAlive'
import { loadGatewaySettings, saveGatewaySettings } from './settings'
import { subscribeCapabilityStreamEvents } from './streamEvents'
import type { CapabilityStreamNativeEvent } from './streamEvents'
import {
  nativeInvokeAsyncUnsupported,
  nativeInvokeUsesAsync,
} from '../speech/ttsStream.ts'
import type {
  ConfirmPayload,
  GatewayCapability,
  GatewayConnectionInfo,
  GatewayGrant,
  GatewayRouteInfo,
  GatewaySettings,
  InvokeResult,
} from './types'

export type CapabilityStreamHandlers = {
  onDelta: (text: string) => void
  onDone?: (payload: { text: string; status?: number }) => void
  onError?: (message: string) => void
}

export type { GatewayConnectionInfo, GatewayGrant, GatewayCapability }

export class GatewayError extends Error {
  status: number
  confirmRequired: boolean
  code?: string
  retryable?: boolean

  constructor(message: string, status = 0, confirmRequired = false, code?: string, retryable?: boolean) {
    super(message)
    this.name = 'GatewayError'
    this.status = status
    this.confirmRequired = confirmRequired
    this.code = code
    this.retryable = retryable
  }
}

function authHeaders(settings: GatewaySettings, principal?: string): HeadersInit {
  if (!settings.hostSessionSecret) {
    throw new GatewayError(t('errors.gateway.notPaired'))
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${settings.hostSessionSecret}`,
    'Content-Type': 'application/json',
  }
  if (principal) {
    headers['X-Sepzok-Principal'] = principal
  }
  return headers
}

async function httpGatewayFetch<T>(
  path: string,
  init: RequestInit = {},
  settings = loadGatewaySettings(),
  principal?: string,
): Promise<T> {
  const url = `${settings.baseUrl}${path}`
  let res: Response
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        ...authHeaders(settings, principal),
        ...(init.headers || {}),
      },
    })
  } catch {
    throw new GatewayError(
      t('errors.gateway.connectFailed'),
    )
  }
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string
    confirmRequired?: boolean
  }
  if (!res.ok) {
    throw new GatewayError(
      data.error || t('errors.gateway.httpError', { status: res.status }),
      res.status,
      Boolean(data.confirmRequired),
    )
  }
  return data
}

function nativeBridgeCall<T>(
  method: string,
  body: Record<string, unknown> = {},
  settings = loadGatewaySettings(),
  requireSecret = true,
  principal = '',
): T {
  if (requireSecret && !settings.hostSessionSecret) {
    throw new GatewayError(t('errors.gateway.androidNotPaired'))
  }
  const envelope = nativeGatewayRpc(
    settings.hostSessionSecret || '',
    method,
    body,
    principal,
  )
  if (!envelope.ok) {
    throw new GatewayError(
      envelope.body.error || t('errors.gateway.androidError', { status: envelope.status }),
      envelope.status,
      Boolean(envelope.body.confirmRequired),
    )
  }
  return envelope.body as T
}

/** Notify RunnerFrame etc. that gateway pairing / settings changed. */
export function emitGatewayChanged(): void {
  dispatchHostEventBoth('sepzok-gateway-changed')
}

export async function probeGatewayHealth(
  settings = loadGatewaySettings(),
): Promise<{
  ok: boolean
  version?: string
  configCorrupt?: boolean
  credentialsCorrupt?: boolean
}> {
  const transport = resolveGatewayTransport()
  if (isNativeGatewayTransport(transport)) {
    const body = nativeBridgeCall<{
      ok: boolean
      version?: string
      configCorrupt?: boolean
      credentialsCorrupt?: boolean
    }>('health', {}, settings, false)
    return body
  }
  const url = `${settings.baseUrl}/health`
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new GatewayError(t('errors.gateway.unavailableHttp', { status: res.status }))
  return res.json() as Promise<{ ok: boolean; version?: string }>
}

/** Fail-closed: paired in localStorage but process/bridge not reachable. */
export async function isGatewayReady(
  settings = loadGatewaySettings(),
): Promise<boolean> {
  if (!isGatewayPaired(settings)) return false
  try {
    await probeGatewayHealth(settings)
    return true
  } catch {
    return false
  }
}

export async function pairGatewaySession(
  settings = loadGatewaySettings(),
): Promise<GatewaySettings> {
  const transport = resolveGatewayTransport()
  if (isNativeGatewayTransport(transport)) {
    await probeGatewayHealth(settings)
    const data = nativeBridgeCall<{ hostSessionSecret: string }>(
      'pair',
      {},
      settings,
      false,
    )
    if (!data.hostSessionSecret) {
      throw new GatewayError(t('errors.gateway.missingSessionSecret'))
    }
    const next = {
      ...settings,
      hostSessionSecret: data.hostSessionSecret,
    }
    saveGatewaySettings(next)
    emitGatewayChanged()
    return next
  }

  await probeGatewayHealth(settings)
  const url = `${settings.baseUrl}/v1/session`
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new GatewayError(t('errors.gateway.pairFailedHttp', { status: res.status }))
  const data = (await res.json()) as { hostSessionSecret: string }
  if (!data.hostSessionSecret) {
    throw new GatewayError(t('errors.gateway.missingSessionSecret'))
  }
  const next = { ...settings, hostSessionSecret: data.hostSessionSecret }
  saveGatewaySettings(next)
  emitGatewayChanged()
  return next
}

export async function resetCorruptGatewayStorage(
  settings = loadGatewaySettings(),
) {
  if (!isNativeGatewayTransport(resolveGatewayTransport())) {
    throw new GatewayError(t('errors.gateway.resetCorruptAndroidOnly'))
  }
  return nativeBridgeCall<{ ok: boolean; reset: boolean }>(
    'config.resetCorrupt',
    {},
    settings,
  )
}

export async function fetchGatewayConfig(settings = loadGatewaySettings()) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<{
      connections: GatewayConnectionInfo[]
      grants: GatewayGrant[]
    }>('config.get', {}, settings)
  }
  return httpGatewayFetch<{
    connections: GatewayConnectionInfo[]
    grants: GatewayGrant[]
  }>('/v1/config', {}, settings)
}

export async function toggleGatewayConnection(
  connectionId: string,
  enabled: boolean,
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall('connections.toggle', { connectionId, enabled }, settings)
  }
  return httpGatewayFetch(
    '/v1/connections/toggle',
    {
      method: 'POST',
      body: JSON.stringify({ connectionId, enabled }),
    },
    settings,
  )
}

export async function upsertGatewayConnection(
  connection: Partial<GatewayConnectionInfo> & { id: string },
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<{ ok: boolean; connection: GatewayConnectionInfo }>(
      'connections.upsert',
      { connection },
      settings,
    )
  }
  return httpGatewayFetch<{ ok: boolean; connection: GatewayConnectionInfo }>(
    '/v1/connections/upsert',
    {
      method: 'POST',
      body: JSON.stringify({ connection }),
    },
    settings,
  )
}

export async function deleteGatewayConnection(
  connectionId: string,
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall('connections.delete', { connectionId }, settings)
  }
  return httpGatewayFetch(
    '/v1/connections/delete',
    {
      method: 'POST',
      body: JSON.stringify({ connectionId }),
    },
    settings,
  )
}

/** Host-session connectivity probe (no app grant required). */
export async function probeGatewayConnection(
  connectionId: string,
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<{
      ok: boolean
      connectionId: string
      userName?: string
      message: string
    }>('connections.probe', { connectionId }, settings)
  }
  return httpGatewayFetch<{
    ok: boolean
    connectionId: string
    userName?: string
    message: string
  }>('/v1/connections/probe', {
    method: 'POST',
    body: JSON.stringify({ connectionId }),
  }, settings)
}

export async function upsertGatewayGrant(
  grant: GatewayGrant,
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall('grants.upsert', { ...grant }, settings)
  }
  return httpGatewayFetch(
    '/v1/grants',
    {
      method: 'POST',
      body: JSON.stringify(grant),
    },
    settings,
  )
}

export async function revokeGatewayGrants(
  principal: string,
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall('grants.revoke', { principal }, settings)
  }
  return httpGatewayFetch(`/v1/grants/${encodeURIComponent(principal)}`, {
    method: 'DELETE',
  }, settings)
}

export async function upsertGatewayCredential(
  ref: string,
  credential: {
    type: string
    token?: string
    name?: string
    value?: string
    headers?: Record<string, string>
  },
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall('credentials.upsert', { ref, credential }, settings)
  }
  return httpGatewayFetch(
    '/v1/credentials',
    {
      method: 'PUT',
      body: JSON.stringify({ ref, credential }),
    },
    settings,
  )
}

export async function readHttpProviderDocs(
  connectionId: string,
  principal = 'agent',
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<{
      ok: boolean
      empty?: boolean
      code?: string
      message?: string
      docs?: { path: string; title?: string; text: string; truncated: boolean }[]
    }>('http.readDocs', { connectionId }, settings, true, principal)
  }
  return httpGatewayFetch<{
    ok: boolean
    empty?: boolean
    code?: string
    message?: string
    docs?: { path: string; title?: string; text: string; truncated: boolean }[]
  }>(
    '/v1/http/read-docs',
    {
      method: 'POST',
      body: JSON.stringify({ connectionId }),
    },
    settings,
    principal,
  )
}

export async function registerHttpProviderRoutes(
  connectionId: string,
  routes: unknown[],
  principal = 'agent',
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<{
      ok: boolean
      names?: string[]
      error?: string
      code?: string
      connection?: GatewayConnectionInfo
    }>('http.registerRoutes', { connectionId, routes }, settings, true, principal)
  }
  return httpGatewayFetch<{
    ok: boolean
    names?: string[]
    error?: string
    code?: string
    connection?: GatewayConnectionInfo
  }>(
    '/v1/http/register-routes',
    {
      method: 'POST',
      body: JSON.stringify({ connectionId, routes }),
    },
    settings,
    principal,
  )
}

/** Refresh optional agent-capabilities.json into HTTP routes. Never uses MCP. */
export async function refreshHttpProviderIndex(
  connectionId: string,
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<{
      ok: boolean
      code?: string
      connection: GatewayConnectionInfo
    }>('http.indexRefresh', { connectionId }, settings)
  }
  return httpGatewayFetch<{
    ok: boolean
    code?: string
    connection: GatewayConnectionInfo
  }>(
    '/v1/http/refresh-index',
    {
      method: 'POST',
      body: JSON.stringify({ connectionId }),
    },
    settings,
  )
}

/** Refresh tools/list into routes for a mobile MCP connection. */
export async function refreshMcpTools(
  connectionId: string,
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<{
      ok: boolean
      connection: GatewayConnectionInfo
      tools: GatewayRouteInfo[]
    }>('mcp.toolsRefresh', { connectionId }, settings)
  }
  return httpGatewayFetch<{
    ok: boolean
    connection: GatewayConnectionInfo
    tools: GatewayRouteInfo[]
  }>(
    '/v1/mcp/refresh',
    {
      method: 'POST',
      body: JSON.stringify({ connectionId }),
    },
    settings,
  )
}

export async function listGatewayCapabilities(
  principal: string,
  settings = loadGatewaySettings(),
): Promise<GatewayCapability[]> {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    const data = nativeBridgeCall<{ capabilities: GatewayCapability[] }>(
      'capabilities.list',
      {},
      settings,
      true,
      principal,
    )
    return data.capabilities || []
  }
  const data = await httpGatewayFetch<{ capabilities: GatewayCapability[] }>(
    '/v1/capabilities',
    {},
    settings,
    principal,
  )
  return data.capabilities || []
}

export async function requestGatewayConfirm(
  principal: string,
  connectionId: string,
  name: string,
  args: unknown,
  settings = loadGatewaySettings(),
): Promise<ConfirmPayload> {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<ConfirmPayload>(
      'confirm',
      { connectionId, name, arguments: args },
      settings,
      true,
      principal,
    )
  }
  return httpGatewayFetch(
    '/v1/confirm',
    {
      method: 'POST',
      body: JSON.stringify({ connectionId, name, arguments: args }),
    },
    settings,
    principal,
  )
}

export async function invokeGatewayCapability(
  principal: string,
  connectionId: string,
  name: string,
  args: unknown,
  confirmToken?: string,
  settings = loadGatewaySettings(),
): Promise<InvokeResult> {
  const transport = resolveGatewayTransport()
  if (nativeInvokeUsesAsync(transport)) {
    try {
      return await invokeAndroidCapabilityAsync(
        principal,
        connectionId,
        name,
        args,
        confirmToken,
        settings,
      )
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err ?? '')
      if (!nativeInvokeAsyncUnsupported(raw)) throw err
    }
  }
  if (isNativeGatewayTransport(transport)) {
    return nativeBridgeCall<InvokeResult>(
      'invoke',
      {
        connectionId,
        name,
        arguments: args,
        confirmToken: confirmToken || undefined,
      },
      settings,
      true,
      principal,
    )
  }
  return httpGatewayFetch(
    '/v1/invoke',
    {
      method: 'POST',
      body: JSON.stringify({
        connectionId,
        name,
        arguments: args,
        confirmToken: confirmToken || undefined,
      }),
    },
    settings,
    principal,
  )
}

/**
 * Android oneshot invoke must not use sync gatewayRpc — TTS / ASR / chat / MCP
 * would freeze the host WebView for the whole call. Native invokeAsync returns
 * immediately; the envelope arrives as pocket-capability-stream result chunks.
 */
function invokeAndroidCapabilityAsync(
  principal: string,
  connectionId: string,
  name: string,
  args: unknown,
  confirmToken: string | undefined,
  settings: GatewaySettings,
): Promise<InvokeResult> {
  return new Promise<InvokeResult>((resolve, reject) => {
    let raw = ''
    let streamId = ''
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      unsub()
      fn()
    }
    const unsub = subscribeCapabilityStreamEvents((ev: CapabilityStreamNativeEvent) => {
      if (!streamId || ev.streamId !== streamId) return
      if (ev.event === 'delta' && typeof ev.resultChunk === 'string') {
        raw += ev.resultChunk
        return
      }
      if (ev.event === 'done') {
        try {
          const envelope = JSON.parse(raw || '{}') as {
            ok?: boolean
            status?: number
            body?: InvokeResult & { error?: string; confirmRequired?: boolean }
          }
          if (typeof envelope.ok !== 'boolean' || !envelope.body || typeof envelope.body !== 'object') {
            throw new GatewayError(t('errors.gateway.bridgeInvalidEnvelope'))
          }
          if (!envelope.ok) {
            throw new GatewayError(
              envelope.body.error ||
                t('errors.gateway.androidError', { status: envelope.status || 500 }),
              envelope.status,
              Boolean(envelope.body.confirmRequired),
            )
          }
          finish(() => resolve(envelope.body as InvokeResult))
        } catch (err) {
          finish(() =>
            reject(err instanceof GatewayError ? err : new GatewayError(String(err))),
          )
        }
        return
      }
      if (ev.event === 'error') {
        finish(() =>
          reject(new GatewayError(ev.error || t('errors.gateway.streamFailed'))),
        )
      }
    })
    try {
      const start = nativeBridgeCall<{ streamId: string }>(
        'invokeAsync',
        {
          connectionId,
          name,
          arguments: args,
          confirmToken: confirmToken || undefined,
        },
        settings,
        true,
        principal,
      )
      streamId = start.streamId || ''
      if (!streamId) {
        throw new GatewayError(t('errors.gateway.androidMissingStreamId'))
      }
    } catch (err) {
      finish(() =>
        reject(err instanceof GatewayError ? err : new GatewayError(String(err))),
      )
    }
  })
}

/**
 * Stream chat_completions (and only that LLM route).
 * Desktop: SSE from Node `/v1/invoke-stream`.
 * Android: async native stream + CustomEvent chunks.
 * Returns a cancel function; promise resolves when stream finishes or errors.
 */
export function invokeGatewayCapabilityStream(
  principal: string,
  connectionId: string,
  name: string,
  args: unknown,
  handlers: CapabilityStreamHandlers,
  options?: { confirmToken?: string; signal?: AbortSignal; settings?: GatewaySettings },
): { cancel: () => void; done: Promise<string> } {
  const settings = options?.settings ?? loadGatewaySettings()
  const confirmToken = options?.confirmToken
  const outerSignal = options?.signal
  const ac = new AbortController()
  const onAbort = () => ac.abort()
  if (outerSignal) {
    if (outerSignal.aborted) ac.abort()
    else outerSignal.addEventListener('abort', onAbort, { once: true })
  }

  const cancel = () => {
    ac.abort()
  }

  // Android FGS keep-alive for long chat streams (2s debounce inside acquire).
  let keepAlive: TaskKeepAliveHandle | null = null

  const done = (async () => {
    if (name === 'chat_completions') {
      await ensureTaskKeepAliveNotificationPermission()
      if (ac.signal.aborted) {
        const msg = t('errors.gateway.cancelled')
        handlers.onError?.(msg)
        throw new GatewayError(msg)
      }
      keepAlive = acquireTaskKeepAlive('ai-stream')
    }
    return isNativeGatewayTransport(resolveGatewayTransport())
      ? runAndroidCapabilityStream(
          principal,
          connectionId,
          name,
          args,
          handlers,
          ac,
          confirmToken,
          settings,
        )
      : runHttpCapabilityStream(
          principal,
          connectionId,
          name,
          args,
          handlers,
          ac,
          confirmToken,
          settings,
        )
  })()

  void done.finally(() => {
    releaseTaskKeepAlive(keepAlive)
    keepAlive = null
    if (outerSignal) outerSignal.removeEventListener('abort', onAbort)
  })

  return { cancel, done }
}

async function runHttpCapabilityStream(
  principal: string,
  connectionId: string,
  name: string,
  args: unknown,
  handlers: CapabilityStreamHandlers,
  ac: AbortController,
  confirmToken: string | undefined,
  settings: GatewaySettings,
): Promise<string> {
  const url = `${settings.baseUrl}/v1/invoke-stream`
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: authHeaders(settings, principal),
      body: JSON.stringify({
        connectionId,
        name,
        arguments: args,
        confirmToken: confirmToken || undefined,
      }),
      signal: ac.signal,
    })
  } catch (err) {
    if (ac.signal.aborted) {
      const msg = t('errors.gateway.cancelled')
      handlers.onError?.(msg)
      throw new GatewayError(msg)
    }
    const msg = t('errors.gateway.connectFailed')
    handlers.onError?.(msg)
    throw new GatewayError(msg)
  }

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as {
      error?: string
      confirmRequired?: boolean
    }
    const msg = data.error || t('errors.gateway.httpError', { status: res.status })
    handlers.onError?.(msg)
    throw new GatewayError(msg, res.status, Boolean(data.confirmRequired))
  }
  if (!res.body) {
    const msg = t('errors.gateway.noReadableStream')
    handlers.onError?.(msg)
    throw new GatewayError(msg)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''
  let finished = false

  const handleEvent = (event: string, dataRaw: string) => {
    let data: { text?: string; error?: string; status?: number; ok?: boolean } = {}
    try {
      data = JSON.parse(dataRaw) as typeof data
    } catch {
      return
    }
    if (event === 'delta' && typeof data.text === 'string') {
      full += data.text
      handlers.onDelta(data.text)
    } else if (event === 'done') {
      finished = true
      if (typeof data.text === 'string' && data.text && !full) full = data.text
      handlers.onDone?.({ text: full, status: data.status })
    } else if (event === 'error') {
      finished = true
      const msg = data.error || t('errors.gateway.streamFailed')
      handlers.onError?.(msg)
      throw new GatewayError(msg)
    }
  }

  try {
    while (true) {
      const { done: readDone, value } = await reader.read()
      if (readDone) break
      buffer += decoder.decode(value, { stream: true })
      const parts = buffer.split('\n\n')
      buffer = parts.pop() || ''
      for (const part of parts) {
        const lines = part.split('\n')
        let event = 'message'
        let dataLine = ''
        for (const line of lines) {
          if (line.startsWith('event:')) event = line.slice(6).trim()
          else if (line.startsWith('data:')) dataLine += line.slice(5).trim()
        }
        if (dataLine) handleEvent(event, dataLine)
      }
    }
  } catch (err) {
    if (ac.signal.aborted) {
      const msg = t('errors.gateway.cancelled')
      handlers.onError?.(msg)
      throw new GatewayError(msg)
    }
    throw err
  }

  if (!finished) {
    handlers.onDone?.({ text: full })
  }
  return full
}

async function runAndroidCapabilityStream(
  principal: string,
  connectionId: string,
  name: string,
  args: unknown,
  handlers: CapabilityStreamHandlers,
  ac: AbortController,
  confirmToken: string | undefined,
  settings: GatewaySettings,
): Promise<string> {
  const start = nativeBridgeCall<{ streamId: string }>(
    'invokeStream',
    {
      connectionId,
      name,
      arguments: args,
      confirmToken: confirmToken || undefined,
    },
    settings,
    true,
    principal,
  )
  const streamId = start.streamId
  if (!streamId) {
    const msg = t('errors.gateway.androidMissingStreamId')
    handlers.onError?.(msg)
    throw new GatewayError(msg)
  }

  return new Promise<string>((resolve, reject) => {
    let full = ''
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      unsub()
      ac.signal.removeEventListener('abort', onAbortLocal)
      fn()
    }

    const unsub = subscribeCapabilityStreamEvents((ev) => {
      if (ev.streamId !== streamId) return
      if (ev.event === 'delta' && typeof ev.text === 'string') {
        full += ev.text
        handlers.onDelta(ev.text)
      } else if (ev.event === 'done') {
        if (typeof ev.text === 'string' && ev.text && !full) full = ev.text
        handlers.onDone?.({ text: full, status: ev.status })
        finish(() => resolve(full))
      } else if (ev.event === 'error') {
        const msg = ev.error || t('errors.gateway.streamFailed')
        handlers.onError?.(msg)
        finish(() => reject(new GatewayError(msg)))
      }
    })

    const onAbortLocal = () => {
      try {
        nativeBridgeCall('cancelStream', { streamId }, settings, true, principal)
      } catch {
        /* best-effort */
      }
      const msg = t('errors.gateway.cancelled')
      handlers.onError?.(msg)
      finish(() => reject(new GatewayError(msg)))
    }
    if (ac.signal.aborted) onAbortLocal()
    else ac.signal.addEventListener('abort', onAbortLocal, { once: true })
  })
}

export async function exportGatewayAudit(
  settings = loadGatewaySettings(),
): Promise<string> {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    const data = nativeBridgeCall<{ text: string }>('audit.export', {}, settings)
    return data.text || ''
  }
  const url = `${settings.baseUrl}/v1/audit/export`
  const res = await fetch(url, { headers: authHeaders(settings) })
  if (!res.ok) throw new GatewayError(t('errors.gateway.auditExportFailed', { status: res.status }))
  return res.text()
}

export async function fetchGatewayAuditTail(
  limit = 50,
  settings = loadGatewaySettings(),
) {
  if (isNativeGatewayTransport(resolveGatewayTransport())) {
    return nativeBridgeCall<{ entries: unknown[] }>(
      'audit.tail',
      { limit },
      settings,
    )
  }
  return httpGatewayFetch<{ entries: unknown[] }>(
    `/v1/audit?limit=${limit}`,
    {},
    settings,
  )
}

export function isGatewayPaired(settings = loadGatewaySettings()): boolean {
  return Boolean(settings.hostSessionSecret.trim())
}

/**
 * Installed Android/iOS always has a native gateway session.
 * localStorage may still be empty until the inject script runs, or the
 * inject may race the first React render — pair over the bridge (no secret).
 */
export async function ensureNativeGatewayPaired(): Promise<boolean> {
  if (isGatewayPaired()) return true
  let transport: ReturnType<typeof resolveGatewayTransport>
  try {
    transport = resolveGatewayTransport()
  } catch {
    return false
  }
  if (!isNativeGatewayTransport(transport)) return false
  try {
    await pairGatewaySession()
    return isGatewayPaired()
  } catch {
    return false
  }
}

/**
 * Same path as the installed app: already paired, or pair now.
 * Loopback HTTP throws the probe/pair error (do not swallow into a vague
 * "not paired" and do not fall through to a direct cloud fetch).
 */
export async function ensureGatewayPaired(): Promise<void> {
  if (isGatewayPaired()) return
  const transport = resolveGatewayTransport()
  if (isNativeGatewayTransport(transport)) {
    const ok = await ensureNativeGatewayPaired()
    if (!ok) throw new GatewayError(t('errors.gateway.notPaired'))
    return
  }
  await pairGatewaySession()
}

export function appPrincipal(appId: string): string {
  return `app:${appId}`
}
