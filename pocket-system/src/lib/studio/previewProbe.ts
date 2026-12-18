/**
 * Preview probe: a script a package installs inside the previewed app document,
 * plus a two-way message channel between that script and the host.
 *
 * The previewed app runs in a sandbox with no same-origin access, so the host can
 * only talk to it with messages. One registry serves both preview paths:
 * - iframe path (web, desktop, iOS): the runner frame injects the scripts and
 *   `attachIframePreviewProbe` binds that frame's window.
 * - native path (installed Android): the overlay WebView injects the scripts and
 *   `attachNativePreviewProbe` binds the native RPC and its chrome event.
 *
 * The registry never names a package. The sandboxed document is the only place the
 * scripts run, so exported packages and the run view never carry them.
 */
import {
  STUDIO_PREVIEW_PROBE_EVENT,
  studioAgentPreviewCapture,
  studioAgentPreviewProbePost,
} from '../studioAgentNative.ts'
import { acceptCaptureDataUrl, captureStudioPreview } from './previewCapture.ts'

/** `source` on messages from the previewed document to the host. */
export const PREVIEW_PROBE_PREVIEW_SOURCE = 'sepzok-probe'
/** `source` on messages from the host to the previewed document. */
export const PREVIEW_PROBE_HOST_SOURCE = 'sepzok-probe-host'
/** Both directions drop a message whose JSON is longer than this. */
export const PREVIEW_PROBE_MAX_JSON = 65536
export const PREVIEW_PROBE_MAX_SCRIPT = 200000
export const PREVIEW_PROBE_MAX_COUNT = 8

const PROBE_ID = /^[A-Za-z0-9._-]{1,64}$/

export type PreviewProbeScript = { id: string; script: string }
export type PreviewProbeMessage = {
  probe: string
  type: string
  [key: string]: unknown
}

const scripts = new Map<string, string>()
const registryListeners = new Set<() => void>()
let registryVersion = 0

const messageListeners = new Map<string, Set<(msg: PreviewProbeMessage) => void>>()

type Transport = {
  kind: 'iframe' | 'native'
  post: (message: Record<string, unknown>) => boolean
}
let transport: Transport | null = null

function notifyRegistry(): void {
  registryVersion += 1
  for (const fn of registryListeners) fn()
}

export function isPreviewProbeId(id: unknown): id is string {
  return typeof id === 'string' && PROBE_ID.test(id)
}

/** Install a probe script. Registering the same id again replaces it. */
export function registerPreviewProbe(probe: PreviewProbeScript): () => void {
  if (!isPreviewProbeId(probe.id)) throw new Error('preview probe id is invalid')
  const script = typeof probe.script === 'string' ? probe.script : ''
  if (!script.trim()) throw new Error('preview probe script is empty')
  if (script.length > PREVIEW_PROBE_MAX_SCRIPT) {
    throw new Error('preview probe script is too large')
  }
  if (!scripts.has(probe.id) && scripts.size >= PREVIEW_PROBE_MAX_COUNT) {
    throw new Error('too many preview probes')
  }
  if (scripts.get(probe.id) !== script) {
    scripts.set(probe.id, script)
    notifyRegistry()
  }
  return () => {
    if (scripts.get(probe.id) === script) {
      scripts.delete(probe.id)
      notifyRegistry()
    }
  }
}

export function listPreviewProbes(): PreviewProbeScript[] {
  return [...scripts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([id, script]) => ({ id, script }))
}

export function getPreviewProbeVersion(): number {
  return registryVersion
}

export function subscribePreviewProbes(fn: () => void): () => void {
  registryListeners.add(fn)
  return () => {
    registryListeners.delete(fn)
  }
}

/** Which path the live preview is on right now. Null when no preview is bound. */
export function previewProbeTransportKind(): 'iframe' | 'native' | null {
  return transport?.kind ?? null
}

function bindTransport(next: Transport): () => void {
  transport = next
  return () => {
    if (transport === next) transport = null
  }
}

/** Parse a candidate inbound message. Null when it is not a well-formed probe message. */
export function parsePreviewProbeMessage(data: unknown): PreviewProbeMessage | null {
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  if (row.source !== PREVIEW_PROBE_PREVIEW_SOURCE) return null
  if (!isPreviewProbeId(row.probe)) return null
  if (typeof row.type !== 'string' || !row.type) return null
  let json: string
  try {
    json = JSON.stringify(row)
  } catch {
    return null
  }
  if (json.length > PREVIEW_PROBE_MAX_JSON) return null
  return row as PreviewProbeMessage
}

/** Route one inbound message to the listeners of its probe. */
export function dispatchPreviewProbeMessage(data: unknown): boolean {
  const msg = parsePreviewProbeMessage(data)
  if (!msg) return false
  const set = messageListeners.get(msg.probe)
  if (!set || set.size === 0) return false
  for (const fn of [...set]) fn(msg)
  return true
}

export function onPreviewProbeMessage(
  id: string,
  fn: (msg: PreviewProbeMessage) => void,
): () => void {
  if (!isPreviewProbeId(id)) throw new Error('preview probe id is invalid')
  let set = messageListeners.get(id)
  if (!set) {
    set = new Set()
    messageListeners.set(id, set)
  }
  set.add(fn)
  return () => {
    const cur = messageListeners.get(id)
    cur?.delete(fn)
    if (cur && cur.size === 0) messageListeners.delete(id)
  }
}

/**
 * Send a message to one probe script. False when no preview is bound, the preview
 * is not showing, or the message is too large. Callers surface that failure.
 */
export function postToPreviewProbe(
  id: string,
  message: { type: string } & Record<string, unknown>,
): boolean {
  if (!isPreviewProbeId(id) || !transport) return false
  if (typeof message.type !== 'string' || !message.type) return false
  const body = {
    ...message,
    source: PREVIEW_PROBE_HOST_SOURCE,
    probe: id,
  }
  try {
    if (JSON.stringify(body).length > PREVIEW_PROBE_MAX_JSON) return false
  } catch {
    return false
  }
  try {
    return transport.post(body)
  } catch {
    return false
  }
}

/**
 * Bind the iframe preview. Inbound messages count only when they come from that
 * frame's own window.
 */
export function attachIframePreviewProbe(
  getWindow: () => Window | null | undefined,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onMessage = (event: MessageEvent) => {
    const win = getWindow()
    if (!win || event.source !== win) return
    dispatchPreviewProbeMessage(event.data)
  }
  window.addEventListener('message', onMessage)
  const unbind = bindTransport({
    kind: 'iframe',
    post: (message) => {
      const win = getWindow()
      if (!win) return false
      win.postMessage(message, '*')
      return true
    },
  })
  return () => {
    window.removeEventListener('message', onMessage)
    unbind()
  }
}

/** Bind the installed Android overlay preview. */
export function attachNativePreviewProbe(): () => void {
  if (typeof window === 'undefined') return () => {}
  const onEvent = (event: Event) => {
    dispatchPreviewProbeMessage((event as CustomEvent<unknown>).detail)
  }
  window.addEventListener(STUDIO_PREVIEW_PROBE_EVENT, onEvent)
  const unbind = bindTransport({
    kind: 'native',
    post: (message) => studioAgentPreviewProbePost(message),
  })
  return () => {
    window.removeEventListener(STUDIO_PREVIEW_PROBE_EVENT, onEvent)
    unbind()
  }
}

/** Screenshot of the live preview on whichever path it is on. Null when none is bound. */
export async function capturePreviewForProbe(): Promise<string | null> {
  if (transport?.kind === 'native') {
    return acceptCaptureDataUrl(studioAgentPreviewCapture())
  }
  if (transport?.kind === 'iframe') return captureStudioPreview()
  return null
}

export function resetPreviewProbesForTests(): void {
  scripts.clear()
  registryListeners.clear()
  messageListeners.clear()
  transport = null
  registryVersion = 0
}
