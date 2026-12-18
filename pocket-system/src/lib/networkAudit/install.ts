import { t } from '../i18n/runtime.ts'
import {
  classifyNetworkUrl,
  resolveNetworkHref,
  shouldAuditUrl,
} from './policy.ts'
import {
  ingestAppNetworkAudit,
  isNetworkBlocked,
  recordNetworkAudit,
  setNetworkBlocked,
} from './store.ts'
import { NETWORK_BLOCKED_CODE } from './types.ts'

function blockedError(): Error {
  const err = new TypeError(t('settings.networkAudit.blockedError'))
  err.name = NETWORK_BLOCKED_CODE
  return err
}

function requestHref(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (typeof URL !== 'undefined' && input instanceof URL) return input.href
  if (input && typeof input === 'object' && 'url' in input) {
    return String((input as Request).url)
  }
  return String(input)
}

function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return String(init.method).toUpperCase()
  if (typeof Request !== 'undefined' && input instanceof Request) {
    return input.method.toUpperCase()
  }
  return 'GET'
}

function wrapFetch(target: typeof globalThis): void {
  const orig = target.fetch
  if (typeof orig !== 'function') return
  target.fetch = function pocketAuditedFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    const href = resolveNetworkHref(requestHref(input))
    const method = requestMethod(input, init)
    if (!shouldAuditUrl(href)) {
      return orig.call(target, input as RequestInfo, init)
    }
    if (isNetworkBlocked()) {
      recordNetworkAudit({
        method,
        url: href,
        source: 'host',
        outcome: 'blocked',
        kind: 'fetch',
      })
      return Promise.reject(blockedError())
    }
    return orig.call(target, input as RequestInfo, init).then(
      (res) => {
        recordNetworkAudit({
          method,
          url: href,
          source: 'host',
          outcome: 'ok',
          status: res.status,
          kind: 'fetch',
        })
        return res
      },
      (err: unknown) => {
        recordNetworkAudit({
          method,
          url: href,
          source: 'host',
          outcome: 'error',
          error: err instanceof Error ? err.message : String(err),
          kind: 'fetch',
        })
        throw err
      },
    )
  }
}

function wrapXhr(target: typeof globalThis): void {
  const XHR = target.XMLHttpRequest
  if (!XHR || !XHR.prototype) return
  const origOpen = XHR.prototype.open
  const origSend = XHR.prototype.send
  XHR.prototype.open = function pocketAuditedOpen(
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ) {
    ;(this as XMLHttpRequest & { __sepzokNet?: { method: string; url: string } }).__sepzokNet =
      {
        method: String(method || 'GET').toUpperCase(),
        url: resolveNetworkHref(String(url)),
      }
    return origOpen.apply(this, [method, url, ...rest] as unknown as Parameters<
      typeof origOpen
    >)
  }
  XHR.prototype.send = function pocketAuditedSend(
    body?: Document | XMLHttpRequestBodyInit | null,
  ) {
    const meta = (this as XMLHttpRequest & { __sepzokNet?: { method: string; url: string } })
      .__sepzokNet
    const href = meta?.url || ''
    const method = meta?.method || 'GET'
    if (href && shouldAuditUrl(href) && isNetworkBlocked()) {
      recordNetworkAudit({
        method,
        url: href,
        source: 'host',
        outcome: 'blocked',
        kind: 'xhr',
      })
      this.dispatchEvent(new Event('error'))
      return
    }
    if (href && shouldAuditUrl(href)) {
      this.addEventListener('loadend', () => {
        const failed = this.status === 0
        recordNetworkAudit({
          method,
          url: href,
          source: 'host',
          outcome: failed ? 'error' : 'ok',
          status: failed ? undefined : this.status,
          kind: 'xhr',
        })
      })
    }
    return origSend.call(this, body)
  }
}

function wrapWebSocket(target: typeof globalThis): void {
  const Orig = target.WebSocket
  if (!Orig) return
  const Wrapped = function pocketAuditedWebSocket(
    url: string | URL,
    protocols?: string | string[],
  ) {
    const href = resolveNetworkHref(String(url))
    if (shouldAuditUrl(href) && isNetworkBlocked()) {
      recordNetworkAudit({
        method: 'WS',
        url: href,
        source: 'host',
        outcome: 'blocked',
        kind: 'ws',
      })
      throw blockedError()
    }
    if (shouldAuditUrl(href)) {
      recordNetworkAudit({
        method: 'WS',
        url: href,
        source: 'host',
        outcome: 'ok',
        kind: 'ws',
      })
    }
    return protocols === undefined ? new Orig(url) : new Orig(url, protocols)
  } as unknown as typeof WebSocket
  Wrapped.prototype = Orig.prototype
  Object.defineProperty(Wrapped, 'CONNECTING', { value: Orig.CONNECTING })
  Object.defineProperty(Wrapped, 'OPEN', { value: Orig.OPEN })
  Object.defineProperty(Wrapped, 'CLOSING', { value: Orig.CLOSING })
  Object.defineProperty(Wrapped, 'CLOSED', { value: Orig.CLOSED })
  target.WebSocket = Wrapped
}

function wrapEventSource(target: typeof globalThis): void {
  const Orig = target.EventSource
  if (!Orig) return
  const Wrapped = function pocketAuditedEventSource(
    url: string | URL,
    eventSourceInitDict?: EventSourceInit,
  ) {
    const href = resolveNetworkHref(String(url))
    if (shouldAuditUrl(href) && isNetworkBlocked()) {
      recordNetworkAudit({
        method: 'GET',
        url: href,
        source: 'host',
        outcome: 'blocked',
        kind: 'eventsource',
      })
      throw blockedError()
    }
    if (shouldAuditUrl(href)) {
      recordNetworkAudit({
        method: 'GET',
        url: href,
        source: 'host',
        outcome: 'ok',
        kind: 'eventsource',
      })
    }
    return new Orig(url, eventSourceInitDict)
  } as unknown as typeof EventSource
  Wrapped.prototype = Orig.prototype
  Object.defineProperty(Wrapped, 'CONNECTING', { value: Orig.CONNECTING })
  Object.defineProperty(Wrapped, 'OPEN', { value: Orig.OPEN })
  Object.defineProperty(Wrapped, 'CLOSED', { value: Orig.CLOSED })
  target.EventSource = Wrapped
}

function wrapBeacon(target: typeof globalThis): void {
  const nav = target.navigator
  if (!nav || typeof nav.sendBeacon !== 'function') return
  const orig = nav.sendBeacon.bind(nav)
  nav.sendBeacon = function pocketAuditedBeacon(url: string | URL, data?: BodyInit | null) {
    const href = resolveNetworkHref(String(url))
    if (!shouldAuditUrl(href)) return orig(url, data)
    if (isNetworkBlocked()) {
      recordNetworkAudit({
        method: 'POST',
        url: href,
        source: 'host',
        outcome: 'blocked',
        kind: 'beacon',
      })
      return false
    }
    recordNetworkAudit({
      method: 'POST',
      url: href,
      source: 'host',
      outcome: 'ok',
      kind: 'beacon',
    })
    return orig(url, data)
  }
}

function observeResources(target: typeof globalThis): void {
  const PO = target.PerformanceObserver
  if (!PO) return
  try {
    const observer = new PO((list) => {
      for (const entry of list.getEntries()) {
        const resource = entry as PerformanceResourceTiming
        const initiator = resource.initiatorType
        if (initiator === 'fetch' || initiator === 'xmlhttprequest') continue
        const href = resource.name
        if (!shouldAuditUrl(href)) continue
        recordNetworkAudit({
          method: 'GET',
          url: href,
          source: 'host',
          outcome:
            isNetworkBlocked() && classifyNetworkUrl(href) === 'remote'
              ? 'blocked'
              : 'ok',
          kind: 'resource',
        })
      }
    })
    observer.observe({ type: 'resource', buffered: true })
  } catch {
    /* observer type unsupported */
  }
}

function listenIframeEvents(target: Window): void {
  target.addEventListener('message', (event: MessageEvent) => {
    const data = event.data
    if (
      !data ||
      (data.source !== 'sepzap-network-audit' && data.source !== 'pocket-network-audit') ||
      data.type !== 'event'
    ) {
      return
    }
    ingestAppNetworkAudit(data.entry)
  })
}

export function installHostNetworkAudit(): void {
  const target = globalThis as typeof globalThis & {
    __sepzokHostNetworkAuditInstalled?: boolean
  }
  if (target.__sepzokHostNetworkAuditInstalled) return
  target.__sepzokHostNetworkAuditInstalled = true
  wrapFetch(target)
  wrapXhr(target)
  wrapWebSocket(target)
  wrapEventSource(target)
  wrapBeacon(target)
  observeResources(target)
  if (typeof window !== 'undefined') listenIframeEvents(window)
  setNetworkBlocked(isNetworkBlocked())
}
