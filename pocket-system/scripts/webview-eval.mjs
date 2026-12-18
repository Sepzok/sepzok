#!/usr/bin/env node
/**
 * Evaluate a JS expression inside the Sepzok Android shell's WebView via CDP.
 *
 * Why: `adb shell uiautomator dump` only sees the shell layer; the SPA is a
 * WebView (and runs apps inside iframes), so DOM/nav state is invisible. This
 * script connects to the app's `webview_devtools_remote_<pid>` socket through
 * `adb forward` and evaluates JS in the top-level page context — the same one
 * that owns `window.__sepzokHandleBack` / `__sepzokStudioBack` / history.
 *
 * Zero-dependency: uses only Node builtins (net, crypto, http). No `ws`, no
 * playwright. (playwright's `chromium.connectOverCDP` fails against a WebView
 * with "Browser context management is not supported".)
 *
 * Usage:
 *   1. Prefer `npm run emu:cdp -- ready` first (forwards + unblocks TTS).
 *   2. Or forward yourself:
 *        adb forward tcp:9922 localabstract:webview_devtools_remote_$(adb shell pidof com.sepzok.app | tr -d '\r')
 *   3. Evaluate (JSON-serializable result):
 *        node scripts/webview-eval.mjs "({handleBack: typeof window.__sepzokHandleBack, hist: history.length})"
 *
 * Options (env):
 *   WEBVIEW_CDP_PORT         local forward port (default 9922)
 *   WEBVIEW_EVAL_TIMEOUT_MS  per-attempt Runtime.evaluate budget (default 6000)
 *   WEBVIEW_TARGET           pin a /json page index; default skips ?studioToolHost=1
 *   WEBVIEW_FRAME=1          evaluate in the sandboxed light-app srcdoc iframe
 *
 * Notes:
 *   - The expression may be a Promise (the call awaits it).
 *   - Always prints one line (undefined → `null`). Empty stdout used to mean
 *     a hung evaluate was closed and treated as success.
 *   - First-run host TTS / SLM occupy the WebView main thread; evaluate queues.
 */
import http from 'node:http'
import net from 'node:net'
import crypto from 'node:crypto'
import {
  cdpValue,
  evalTimeoutMs,
  formatEvalOutput,
  pickDefaultContextIdForFrame,
  pickRunnerFrameId,
  pickWebviewPages,
  raceTimeout,
  timeoutError,
  wantRunnerFrame,
} from './lib/webview-cdp.mjs'

const port = process.env.WEBVIEW_CDP_PORT || '9922'
const expr =
  process.argv[2] ||
  '({href: location.href, handleBack: typeof window.__sepzokHandleBack})'

function getJson(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (r) => {
        let d = ''
        r.on('data', (c) => (d += c))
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

/** Minimal CDP WebSocket client (client-to-server masked frames only). */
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
    let handshaken = false
    const pending = new Map()
    const events = []
    let id = 0
    let closed = false
    const failPending = (err) => {
      for (const [, res] of pending) res({ error: { message: err.message } })
      pending.clear()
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
      while (buf.length >= 2) {
        const op = buf[0] & 0x0f
        let len = buf[1] & 0x7f
        let off = 2
        if (len === 126) {
          len = buf.readUInt16BE(2)
          off = 4
        } else if (len === 127) {
          len = Number(buf.readBigUInt64BE(2))
          off = 10
        }
        if (buf.length < off + len) break
        const payload = buf.slice(off, off + len).toString()
        buf = buf.slice(off + len)
        if (op === 1) {
          try {
            const msg = JSON.parse(payload)
            if (msg.id && pending.has(msg.id)) {
              pending.get(msg.id)(msg)
              pending.delete(msg.id)
            } else if (msg.method) {
              events.push(msg)
            }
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
        if (p.length < 126) {
          header = Buffer.from([0x81, 0x80 | p.length])
        } else if (p.length < 65536) {
          header = Buffer.concat([
            Buffer.from([0x81, 0x80 | 126]),
            (() => {
              const b = Buffer.alloc(2)
              b.writeUInt16BE(p.length)
              return b
            })(),
          ])
        } else {
          header = Buffer.concat([
            Buffer.from([0x81, 0x80 | 127]),
            (() => {
              const b = Buffer.alloc(8)
              b.writeBigUInt64BE(BigInt(p.length))
              return b
            })(),
          ])
        }
        const masked = Buffer.alloc(p.length)
        for (let i = 0; i < p.length; i++) masked[i] = p[i] ^ mask[i % 4]
        socket.write(Buffer.concat([header, mask, masked]))
      })
    // Give the WS handshake a moment before the first send so CDP does not
    // drop an early request frame (matches the working ad-hoc client timing).
    setTimeout(() => {
      resolve({
        send,
        events,
        close: () => {
          closed = true
          failPending(new Error('cdp-closed'))
          socket.destroy()
        },
      })
    }, 300)
  })
}

async function resolveRunnerContextId(cdp) {
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')
  await new Promise((r) => setTimeout(r, 80))
  const tree = await cdp.send('Page.getFrameTree')
  const frameId = pickRunnerFrameId(tree)
  if (!frameId) throw new Error('no runner iframe frame')
  const contextId = pickDefaultContextIdForFrame(cdp.events, frameId)
  if (contextId == null) throw new Error('no runner iframe context')
  return contextId
}

async function evaluateOn(target, expression, timeoutMs) {
  const cdp = await openCdp(target.webSocketDebuggerUrl)
  try {
    const params = {
      expression,
      returnByValue: true,
      awaitPromise: true,
    }
    if (wantRunnerFrame()) {
      params.contextId = await resolveRunnerContextId(cdp)
    }
    const r = await raceTimeout(
      cdp.send('Runtime.evaluate', params),
      timeoutMs,
      () => cdp.close(),
    )
    if (r?.error) {
      const msg = r.error.message || 'cdp-error'
      if (msg === 'cdp-closed') throw timeoutError(timeoutMs)
      throw new Error(msg)
    }
    return cdpValue(r)
  } finally {
    cdp.close()
  }
}

async function main() {
  const timeoutMs = evalTimeoutMs()
  const targets = await getJson(`http://localhost:${port}/json`)
  const pages = targets.filter((t) => t.type === 'page')
  if (!pages.length) throw new Error('no page target found in webview')

  const candidates = pickWebviewPages(pages, process.env)
  if (!candidates.length) throw new Error('no matching page target in webview')

  let lastErr
  for (let attempt = 0; attempt < 5; attempt++) {
    for (const candidate of candidates) {
      try {
        const val = await evaluateOn(candidate, expr, timeoutMs)
        console.log(formatEvalOutput(val))
        return
      } catch (e) {
        lastErr = e
      }
    }
    await new Promise((r) => setTimeout(r, 800))
  }
  throw new Error(
    `${lastErr?.message || 'eval failed'} (after ${candidates.length} target × 5 attempts)`,
  )
}

main().catch((e) => {
  console.error(`[webview-eval] ${e.message}`)
  process.exit(1)
})
