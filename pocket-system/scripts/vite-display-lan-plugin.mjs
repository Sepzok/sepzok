import http from 'node:http'
import { detectLanIpv4 } from './lib/nearby-pick-host.mjs'

const CONTROL = '/__sepzok_display_lan/'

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

function writeDispatch(res, out) {
  res.writeHead(out.status, {
    'Content-Type': out.contentType,
    'Content-Length': out.body.length,
    Connection: 'close',
    'Cache-Control': 'no-store',
    ...(out.headers || {}),
  })
  res.end(Buffer.from(out.body))
}

/** Dev middleware + 8765 host so desktop Vite can wait-page on the same Wi-Fi. */
export function displayLanDevPlugin() {
  return {
    name: 'pocket-display-lan-dev',
    apply: 'serve',
    async configureServer(server) {
      const {
        createDevLanHost,
        parseDevLanUrl,
        DEV_LAN_BODY_CAP,
        DISPLAY_LAN_PORT,
      } = await server.ssrLoadModule('/plugins/cast-display/web/displayCast/devLanHost.ts')
      const host = createDevLanHost({ detectIp: detectLanIpv4 })
      /** @type {import('node:http').Server | null} */
      let lanServer = null

      async function closeLan() {
        const current = lanServer
        lanServer = null
        host.stop()
        if (!current) return
        await new Promise((resolve) => current.close(() => resolve()))
      }

      async function ensureLan() {
        if (lanServer) return
        const httpServer = http.createServer((req, res) => {
          void (async () => {
            try {
              const parsed = parseDevLanUrl(req.url || '/')
              const headers = {}
              for (const [key, value] of Object.entries(req.headers)) {
                if (typeof value === 'string') headers[key.toLowerCase()] = value
                else if (Array.isArray(value) && value[0]) headers[key.toLowerCase()] = value[0]
              }
              const chunks = []
              let size = 0
              for await (const chunk of req) {
                const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
                size += buf.length
                if (size > DEV_LAN_BODY_CAP) {
                  req.destroy()
                  writeDispatch(
                    res,
                    {
                      status: 413,
                      contentType: 'application/json; charset=utf-8',
                      body: new TextEncoder().encode(
                        JSON.stringify({
                          ok: false,
                          error: 'payload_too_large',
                          message: '请求太大',
                        }),
                      ),
                    },
                  )
                  return
                }
                chunks.push(buf)
              }
              const out = host.dispatch({
                method: String(req.method || 'GET').toUpperCase(),
                path: parsed.path,
                query: parsed.query,
                headers,
                body: Buffer.concat(chunks).toString('utf8'),
              })
              writeDispatch(res, out)
            } catch (err) {
              writeDispatch(
                res,
                {
                  status: 500,
                  contentType: 'application/json; charset=utf-8',
                  body: new TextEncoder().encode(
                    JSON.stringify({
                      ok: false,
                      error: 'error',
                      message: err instanceof Error ? err.message : String(err),
                    }),
                  ),
                },
              )
            }
          })()
        })
        await new Promise((resolve, reject) => {
          const onErr = (err) => {
            httpServer.off('listening', onListen)
            if (err.code === 'EADDRINUSE') {
              reject(new Error('这台电脑的投屏端口正被占用，请稍后再试'))
              return
            }
            reject(err)
          }
          const onListen = () => {
            httpServer.off('error', onErr)
            resolve()
          }
          httpServer.once('error', onErr)
          httpServer.once('listening', onListen)
          httpServer.listen(DISPLAY_LAN_PORT, '0.0.0.0')
        })
        lanServer = httpServer
        host.markBound(DISPLAY_LAN_PORT)
      }

      server.httpServer?.once('close', () => {
        void closeLan()
      })

      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] || ''
        if (!url.startsWith(CONTROL)) {
          next()
          return
        }
        void (async () => {
          try {
            if (req.method === 'GET' && url === '/__sepzok_display_lan/available') {
              sendJson(res, 200, { available: host.available() })
              return
            }
            if (req.method === 'GET' && url === '/__sepzok_display_lan/status') {
              sendJson(res, 200, host.status())
              return
            }
            if (req.method === 'POST' && url === '/__sepzok_display_lan/start') {
              const body = await readJson(req)
              const started = host.start({
                landingHtml: typeof body.landingHtml === 'string' ? body.landingHtml : undefined,
                guestHtml: typeof body.guestHtml === 'string' ? body.guestHtml : undefined,
                claimHtml: typeof body.claimHtml === 'string' ? body.claimHtml : undefined,
              })
              await ensureLan()
              sendJson(res, 200, started)
              return
            }
            if (req.method === 'POST' && url === '/__sepzok_display_lan/stop') {
              await closeLan()
              sendJson(res, 200, { ok: true })
              return
            }
            sendJson(res, 404, { ok: false, error: 'not_found' })
          } catch (err) {
            sendJson(res, 503, {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            })
          }
        })()
      })
    },
  }
}
