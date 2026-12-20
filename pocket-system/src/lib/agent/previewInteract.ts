import { PERSONAL_WEB, PERSONAL_SANDBOX, PERSONAL_PERMISSIONS } from '../personalWeb.ts'
import { previewStore } from './previewStore.ts'
import type { PocketApp } from '../../types.ts'
import type { AppFileMap } from '../../types.ts'
import { getCloudApiBase } from '../cloud/index.ts'
import {
  matchCapabilityFixture,
  parseCapabilityFixtures,
  type CapabilityFixture,
} from './appTestRunner.ts'
import { isAppTestAssetPath } from '../runtime/assembleWorkspace.mjs'
import {
  buildRuntimeDocument,
  isCapabilityBridgeRequest,
  isInteractReadyMessage,
  isInteractResponseMessage,
  type InteractPreviewAction,
  type CapabilityBridgeRequest,
} from '../runtime.ts'
import {
  LLM_IMAGE_MAX_BYTES,
  estimateDataUrlBytes,
} from '../llm/messageContent.ts'
import { HIDDEN_PROBE_FRAME_STYLE } from './hiddenFrame.ts'

export const DEFAULT_INTERACT_WAIT_MS = 1500
export const MAX_INTERACT_WAIT_MS = 4000
/** Circuit breaker only — far above a normal page walk. */
export const MAX_INTERACT_PREVIEW_PER_RUN = 80
const COMMAND_TIMEOUT_MS = 8000
const BOOT_TIMEOUT_MS = 4000
const SANDBOX = PERSONAL_WEB ? PERSONAL_SANDBOX : 'allow-scripts allow-forms allow-modals allow-popups'

export type PreviewInteractRequest = {
  action: InteractPreviewAction
  ref?: string
  selector?: string
  value?: string
  text?: string
  timeoutMs?: number
}

export type PreviewInteractResult = {
  ok: boolean
  unsupported?: boolean
  rebuilt?: boolean
  snapshot?: string
  dataUrl?: string
  logs?: string[]
  error?: string
}

export type PreviewInteractRunOptions = {
  recordContractVersion?: PocketApp['recordContractVersion']
  requestedCapabilities?: PocketApp['requestedCapabilities']
  files: AppFileMap
  entry: string
  request: PreviewInteractRequest
}

export type PreviewInteractRunner = (
  options: PreviewInteractRunOptions,
) => Promise<PreviewInteractResult>

type SessionOwner = object

type LiveSession = {
  owner: SessionOwner
  fileHash: string
  iframe: HTMLIFrameElement
  fixtures: CapabilityFixture[]
  seq: number
  pending: Map<
    number,
    {
      resolve: (value: PreviewInteractResult) => void
      reject: (err: Error) => void
    }
  >
  onMessage: (event: MessageEvent) => void
}

let injectedRunner: PreviewInteractRunner | null = null
let active: LiveSession | null = null

export function setPreviewInteractRunner(
  runner: PreviewInteractRunner | null,
): void {
  injectedRunner = runner
}

export function clampInteractWaitMs(raw?: number): number {
  if (raw === undefined || Number.isNaN(raw)) return DEFAULT_INTERACT_WAIT_MS
  const n = Math.floor(Number(raw))
  if (!Number.isFinite(n) || n < 0) return DEFAULT_INTERACT_WAIT_MS
  return Math.min(MAX_INTERACT_WAIT_MS, n)
}

/** Hash of srcdoc-bound app files (excludes tests/**). */
export function shouldReuseInteractSession(
  activeHash: string | null | undefined,
  nextHash: string,
): boolean {
  return Boolean(activeHash) && activeHash === nextHash
}

export function staleRefAfterRebuild(
  rebuilt: boolean,
  action: PreviewInteractRequest['action'],
  ref?: string,
): boolean {
  // Keep in sync with StudioInteractOutcome.staleRefAfterRebuild (Kotlin).
  if (!rebuilt || !ref) return false
  return action === 'click' || action === 'fill' || action === 'wait'
}

export function hashInteractWorkspace(
  files: AppFileMap,
  entry: string,
  permissions?: PocketApp["requestedCapabilities"],
  recordContractVersion?: PocketApp['recordContractVersion'],
): string {
  const keys = Object.keys(files)
    .filter((p) => !isAppTestAssetPath(p))
    .sort()
  return `version:${recordContractVersion}\npermissions:${JSON.stringify(permissions)}\nentry:${entry}\n` + keys.map((k) => `${k}\n${files[k] ?? ''}`).join('\n\0')
}

export function disposePreviewInteract(): void {
  if (!active) return
  const session = active
  active = null
  if (typeof window !== 'undefined') {
    window.removeEventListener('message', session.onMessage)
  }
  for (const pending of session.pending.values()) {
    pending.reject(new Error('查看预览已结束'))
  }
  session.pending.clear()
  session.iframe.remove()
}

function replyCapability(
  source: MessageEventSource | null,
  id: number,
  result: unknown,
  error?: string,
): void {
  if (!source || !('postMessage' in source)) return
  ;(source as Window).postMessage(
    {
      source: 'sepzap-capability',
      type: 'response',
      id,
      result,
      error,
    },
    '*',
  )
}

function handleStubCapability(
  event: MessageEvent,
  req: CapabilityBridgeRequest,
  fixtures: CapabilityFixture[],
): void {
  const source = event.source
  void (async () => {
    try {
      if (req.method === 'listCapabilities') {
        replyCapability(
          source,
          req.id,
          fixtures.map((f) => ({
            connectionId: f.connectionId,
            name: f.name,
            connectionLabel: f.connectionId,
          })),
        )
        return
      }
      if (req.method === 'cancelStream') {
        replyCapability(source, req.id, { ok: true })
        return
      }
      const connectionId = String(req.params?.connectionId || '')
      const name = String(req.params?.name || '')
      const args = req.params?.arguments ?? {}
      const matched = matchCapabilityFixture(
        fixtures,
        connectionId,
        name,
        args,
      )
      const postStream = (
        payload: { event: 'delta' | 'done' | 'error'; text?: string; error?: string },
      ) => {
        if (!source || !('postMessage' in source)) return
        ;(source as Window).postMessage(
          { source: 'sepzap-capability', type: 'stream', id: req.id, ...payload },
          '*',
        )
      }
      if (matched.error || !matched.fixture) {
        if (req.method === 'invokeStream') {
          replyCapability(source, req.id, { ok: true, streaming: true })
          postStream({ event: 'error', error: matched.error || '无 fixture' })
          return
        }
        replyCapability(source, req.id, undefined, matched.error)
        return
      }
      const fx = matched.fixture
      if (req.method === 'invoke') {
        if (fx.error) replyCapability(source, req.id, undefined, fx.error)
        else replyCapability(source, req.id, fx.result)
        return
      }
      if (req.method === 'invokeStream') {
        replyCapability(source, req.id, { ok: true, streaming: true })
        if (fx.error) {
          postStream({ event: 'error', error: fx.error })
          return
        }
        for (const d of fx.stream?.deltas || []) {
          postStream({ event: 'delta', text: d })
        }
        postStream({ event: 'done', text: fx.stream?.doneText ?? '' })
        return
      }
      replyCapability(source, req.id, undefined, `未知方法：${req.method}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      replyCapability(source, req.id, undefined, msg)
    }
  })()
}

function createIframe(): HTMLIFrameElement {
  const iframe = document.createElement('iframe')
    if (PERSONAL_WEB) iframe.setAttribute('allow', PERSONAL_PERMISSIONS)
  iframe.setAttribute('sandbox', SANDBOX)
  iframe.setAttribute('aria-hidden', 'true')
  iframe.title = 'pocket-preview-interact'
  iframe.style.cssText = HIDDEN_PROBE_FRAME_STYLE
  return iframe
}

function bootSession(session: LiveSession, srcdoc: string): Promise<void> {
  const iframe = session.iframe
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (err?: Error) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      window.removeEventListener('message', onReady)
      if (err) reject(err)
      else resolve()
    }
    const onReady = (event: MessageEvent) => {
      if (iframe.contentWindow && event.source !== iframe.contentWindow) return
      if (!isInteractReadyMessage(event.data)) return
      finish()
    }
    const timer = window.setTimeout(() => {
      finish(new Error('查看预览超时'))
    }, BOOT_TIMEOUT_MS)
    window.addEventListener('message', onReady)
    window.addEventListener('message', session.onMessage)
    document.body.appendChild(iframe)
    iframe.srcdoc = srcdoc
  })
}

async function openSession(
  owner: SessionOwner,
  files: AppFileMap,
  entry: string,
  requestedCapabilities: PocketApp['requestedCapabilities'],
  recordContractVersion?: PocketApp['recordContractVersion'],
): Promise<LiveSession> {
  const store = previewStore(files, requestedCapabilities, recordContractVersion)
  const fixturesParsed = parseCapabilityFixtures(files)
  if (!Array.isArray(fixturesParsed)) {
    throw new Error(fixturesParsed.error)
  }
  const srcdoc = buildRuntimeDocument(files, entry, {
    storageSnapshot: {},
    storeBridge: Boolean(store),
    capabilityBridge: true,
    cloudApiBase: getCloudApiBase(),
    interactHarness: true,
  }).srcdoc
  const iframe = createIframe()
  const pending = new Map<
    number,
    {
      resolve: (value: PreviewInteractResult) => void
      reject: (err: Error) => void
    }
  >()
  const session: LiveSession = {
    owner,
    fileHash: hashInteractWorkspace(files, entry, requestedCapabilities, recordContractVersion),
    iframe,
    fixtures: fixturesParsed,
    seq: 0,
    pending,
    onMessage: (event: MessageEvent) => {
      if (iframe.contentWindow && event.source !== iframe.contentWindow) return
      store?.(iframe.contentWindow, event)
      if (!PERSONAL_WEB && isCapabilityBridgeRequest(event.data)) {
        handleStubCapability(event, event.data, session.fixtures)
        return
      }
      if (!isInteractResponseMessage(event.data)) return
      const waiter = pending.get(event.data.id)
      if (!waiter) return
      pending.delete(event.data.id)
      if (!event.data.ok) {
        waiter.resolve({
          ok: false,
          error: event.data.error || '查看预览没成功',
        })
        return
      }
      const result = event.data.result || {}
      waiter.resolve({
        ok: true,
        snapshot: result.snapshot,
        dataUrl: result.dataUrl,
        logs: result.logs,
      })
    },
  }
  try {
    await bootSession(session, srcdoc)
  } catch (err) {
    if (typeof window !== 'undefined') {
      window.removeEventListener('message', session.onMessage)
    }
    iframe.remove()
    throw err
  }
  return session
}

function sendCommand(
  session: LiveSession,
  request: PreviewInteractRequest,
): Promise<PreviewInteractResult> {
  const win = session.iframe.contentWindow
  if (!win) {
    return Promise.resolve({ ok: false, error: '现在没法查看预览' })
  }
  const id = ++session.seq
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      session.pending.delete(id)
      resolve({ ok: false, error: '查看预览超时' })
    }, COMMAND_TIMEOUT_MS)
    session.pending.set(id, {
      resolve: (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      reject: (err) => {
        window.clearTimeout(timer)
        reject(err)
      },
    })
    win.postMessage(
      {
        source: 'sepzap-interact',
        type: 'request',
        id,
        action: request.action,
        payload: {
          ref: request.ref,
          selector: request.selector,
          value: request.value,
          text: request.text,
          timeoutMs: clampInteractWaitMs(request.timeoutMs),
        },
      },
      '*',
    )
  })
}

function clipDataUrl(dataUrl: string | undefined): string | undefined {
  if (!dataUrl?.startsWith('data:image/')) return undefined
  if (estimateDataUrlBytes(dataUrl) > LLM_IMAGE_MAX_BYTES) return undefined
  return dataUrl
}

export async function runPreviewInteract(
  owner: SessionOwner,
  options: PreviewInteractRunOptions,
): Promise<PreviewInteractResult> {
  if (injectedRunner) {
    return injectedRunner(options)
  }

  if (typeof document === 'undefined') {
    return { ok: false, unsupported: true, error: '现在没法查看预览' }
  }

  const nextHash = hashInteractWorkspace(options.files, options.entry, options.requestedCapabilities, options.recordContractVersion)
  let rebuilt = false
  // Files, permissions and record contract only — ToolHost createWorkspace() is a new object every call, so
  // owner identity would rebuild the iframe and expire every ref.
  if (!shouldReuseInteractSession(active?.fileHash, nextHash)) {
    disposePreviewInteract()
    try {
      active = await openSession(owner, options.files, options.entry, options.requestedCapabilities, options.recordContractVersion)
      rebuilt = true
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { ok: false, error: msg }
    }
  }

  if (!active) {
    return { ok: false, error: '现在没法查看预览' }
  }

  if (staleRefAfterRebuild(rebuilt, options.request.action, options.request.ref)) {
    const snap = await sendCommand(active, { action: 'snapshot' })
    return {
      ok: false,
      rebuilt: true,
      snapshot: snap.snapshot,
      error:
        '查看预览已按最新文件重建，先前的 ref 已失效。请用下面最新 snapshot 的 ref 再点。',
    }
  }

  const result = await sendCommand(active, options.request)
  if (result.ok && result.dataUrl) {
    const clipped = clipDataUrl(result.dataUrl)
    if (!clipped) {
      return { ok: false, rebuilt, error: '截图过大或格式无效' }
    }
    return { ...result, rebuilt, dataUrl: clipped }
  }
  return { ...result, rebuilt }
}

export function formatInteractContent(result: PreviewInteractResult): string {
  if (result.unsupported) {
    return ['现在没法查看预览。', '请在已安装的随造里再试。'].join('\n')
  }
  const parts: string[] = []
  if (result.rebuilt) parts.push('已按最新内容重新查看预览。')
  if (!result.ok) {
    parts.push(result.error || '查看预览没成功')
    if (result.snapshot != null) {
      parts.push(result.snapshot === '' ? '(empty)' : result.snapshot)
    }
    appendInteractLogs(parts, result.logs)
    return parts.join('\n')
  }
  if (result.dataUrl) parts.push('已截图。')
  if (result.snapshot != null) {
    parts.push(result.snapshot === '' ? '(empty)' : result.snapshot)
  } else if (!result.dataUrl) {
    parts.push('已查看预览。')
  }
  appendInteractLogs(parts, result.logs)
  return parts.join('\n')
}

function appendInteractLogs(parts: string[], logs?: string[]): void {
  if (!logs || logs.length === 0) return
  parts.push('运行日志（不计失败，供参考）：')
  for (const line of logs.slice(-30)) parts.push(line)
}
