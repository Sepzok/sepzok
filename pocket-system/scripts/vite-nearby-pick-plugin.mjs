import {
  startNearbyPickHost,
  startNearbySendFilesHost,
  startNearbySendHost,
} from './lib/nearby-pick-host.mjs'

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

/** Dev middleware so the desktop preview can host a 1:1 nearby pick session. */
export function nearbyPickPlugin() {
  /** @type {ReturnType<typeof startNearbyPickHost> | null} */
  let host = null
  return {
    name: 'pocket-nearby-pick',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0] || ''
        if (!url.startsWith('/__sepzok_nearby/')) return next()
        try {
          if (req.method === 'GET' && url === '/__sepzok_nearby/ok') {
            sendJson(res, 200, { ok: true })
            return
          }
          if (req.method === 'POST' && url === '/__sepzok_nearby/start-pick') {
            const body = await readJson(req)
            host?.cancel()
            host = await startNearbyPickHost({ apps: body.apps || [] })
            sendJson(res, 200, {
              transferId: host.transferId,
              joinText: host.joinText,
              joinPayload: host.joinPayload,
              fileName: 'pick.json',
              totalBytes: 0,
              sha256: '',
              kind: 'pick',
            })
            return
          }
          if (req.method === 'POST' && url === '/__sepzok_nearby/start-send') {
            const body = await readJson(req)
            host?.cancel()
            host = await startNearbySendHost({
              fileName: body.fileName,
              packageText: body.packageText,
            })
            sendJson(res, 200, {
              transferId: host.transferId,
              joinText: host.joinText,
              joinPayload: host.joinPayload,
              fileName: host.joinPayload.fileName,
              totalBytes: host.joinPayload.totalBytes,
              sha256: host.joinPayload.sha256,
              kind: 'pocket-app',
            })
            return
          }
          if (req.method === 'POST' && url === '/__sepzok_nearby/start-send-files') {
            const body = await readJson(req)
            const rows = Array.isArray(body.items) ? body.items : []
            host?.cancel()
            host = await startNearbySendFilesHost({
              items: rows.map((row) => ({
                fileName: row?.fileName,
                mime: row?.mime,
                bytes: Buffer.from(String(row?.bytesB64 || ''), 'base64'),
              })),
            })
            sendJson(res, 200, {
              transferId: host.transferId,
              joinText: host.joinText,
              joinPayload: host.joinPayload,
              fileName: host.joinPayload.fileName,
              totalBytes: host.joinPayload.totalBytes,
              sha256: host.joinPayload.sha256,
              kind: 'file',
            })
            return
          }
          if (req.method === 'GET' && url === '/__sepzok_nearby/status') {
            sendJson(res, 200, {
              pickedId: host?.getPickedId() || null,
              joined: Boolean(host?.getJoined?.()),
              sent: Boolean(host?.getSent?.()),
              kind: host?.kind || null,
              active: Boolean(host),
            })
            return
          }
          if (req.method === 'POST' && url === '/__sepzok_nearby/fulfill') {
            const body = await readJson(req)
            if (!host) {
              sendJson(res, 409, { error: '没有选取会话' })
              return
            }
            const result = host.fulfill(body.packageText, body.fileName)
            sendJson(res, 200, result)
            return
          }
          if (req.method === 'POST' && url === '/__sepzok_nearby/cancel') {
            host?.cancel()
            host = null
            sendJson(res, 200, { ok: true })
            return
          }
          sendJson(res, 404, { error: 'not_found' })
        } catch (err) {
          sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) })
        }
      })
    },
  }
}
