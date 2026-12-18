import { existsSync } from 'node:fs'
import { assemblyPrivatePathSoft, assemblyPrivateUrl } from './lib/assembly-private.mjs'

function loadDesktopOnDeviceHost() {
  const hostFile = assemblyPrivatePathSoft('scripts/lib/desktop-ondevice-host.mjs')
  if (!hostFile || !existsSync(hostFile)) {
    console.log('on-device desktop host is out of scope in this tree')
    return Promise.resolve(null)
  }
  return import(/* @vite-ignore */ assemblyPrivateUrl('scripts/lib/desktop-ondevice-host.mjs'))
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

function sameSite(req) {
  const origin = req.headers.origin
  if (!origin) return true
  const host = req.headers.host
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

function attach(server, host, paths) {
  server.middlewares.use(async (req, res, next) => {
    const url = req.url?.split('?')[0] || ''
    if (
      url !== paths.DESKTOP_ONDEVICE_OK &&
      url !== paths.DESKTOP_ONDEVICE_EVENTS &&
      url !== paths.DESKTOP_SPEECH_RPC &&
      url !== paths.DESKTOP_LLM_RPC &&
      url !== paths.DESKTOP_LAYA_RPC
    ) {
      return next()
    }
    if (!sameSite(req)) {
      sendJson(res, 403, { ok: false, body: { error: 'forbidden origin' } })
      return
    }
    try {
      if (req.method === 'GET' && url === paths.DESKTOP_ONDEVICE_OK) {
        sendJson(res, 200, { ok: true })
        return
      }
      if (req.method === 'GET' && url === paths.DESKTOP_ONDEVICE_EVENTS) {
        res.statusCode = 200
        res.setHeader('Content-Type', 'text/event-stream')
        res.setHeader('Cache-Control', 'no-cache')
        res.setHeader('Connection', 'keep-alive')
        const send = (ev) => {
          res.write(`data: ${JSON.stringify(ev)}\n\n`)
        }
        const unsub = host.subscribe(send)
        req.on('close', unsub)
        return
      }
      if (req.method === 'POST' && url === paths.DESKTOP_SPEECH_RPC) {
        const body = await readJson(req)
        const result = await host.handleSpeech(String(body.method || ''), body.body || body)
        sendJson(res, 200, result)
        return
      }
      if (req.method === 'POST' && url === paths.DESKTOP_LLM_RPC) {
        const body = await readJson(req)
        const result = await host.handleLlm(String(body.method || ''), body.body || body)
        sendJson(res, 200, result)
        return
      }
      if (req.method === 'POST' && url === paths.DESKTOP_LAYA_RPC) {
        const body = await readJson(req)
        const result = await host.handleLaya(String(body.method || ''), body.body || body)
        sendJson(res, 200, result)
        return
      }
      sendJson(res, 404, { ok: false, body: { error: 'not found' } })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      sendJson(res, 500, { ok: false, status: 500, body: { error: message } })
    }
  })
}

/** Local desktop on-device speech + SLM + Laya (dev and vite preview). */
export function onDeviceDesktopPlugin(enabled = true) {
  return {
    name: 'sepzap-ondevice-desktop',
    apply: 'serve',
    async configureServer(server) {
      if (!enabled) return
      const hostMod = await loadDesktopOnDeviceHost()
      if (!hostMod) return
      attach(server, hostMod.createDefaultDesktopOnDeviceHost(), hostMod)
    },
    async configurePreviewServer(server) {
      if (!enabled) return
      const hostMod = await loadDesktopOnDeviceHost()
      if (!hostMod) return
      attach(server, hostMod.createDefaultDesktopOnDeviceHost(), hostMod)
    },
  }
}
