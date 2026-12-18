import http from 'node:http'
import net from 'node:net'
import crypto from 'node:crypto'
import {
  cdpValue,
  evalTimeoutMs,
  pickDefaultContextIdForFrame,
  pickLiveEntryFrameId,
  pickLivePreviewPages,
  pickWebviewPages,
  raceTimeout,
  timeoutError,
} from '../../scripts/lib/webview-cdp.mjs'

const port = process.env.WEBVIEW_CDP_PORT || '9922'

function getJson(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (r) => {
        let d = ''
        r.on('data', (c) => {
          d += String(c)
        })
        r.on('end', () => {
          try {
            resolve(JSON.parse(d))
          } catch (e) {
            reject(new Error(`bad json from ${url}: ${d.slice(0, 80)}`))
          }
        })
      })
      .on('error', reject)
  })
}

/**
 * Parse complete WebSocket frames. Continuation is assembled by the caller.
 * @param {Buffer} buf
 * @returns {{ rest: Buffer, frames: { fin: boolean, op: number, payload: Buffer }[] }}
 */
export function takeWsFrames(buf) {
  const frames = []
  let offset = 0
  while (buf.length - offset >= 2) {
    const b0 = buf[offset]
    const b1 = buf[offset + 1]
    const fin = (b0 & 0x80) !== 0
    const op = b0 & 0x0f
    const masked = (b1 & 0x80) !== 0
    let len = b1 & 0x7f
    let hdr = 2
    if (len === 126) {
      if (buf.length - offset < 4) break
      len = buf.readUInt16BE(offset + 2)
      hdr = 4
    } else if (len === 127) {
      if (buf.length - offset < 10) break
      len = Number(buf.readBigUInt64BE(offset + 2))
      hdr = 10
    }
    const maskLen = masked ? 4 : 0
    if (buf.length - offset < hdr + maskLen + len) break
    const payloadStart = offset + hdr + maskLen
    let payload = buf.slice(payloadStart, payloadStart + len)
    if (masked) {
      const mask = buf.slice(offset + hdr, offset + hdr + 4)
      payload = Buffer.from(payload)
      for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4]
    }
    frames.push({ fin, op, payload })
    offset = payloadStart + len
  }
  return { rest: buf.slice(offset), frames }
}

/**
 * @param {string} text
 * @param {Map<number, (msg: any) => void>} pending
 * @param {(method: string, params: any) => void} emit
 */
export function dispatchCdpJson(text, pending, emit) {
  const msg = JSON.parse(text)
  if (msg.method) emit(String(msg.method), msg.params || {})
  if (msg.id != null && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
}

function openCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const { hostname, pathname, port: wsPort } = new URL(wsUrl)
    const key = crypto.randomBytes(16).toString('base64')
    const socket = net.connect(Number(wsPort) || 80, hostname, () => {
      socket.write(
        `GET ${pathname} HTTP/1.1\r\nHost: ${hostname}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
      )
    })
    let buf = Buffer.alloc(0)
    let assembling = null
    let handshaken = false
    const pending = new Map()
    /** @type {Map<string, Set<(params: any) => void>>} */
    const emitters = new Map()
    let id = 0
    let closed = false
    const failPending = (err) => {
      for (const [, res] of pending) res({ error: { message: err.message } })
      pending.clear()
    }
    function emit(method, params) {
      const set = emitters.get(method)
      if (!set) return
      for (const fn of [...set]) {
        try {
          fn(params)
        } catch {
          /* listener */
        }
      }
    }
    socket.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      if (!handshaken) {
        const idx = buf.indexOf('\r\n\r\n')
        if (idx >= 0) {
          handshaken = true
          buf = buf.slice(idx + 4)
        } else return
      }
      const taken = takeWsFrames(buf)
      buf = taken.rest
      for (const frame of taken.frames) {
        if (frame.op === 8) {
          closed = true
          failPending(new Error('cdp-closed'))
          socket.destroy()
          return
        }
        if (frame.op === 9 || frame.op === 10) continue
        if (frame.op === 1 || frame.op === 2) assembling = frame.payload
        else if (frame.op === 0 && assembling) {
          assembling = Buffer.concat([assembling, frame.payload])
        }
        if (frame.fin && assembling && (frame.op === 0 || frame.op === 1 || frame.op === 2)) {
          const text = assembling.toString()
          assembling = null
          try {
            dispatchCdpJson(text, pending, emit)
          } catch {
            /* ignore */
          }
        }
      }
    })
    socket.on('error', reject)
    socket.on('close', () => {
      closed = true
      failPending(new Error('cdp-closed'))
    })
    const send = (method, params) =>
      new Promise((res, rej) => {
        if (closed) {
          rej(new Error('cdp-closed'))
          return
        }
        const mid = ++id
        pending.set(mid, res)
        const p = Buffer.from(JSON.stringify({ id: mid, method, params }))
        const mask = crypto.randomBytes(4)
        let header
        if (p.length < 126) header = Buffer.from([0x81, 0x80 | p.length])
        else if (p.length < 65536) {
          const b = Buffer.alloc(2)
          b.writeUInt16BE(p.length)
          header = Buffer.concat([Buffer.from([0x81, 0x80 | 126]), b])
        } else {
          const b = Buffer.alloc(8)
          b.writeBigUInt64BE(BigInt(p.length))
          header = Buffer.concat([Buffer.from([0x81, 0x80 | 127]), b])
        }
        const masked = Buffer.alloc(p.length)
        for (let i = 0; i < p.length; i += 1) masked[i] = p[i] ^ mask[i % 4]
        socket.write(Buffer.concat([header, mask, masked]))
      })
    setTimeout(() => {
      resolve({
        send,
        on(method, fn) {
          if (!emitters.has(method)) emitters.set(method, new Set())
          emitters.get(method).add(fn)
        },
        off(method, fn) {
          emitters.get(method)?.delete(fn)
        },
        close: () => {
          closed = true
          failPending(new Error('cdp-closed'))
          socket.destroy()
        },
      })
    }, 300)
  })
}

function sessionFromCdp(cdp, timeoutMs) {
  /** @type {{ method: string, params: any }[]} */
  const contextEvents = []
  cdp.on('Runtime.executionContextCreated', (params) => {
    contextEvents.push({
      method: 'Runtime.executionContextCreated',
      params,
    })
  })

  const evalExpr = async (expression, contextId) => {
    const r = await raceTimeout(
      cdp.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
        ...(typeof contextId === 'number' ? { contextId } : {}),
      }),
      timeoutMs,
    )
    if (r?.error) throw new Error(r.error.message || 'cdp-error')
    return cdpValue(r)
  }

  const resolveLiveEntryContextId = async () => {
    await cdp.send('Runtime.enable')
    await cdp.send('Page.enable')
    await new Promise((r) => setTimeout(r, 80))
    const tree = await raceTimeout(cdp.send('Page.getFrameTree'), timeoutMs)
    if (tree?.error) throw new Error(tree.error.message || 'getFrameTree failed')
    const frameId = pickLiveEntryFrameId(tree)
    if (!frameId) throw new Error('no /live/ child frame under preview-frame')
    let contextId = pickDefaultContextIdForFrame(contextEvents, frameId)
    if (contextId == null) {
      const world = await raceTimeout(
        cdp.send('Page.createIsolatedWorld', {
          frameId,
          worldName: 'e2e-live-entry',
          grantUniveralAccess: true,
        }),
        timeoutMs,
      )
      if (world?.error) {
        throw new Error(world.error.message || 'createIsolatedWorld failed')
      }
      contextId =
        world?.result?.executionContextId ?? world?.executionContextId ?? null
    }
    if (typeof contextId !== 'number') {
      throw new Error('no execution context for /live/ entry frame')
    }
    return contextId
  }

  return {
    eval: evalExpr,
    /**
     * Evaluate inside sandboxed `/live/` (parent cannot read contentDocument).
     * @param {string} expression
     */
    async evalInLiveEntry(expression) {
      const contextId = await resolveLiveEntryContextId()
      return evalExpr(expression, contextId)
    },
    async send(method, params) {
      const r = await raceTimeout(cdp.send(method, params), timeoutMs)
      if (r?.error) throw new Error(r.error.message || `${method} failed`)
      return r
    },
    on: (method, fn) => cdp.on(method, fn),
    off: (method, fn) => cdp.off(method, fn),
    close: () => cdp.close(),
  }
}

export async function connectHostPage() {
  const timeoutMs = Math.max(evalTimeoutMs(), 20_000)
  const targets = await getJson(`http://localhost:${port}/json`)
  const pages = targets.filter((t) => t.type === 'page')
  const candidates = pickWebviewPages(pages, process.env)
  if (!candidates.length) throw new Error('no matching page target in webview')
  const cdp = await openCdp(candidates[0].webSocketDebuggerUrl)
  return sessionFromCdp(cdp, timeoutMs)
}

/**
 * Native create preview overlay (`/preview-frame`). Null when not mounted.
 * Caller must close(). Do not leave WEBVIEW_TARGET pinned.
 */
export async function connectLivePreviewPage() {
  const timeoutMs = Math.max(evalTimeoutMs(), 20_000)
  const targets = await getJson(`http://localhost:${port}/json`)
  const pages = pickLivePreviewPages(targets)
  if (!pages.length) return null
  const cdp = await openCdp(pages[0].webSocketDebuggerUrl)
  return sessionFromCdp(cdp, timeoutMs)
}

/** Map an iframe-local box onto the host page after CSS scale. */
export function mapIframeBox(iframe, inner) {
  const cw = iframe.cw > 0 ? iframe.cw : iframe.w
  const ch = iframe.ch > 0 ? iframe.ch : iframe.h
  const sx = iframe.w / cw
  const sy = iframe.h / ch
  return {
    x: iframe.x + inner.x * sx,
    y: iframe.y + inner.y * sy,
    w: inner.w * sx,
    h: inner.h * sy,
  }
}

export function clickPoint(box) {
  if (!box || !box.w) throw new Error('click missing box')
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 }
}

/** React onClick on the host WebView often ignores CDP mouse events. */
export function hostClickExpr(finderJs) {
  return `(() => {
    const el = (${finderJs})
    if (!el) return false
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    if (typeof el.focus === 'function') {
      try { el.focus() } catch {}
    }
    el.click()
    return true
  })()`
}

export async function clickHost(session, finderJs) {
  return session.eval(hostClickExpr(finderJs))
}

export async function clickCenter(session, box) {
  const { x, y } = clickPoint(box)
  await session.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    clickCount: 1,
  })
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    clickCount: 1,
  })
}

export async function insertText(session, text) {
  await session.send('Input.insertText', { text })
}
