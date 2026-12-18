import { isNativeShell } from '../a2hs.ts'
import { dispatchHostCustomEvent } from '../bridgeChannel.ts'
import { contributedChangeEvents } from './contributedPacks.ts'
import { desktopNativeEventName as nameDesktopNativeEvent } from './desktopHostEvents.ts'

const OK_PATH = '/__sepzok/ondevice/ok'
const EVENTS_PATH = '/__sepzok/ondevice/events'
const LLM_RPC = '/__sepzok/llmRpc'
export type DesktopRpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown>
}

let ready = false
let probing: Promise<boolean> | null = null
let events: EventSource | null = null

export function isDesktopOnDeviceReady(): boolean {
  return ready
}

export function resetDesktopOnDeviceHostForTests(): void {
  ready = false
  probing = null
  events?.close()
  events = null
}

function canProbe(): boolean {
  if (typeof window === 'undefined') return false
  if (typeof window.location === 'undefined') return false
  try {
    if (isNativeShell()) return false
  } catch {
    return false
  }
  if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
    return false
  }
  return true
}

function parseEnvelope(raw: string): DesktopRpcEnvelope {
  try {
    const parsed = JSON.parse(raw) as DesktopRpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed' } }
  }
}

function rpcSync(path: string, method: string, body: Record<string, unknown>): DesktopRpcEnvelope {
  if (!ready) {
    return { ok: false, status: 501, body: { error: 'desktop on-device host unavailable' } }
  }
  const xhr = new XMLHttpRequest()
  xhr.open('POST', path, false)
  xhr.setRequestHeader('Content-Type', 'application/json')
  try {
    xhr.send(JSON.stringify({ method, body }))
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed' } }
  }
  return parseEnvelope(xhr.responseText || '')
}

export function desktopLlmRpc(
  method: string,
  body: Record<string, unknown> = {},
): DesktopRpcEnvelope {
  return rpcSync(LLM_RPC, method, body)
}

export function desktopEngineRpc(
  path: string,
  method: string,
  body: Record<string, unknown> = {},
): DesktopRpcEnvelope {
  if (!path.trim()) {
    return { ok: false, status: 501, body: { error: 'desktop on-device host unavailable' } }
  }
  return rpcSync(path, method, body)
}

/** Which page listener should receive one desktop host event. */
export function desktopNativeEventName(ev: Record<string, unknown>): string {
  return nameDesktopNativeEvent(ev)
}

function routeNativeEvent(ev: Record<string, unknown>): void {
  dispatchHostCustomEvent(desktopNativeEventName(ev), ev)
}

function listenEvents(): void {
  if (events || typeof EventSource === 'undefined') return
  events = new EventSource(EVENTS_PATH)
  events.onmessage = (msg) => {
    try {
      const ev = JSON.parse(msg.data) as Record<string, unknown>
      if (ev && typeof ev === 'object') routeNativeEvent(ev)
    } catch {
      /* ignore malformed sse */
    }
  }
}

export async function probeDesktopOnDeviceHost(): Promise<boolean> {
  if (ready) return true
  if (!canProbe()) return false
  if (probing) return probing
  probing = (async () => {
    try {
      const res = await fetch(OK_PATH, { method: 'GET' })
      ready = res.ok
      if (ready) {
        listenEvents()
        window.dispatchEvent(new Event('sepzok-speech-ondevice-changed'))
        window.dispatchEvent(new Event('sepzok-llm-ondevice-changed'))
        for (const name of contributedChangeEvents()) {
          window.dispatchEvent(new Event(name))
        }
        window.dispatchEvent(new Event('pocket-ondevice-memory-status'))
      }
      return ready
    } catch {
      ready = false
      return false
    } finally {
      probing = null
    }
  })()
  return probing
}

export function bindDesktopOnDeviceHost(): () => void {
  void probeDesktopOnDeviceHost()
  return () => {
    events?.close()
    events = null
  }
}

if (typeof window !== 'undefined') {
  void probeDesktopOnDeviceHost()
}
