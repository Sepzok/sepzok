import { startLanRoomHost } from './lib/lan-room-host.mjs'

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
  const text = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(text)
}

/** Control plane so desktop preview can start a LAN room listen port. */
export function lanRoomDevPlugin() {
  /** @type {Awaited<ReturnType<typeof startLanRoomHost>> | null} */
  let host = null
  return {
    name: 'pocket-lan-room',
    apply: 'serve',
    configureServer(server) {
      const closeHost = () => {
        host?.close()
        host = null
      }
      server.httpServer?.once('close', closeHost)
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0] || ''
        if (!url.startsWith('/__sepzok_lan/')) return next()
        try {
          if (req.method === 'GET' && url === '/__sepzok_lan/ok') {
            sendJson(res, 200, { ok: true })
            return
          }
          if (req.method === 'POST' && url === '/__sepzok_lan/create') {
            const body = await readJson(req)
            closeHost()
            host = await startLanRoomHost({
              appId: body.appId,
              maxPeers: body.maxPeers,
            })
            sendJson(res, 200, {
              roomId: host.roomId,
              roomCode: host.roomCode,
              joinPayload: host.joinPayload,
              joinText: host.joinText,
            })
            return
          }
          if (req.method === 'POST' && url === '/__sepzok_lan/stop') {
            closeHost()
            sendJson(res, 200, { ok: true })
            return
          }
          sendJson(res, 404, { error: 'unknown lan control path' })
        } catch (err) {
          sendJson(res, 400, {
            error: err instanceof Error ? err.message : String(err),
          })
        }
      })
    },
  }
}
