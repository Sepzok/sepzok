/**
 * Serve light-app list + data-root for the DSH desktop peer from the Vite host.
 * Replaces the separate :4541 bridge — browser plugins cannot read disk directly.
 * Local CLOUD_SERVICE=mine start/stop is retired — use DSH「服务」/ SaaS peer.
 */
import fs from 'node:fs'
import path from 'node:path'
import { resolveDshDesktopDataRoot } from '../apps/dsh-desktop/src/shared/dataRoot.mjs'
import {
  listLightAppsAtRoot,
  resolveAppsDir,
} from '../apps/dsh-desktop/src/shared/listApps.mjs'
import { createDesktopApp } from './lib/sepzok-desktop-mcp-core.mjs'
import {
  clearActiveLightApp,
  readActiveLightApp,
  readDevelopSession,
  writeActiveLightApp,
  writeDevelopSession,
} from './lib/sepzok-light-app-develop.mjs'

const PREFIX = '/__sepzok_dsh'

const MINE_RETIRED = {
  ok: false,
  error: 'mine_local_retired',
  code: 'mine_local_retired',
  message:
    '本机我的服务进程已退役。请在 DSH 项目栏「服务」新建 SaaS peer，并用连接码加入我的设备。',
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.statusCode = status
  // DSH web UI is another origin; listing must be readable from that page.
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
  res.setHeader('access-control-allow-headers', 'content-type')
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(payload)
}

function dataRootFromEnv() {
  return resolveDshDesktopDataRoot(null)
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

export function dshDesktopPlugin() {
  return {
    name: 'sepzok-dsh-desktop-host',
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
            const dataRoot = dataRootFromEnv()

            if (pathname === `${PREFIX}/config` || pathname === `${PREFIX}/ok`) {
              if (req.method !== 'GET') {
                sendJson(res, 405, { ok: false, error: '只支持 GET' })
                return
              }
              sendJson(res, 200, {
                ok: true,
                dataRoot,
                hostBase: '',
              })
              return
            }

            if (pathname === `${PREFIX}/apps`) {
              if (req.method === 'GET') {
                const apps = listLightAppsAtRoot(dataRoot)
                sendJson(res, 200, { ok: true, root: dataRoot, apps })
                return
              }
              if (req.method === 'POST') {
                const body = await readBody(req)
                const name = typeof body.name === 'string' ? body.name.trim() : ''
                if (!name) {
                  sendJson(res, 400, { ok: false, error: 'name is required' })
                  return
                }
                const spaceId =
                  typeof body.spaceId === 'string' && body.spaceId.trim()
                    ? body.spaceId.trim()
                    : 'sepzok:light-apps'
                const created = createDesktopApp(dataRoot, name)
                const appId =
                  typeof created?.id === 'string' ? created.id.trim() : ''
                if (!appId) {
                  sendJson(res, 500, { ok: false, error: 'create-app returned no id' })
                  return
                }
                // Tag app with owning space for space-level menus.
                try {
                  const metaPath = path.join(
                    resolveAppsDir(dataRoot),
                    appId,
                    'meta.json',
                  )
                  if (fs.existsSync(metaPath)) {
                    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
                    meta.spaceId = spaceId
                    fs.writeFileSync(
                      metaPath,
                      `${JSON.stringify(meta, null, 2)}\n`,
                    )
                  }
                } catch {
                  /* meta write best-effort; menu sync still runs from client */
                }
                const active = writeActiveLightApp(dataRoot, appId)
                writeDevelopSession(dataRoot, { mineActive: true })
                sendJson(res, 200, {
                  ok: true,
                  ...created,
                  spaceId,
                  active,
                })
                return
              }
              sendJson(res, 405, { ok: false, error: '只支持 GET 或 POST' })
              return
            }

            if (pathname === `${PREFIX}/active-app`) {
              if (req.method === 'GET') {
                sendJson(res, 200, {
                  ok: true,
                  active: readActiveLightApp(dataRoot),
                  session: readDevelopSession(dataRoot),
                })
                return
              }
              if (req.method === 'POST') {
                const body = await readBody(req)
                if (body.clear === true) {
                  clearActiveLightApp(dataRoot)
                  sendJson(res, 200, { ok: true, active: null })
                  return
                }
                const appId =
                  typeof body.appId === 'string' ? body.appId.trim() : ''
                if (!appId) {
                  sendJson(res, 400, { ok: false, error: 'appId is required' })
                  return
                }
                // Only appId from client — paths resolved on the host.
                const active = writeActiveLightApp(dataRoot, appId)
                sendJson(res, 200, { ok: true, active })
                return
              }
              sendJson(res, 405, { ok: false, error: '只支持 GET 或 POST' })
              return
            }

            if (pathname === `${PREFIX}/develop-session`) {
              if (req.method === 'GET') {
                sendJson(res, 200, {
                  ok: true,
                  session: readDevelopSession(dataRoot),
                })
                return
              }
              if (req.method === 'POST') {
                const body = await readBody(req)
                const session = writeDevelopSession(dataRoot, {
                  mineActive: body.mineActive === true,
                  scope:
                    body.scope === null
                      ? null
                      : typeof body.scope === 'string'
                        ? body.scope
                        : undefined,
                  cwd:
                    body.cwd === null
                      ? null
                      : typeof body.cwd === 'string'
                        ? body.cwd
                        : undefined,
                  appId:
                    body.appId === null
                      ? null
                      : typeof body.appId === 'string'
                        ? body.appId
                        : undefined,
                })
                sendJson(res, 200, { ok: true, session })
                return
              }
              sendJson(res, 405, { ok: false, error: '只支持 GET 或 POST' })
              return
            }

            if (
              pathname === `${PREFIX}/mine/status` ||
              pathname === `${PREFIX}/mine/prepare` ||
              pathname === `${PREFIX}/mine/start` ||
              pathname === `${PREFIX}/mine/stop`
            ) {
              if (pathname === `${PREFIX}/mine/status` && req.method !== 'GET') {
                sendJson(res, 405, { ok: false, error: '只支持 GET' })
                return
              }
              if (
                pathname !== `${PREFIX}/mine/status` &&
                req.method !== 'POST'
              ) {
                sendJson(res, 405, { ok: false, error: '只支持 POST' })
                return
              }
              if (req.method === 'POST') await readBody(req)
              void dataRoot
              sendJson(res, 410, MINE_RETIRED)
              return
            }

            sendJson(res, 404, { ok: false, error: 'not found' })
          } catch (err) {
            sendJson(res, 400, {
              ok: false,
              error: err instanceof Error ? err.message : String(err || '失败'),
            })
          }
        })()
      })
    },
  }
}
