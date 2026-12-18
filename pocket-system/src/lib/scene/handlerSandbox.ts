import {
  applyAppStorageMutation,
  getAppStorageSnapshot,
} from '../db.ts'
import { newId } from '../id.ts'
import { isStorageMutation } from '../runtime.ts'
import { buildSandboxStorageBridgeIife } from '../runtimeStorageBridge.ts'
import { assertPortPayloadSize, HANDLER_SOURCE_MAX_BYTES } from './payloads.ts'
import type { PortPayload } from './types.ts'

export const PORT_HANDLER_CHANNEL = 'sepzap-port-handler'

export type RunHandlerSandboxFn = (opts: {
  appId: string
  handlerSource: string
  payload: PortPayload
  timeoutMs: number
}) => Promise<PortPayload>

function embedClassicScript(source: string): string {
  return source.replace(/<\/script/gi, '<\\/script')
}

export function buildHandlerSandboxSrcdoc(opts: {
  handlerSource: string
  storage: Record<string, string>
}): string {
  const runner = `(function(){
  var SOURCE = ${JSON.stringify(PORT_HANDLER_CHANNEL)};
  function send(msg) {
    try { parent.postMessage(Object.assign({ source: SOURCE }, msg), '*'); } catch (e) {}
  }
  window.addEventListener('message', function (ev) {
    var data = ev.data;
    if (!data || data.source !== SOURCE || data.type !== 'invoke') return;
    var id = data.id;
    Promise.resolve()
      .then(function () {
        if (typeof handlePort !== 'function') throw new Error('未处理');
        return handlePort(data.payload);
      })
      .then(function (result) { send({ type: 'result', id: id, result: result }); })
      .catch(function (err) { send({ type: 'error', id: id, error: String(err && err.message || err) }); });
  });
  send({ type: 'ready' });
})();`
  return [
    '<!doctype html><html><head></head><body>',
    `<script>${buildSandboxStorageBridgeIife(opts.storage)}</script>`,
    `<script>${embedClassicScript(opts.handlerSource)}</script>`,
    `<script>${runner}</script>`,
    '</body></html>',
  ].join('')
}

function assertHandlerSourceSize(source: string): void {
  const n = new TextEncoder().encode(source).length
  if (n > HANDLER_SOURCE_MAX_BYTES) {
    throw new Error(`处理脚本过大（${n} 字节，上限 ${HANDLER_SOURCE_MAX_BYTES}）`)
  }
}

let runImpl: RunHandlerSandboxFn | null = null
let sandboxTail: Promise<void> = Promise.resolve()

export function setRunHandlerSandboxForTests(fn: RunHandlerSandboxFn | null): void {
  runImpl = fn
}

async function enqueueSandbox<T>(fn: () => Promise<T>): Promise<T> {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const prev = sandboxTail
  sandboxTail = prev.then(() => gate, () => gate)
  await prev.catch(() => undefined)
  try {
    return await fn()
  } finally {
    release()
  }
}

function defaultRunHandlerSandbox(
  opts: Parameters<RunHandlerSandboxFn>[0],
): Promise<PortPayload> {
  if (typeof document === 'undefined') {
    throw new Error('处理沙箱不可用')
  }
  assertHandlerSourceSize(opts.handlerSource)
  return enqueueSandbox(async () => {
    const storage = await getAppStorageSnapshot(opts.appId)
    const srcdoc = buildHandlerSandboxSrcdoc({
      handlerSource: opts.handlerSource,
      storage,
    })
    const invokeId = newId('ph')
    const iframe = document.createElement('iframe')
    iframe.setAttribute('sandbox', 'allow-scripts')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.style.cssText =
      'position:absolute;width:0;height:0;border:0;visibility:hidden;pointer-events:none'
    const destroyed = { current: false }
    let onMessage: ((event: MessageEvent) => void) | null = null
    const destroy = () => {
      if (destroyed.current) return
      destroyed.current = true
      if (onMessage) window.removeEventListener('message', onMessage)
      iframe.remove()
    }
    const result = await new Promise<PortPayload>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        destroy()
        reject(new Error('处理超时'))
      }, opts.timeoutMs)
      const finish = (fn: () => void) => {
        window.clearTimeout(timer)
        destroy()
        fn()
      }
      onMessage = (event: MessageEvent) => {
        if (event.source !== iframe.contentWindow) return
        const data = event.data
        if (isStorageMutation(data)) {
          void (async () => {
            try {
              if (data.method === 'clear') {
                await applyAppStorageMutation(opts.appId, { method: 'clear' })
              } else if (data.method === 'removeItem' && data.key) {
                await applyAppStorageMutation(opts.appId, {
                  method: 'removeItem',
                  key: data.key,
                })
              } else if (data.method === 'setItem' && data.key != null) {
                await applyAppStorageMutation(opts.appId, {
                  method: 'setItem',
                  key: data.key,
                  value: data.value ?? '',
                })
              }
            } catch (err) {
              console.error('[sepzok] port handler storage persist failed', err)
            }
          })()
          return
        }
        if (!data || data.source !== PORT_HANDLER_CHANNEL) return
        if (data.type === 'ready') {
          iframe.contentWindow?.postMessage(
            {
              source: PORT_HANDLER_CHANNEL,
              type: 'invoke',
              id: invokeId,
              payload: opts.payload,
            },
            '*',
          )
          return
        }
        if (data.id !== invokeId) return
        if (data.type === 'result') {
          finish(() => {
            try {
              const payload = data.result as PortPayload
              if (!payload || typeof payload !== 'object') {
                reject(new Error('处理脚本未返回载荷'))
                return
              }
              assertPortPayloadSize(payload)
              resolve(payload)
            } catch (err) {
              reject(err instanceof Error ? err : new Error(String(err)))
            }
          })
          return
        }
        if (data.type === 'error') {
          finish(() => reject(new Error(String(data.error || '未处理'))))
        }
      }
      window.addEventListener('message', onMessage)
      iframe.srcdoc = srcdoc
      document.body.appendChild(iframe)
    })
    return result
  })
}

export async function runHandlerSandbox(
  opts: Parameters<RunHandlerSandboxFn>[0],
): Promise<PortPayload> {
  const impl = runImpl || defaultRunHandlerSandbox
  return impl(opts)
}

export function resetHandlerSandboxForTests(): void {
  runImpl = null
  sandboxTail = Promise.resolve()
}
