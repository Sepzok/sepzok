/**
 * Loopback HTTP for DSH plugin `sepzok:saas` — wraps apps/sepzok-saas supervisor.
 * PREFIX /__sepzok_saas — same module as CLI (no private process table).
 */
import { listLanIPv4Candidates } from '../apps/sepzok-saas/lib/lanHost.mjs'
import {
  acceptServicePair,
  classifyStatus,
  connectionCode,
  connectionCodeBySpace,
  createService,
  ensureSpaceService,
  findServiceBySpace,
  injectServicePairOffer,
  listServices,
  rejectServicePair,
  removeService,
  servicePairInbox,
  startService,
  startServiceBySpace,
  stopService,
  stopServiceBySpace,
  validateServiceName,
} from '../apps/sepzok-saas/lib/supervisor.mjs'

const PREFIX = '/__sepzok_saas'

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
  res.setHeader('access-control-allow-headers', 'content-type')
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(payload)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

export function sepzokSaasPlugin() {
  return {
    name: 'sepzok-saas-host',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const raw = req.url || '/'
        const pathname = raw.split('?')[0] || '/'
        if (!pathname.startsWith(PREFIX)) return next()
        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.setHeader('access-control-allow-origin', '*')
          res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
          res.setHeader('access-control-allow-headers', 'content-type')
          res.end()
          return
        }

        void (async () => {
          try {
            if (pathname === `${PREFIX}/ok` && req.method === 'GET') {
              sendJson(res, 200, { ok: true })
              return
            }
            if (pathname === `${PREFIX}/list` && req.method === 'GET') {
              const services = listServices()
              const rows = []
              for (const s of services) {
                const st = await classifyStatus(s)
                rows.push({
                  name: s.name,
                  httpsOrigin: s.httpsOrigin,
                  spaceId: s.spaceId || null,
                  status: st.status,
                  statusLabel: st.labelZh,
                  pidAlive: Boolean(st.pidAlive),
                  hasIdentity: Boolean(s.pid && s.replicaPort),
                })
              }
              sendJson(res, 200, { ok: true, services: rows })
              return
            }
            if (pathname === `${PREFIX}/by-space` && req.method === 'POST') {
              const body = await readBody(req)
              const spaceId = String(body.spaceId || body.space_id || '').trim()
              if (!spaceId) {
                sendJson(res, 400, { ok: false, error: '缺少 spaceId' })
                return
              }
              const row = findServiceBySpace({ spaceId })
              if (!row) {
                sendJson(res, 200, { ok: true, service: null })
                return
              }
              const st = await classifyStatus(row)
              sendJson(res, 200, {
                ok: true,
                service: {
                  name: row.name,
                  httpsOrigin: row.httpsOrigin,
                  spaceId: row.spaceId,
                  status: st.status,
                  statusLabel: st.labelZh,
                  pidAlive: Boolean(st.pidAlive),
                  hasIdentity: Boolean(row.pid && row.replicaPort),
                },
              })
              return
            }
            if (pathname === `${PREFIX}/ensure-space` && req.method === 'POST') {
              const body = await readBody(req)
              const spaceId = String(body.spaceId || body.space_id || '').trim()
              if (!spaceId) {
                sendJson(res, 400, { ok: false, error: '缺少 spaceId' })
                return
              }
              const row = ensureSpaceService({
                spaceId,
                httpsOrigin: body.httpsOrigin || body.https_origin,
                title: body.title,
              })
              sendJson(res, 200, { ok: true, service: row })
              return
            }
            if (pathname === `${PREFIX}/lan-candidates` && req.method === 'GET') {
              sendJson(res, 200, { ok: true, hosts: listLanIPv4Candidates() })
              return
            }
            if (pathname === `${PREFIX}/start-by-space` && req.method === 'POST') {
              const body = await readBody(req)
              const spaceId = String(body.spaceId || body.space_id || '').trim()
              const row = await startServiceBySpace({
                spaceId,
                advertiseHost: body.advertiseHost || body.advertise_host,
              })
              sendJson(res, 200, { ok: true, service: row })
              return
            }
            if (pathname === `${PREFIX}/stop-by-space` && req.method === 'POST') {
              const body = await readBody(req)
              const spaceId = String(body.spaceId || body.space_id || '').trim()
              const row = await stopServiceBySpace({ spaceId })
              sendJson(res, 200, { ok: true, service: row })
              return
            }
            if (pathname === `${PREFIX}/code-by-space` && req.method === 'POST') {
              const body = await readBody(req)
              const spaceId = String(body.spaceId || body.space_id || '').trim()
              const out = await connectionCodeBySpace({ spaceId })
              sendJson(res, 200, { ok: true, code: out.code })
              return
            }
            if (pathname === `${PREFIX}/create` && req.method === 'POST') {
              const body = await readBody(req)
              const nameCheck = validateServiceName(body.name)
              if (!nameCheck.ok) {
                sendJson(res, 400, { ok: false, error: nameCheck.error })
                return
              }
              const row = createService({
                name: body.name,
                httpsOrigin: body.httpsOrigin || body.https_origin,
              })
              sendJson(res, 200, { ok: true, service: row })
              return
            }
            if (pathname === `${PREFIX}/start` && req.method === 'POST') {
              const body = await readBody(req)
              const row = await startService({
                name: body.name,
                advertiseHost: body.advertiseHost || body.advertise_host,
              })
              sendJson(res, 200, { ok: true, service: row })
              return
            }
            if (pathname === `${PREFIX}/stop` && req.method === 'POST') {
              const body = await readBody(req)
              const row = await stopService({ name: body.name })
              sendJson(res, 200, { ok: true, service: row })
              return
            }
            if (pathname === `${PREFIX}/remove` && req.method === 'POST') {
              const body = await readBody(req)
              const row = await removeService({ name: body.name })
              sendJson(res, 200, { ok: true, service: row })
              return
            }
            if (pathname === `${PREFIX}/code` && req.method === 'POST') {
              const body = await readBody(req)
              const out = await connectionCode({ name: body.name })
              sendJson(res, 200, { ok: true, code: out.code })
              return
            }
            if (pathname === `${PREFIX}/pair-inbox` && req.method === 'POST') {
              const body = await readBody(req)
              const out = await servicePairInbox({ name: body.name })
              sendJson(res, 200, { ok: true, ...out })
              return
            }
            if (pathname === `${PREFIX}/accept-pair` && req.method === 'POST') {
              const body = await readBody(req)
              const out = await acceptServicePair({
                name: body.name,
                offerId: body.offer_id || body.offerId,
              })
              sendJson(res, 200, { ok: true, ...out })
              return
            }
            if (pathname === `${PREFIX}/reject-pair` && req.method === 'POST') {
              const body = await readBody(req)
              const out = await rejectServicePair({
                name: body.name,
                offerId: body.offer_id || body.offerId,
              })
              sendJson(res, 200, { ok: true, ...out })
              return
            }
            // DEV / e2e: inject an incoming pair-offer onto a running node.
            if (pathname === `${PREFIX}/inject-pair-offer` && req.method === 'POST') {
              const body = await readBody(req)
              const out = await injectServicePairOffer({
                name: body.name,
                offerId: body.offer_id || body.offerId,
                fromOrigin: body.from_origin || body.fromOrigin,
                pairCode: body.pair_code || body.pairCode,
                displayName: body.display_name || body.displayName,
              })
              sendJson(res, 200, { ok: true, ...out })
              return
            }
            sendJson(res, 404, { ok: false, error: 'not_found' })
          } catch (err) {
            sendJson(res, 500, {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            })
          }
        })()
      })
    },
  }
}

export { PREFIX as SEPZOK_SAAS_PREFIX }
