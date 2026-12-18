import { ensurePocketDataAgentKit } from './lib/sepzok-data-agent-kit.mjs'
import {
  createPocketDataStore,
  handlePocketDataRpc,
  resolvePocketDataDir,
} from './lib/sepzok-data-host.mjs'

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

function attachPocketData(server, store) {
  server.middlewares.use(async (req, res, next) => {
    const url = req.url?.split('?')[0] || ''
    if (!url.startsWith('/__sepzok_data/')) return next()
    if (!sameSite(req)) {
      sendJson(res, 403, { ok: false, body: { error: 'forbidden origin' } })
      return
    }
    try {
      if (req.method === 'GET' && url === '/__sepzok_data/ok') {
        sendJson(res, 200, { ok: true })
        return
      }
      if (req.method === 'POST' && url === '/__sepzok_data/rpc') {
        const body = await readJson(req)
        const result = handlePocketDataRpc(store, body)
        sendJson(res, 200, { ok: true, body: result })
        return
      }
      sendJson(res, 404, { ok: false, body: { error: 'not found' } })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      const status = /invalid durable path|unknown sepzok-data|名称不能为空|名称最多/.test(message)
        ? 400
        : 500
      sendJson(res, status, { ok: false, body: { error: message } })
    }
  })
}

/** Disk-backed sepzok-data for local desktop preview (dev and vite preview). */
export function sepzokDataPlugin() {
  const dir = resolvePocketDataDir()
  const store = createPocketDataStore(dir)
  return {
    name: 'sepzok-data',
    apply: 'serve',
    configureServer(server) {
      ensurePocketDataAgentKit(store.root)
      console.log(`[sepzok-data] ${store.root}`)
      attachPocketData(server, store)
    },
    configurePreviewServer(server) {
      ensurePocketDataAgentKit(store.root)
      console.log(`[sepzok-data] ${store.root}`)
      attachPocketData(server, store)
    },
  }
}
