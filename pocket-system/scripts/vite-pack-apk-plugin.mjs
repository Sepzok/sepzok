import { createReadStream, existsSync, statSync } from 'node:fs'
import { createDesktopPackApkHost, PACK_APK_FILE_PREFIX, PACK_APK_LOCAL_PREFIX, PACK_APK_OK, PACK_APK_PACK } from './lib/desktop-pack-apk-host.mjs'

const MAX_PACK_JSON_BYTES = 24 * 1024 * 1024

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_PACK_JSON_BYTES) {
        reject(new Error('payload too large'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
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

function tokenFrom(url, prefix) {
  if (!url.startsWith(prefix)) return ''
  return decodeURIComponent(url.slice(prefix.length).split('?')[0] || '')
}

function sendApk(res, row) {
  if (!row || !existsSync(row.filePath)) {
    sendJson(res, 404, { ok: false, body: { error: '安装包不存在' } })
    return
  }
  const size = statSync(row.filePath).size
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/vnd.android.package-archive')
  res.setHeader('Content-Length', String(size))
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${String(row.fileName || 'app.apk').replace(/"/g, '')}"`,
  )
  createReadStream(row.filePath).pipe(res)
}

function attachPackApk(server, host) {
  server.middlewares.use(async (req, res, next) => {
    const url = req.url?.split('?')[0] || ''
    if (
      url !== PACK_APK_OK &&
      url !== PACK_APK_PACK &&
      !url.startsWith(PACK_APK_FILE_PREFIX) &&
      !url.startsWith(PACK_APK_LOCAL_PREFIX)
    ) {
      return next()
    }
    try {
      if (req.method === 'GET' && url === PACK_APK_OK) {
        const result = host.available()
        sendJson(res, result.status, result)
        return
      }
      if (req.method === 'GET' && url.startsWith(PACK_APK_FILE_PREFIX)) {
        sendApk(res, host.getDownload(tokenFrom(url, PACK_APK_FILE_PREFIX)))
        return
      }
      if (req.method === 'GET' && url.startsWith(PACK_APK_LOCAL_PREFIX)) {
        if (!sameSite(req)) {
          sendJson(res, 403, { ok: false, body: { error: 'forbidden origin' } })
          return
        }
        sendApk(res, host.getDownload(tokenFrom(url, PACK_APK_LOCAL_PREFIX)))
        return
      }
      if (req.method === 'POST' && url === PACK_APK_PACK) {
        if (!sameSite(req)) {
          sendJson(res, 403, { ok: false, body: { error: 'forbidden origin' } })
          return
        }
        const body = await readJson(req)
        const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'
        const result = host.pack(body, {
          requestHost: String(req.headers.host || ''),
          proto,
        })
        sendJson(res, result.status, result)
        return
      }
      sendJson(res, 405, { ok: false, body: { error: 'method not allowed' } })
    } catch (error) {
      sendJson(res, 500, {
        ok: false,
        body: { error: error instanceof Error ? error.message : String(error) },
      })
    }
  })
}

export function packApkDesktopPlugin() {
  const host = createDesktopPackApkHost()
  return {
    name: 'sepzap-pack-apk-desktop',
    apply: 'serve',
    configureServer(server) {
      attachPackApk(server, host)
    },
    configurePreviewServer(server) {
      attachPackApk(server, host)
    },
  }
}
