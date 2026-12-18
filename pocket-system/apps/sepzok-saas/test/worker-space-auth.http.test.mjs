/**
 * Business routes (space menus / space open / phone pages / loopback proxy / flowdoc bridge)
 * must reject callers that never paired. Page routes use a path ticket because an
 * iframe cannot send an Authorization header.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, describe, it } from 'node:test'

const workerPath = join(
  fileURLToPath(new URL('.', import.meta.url)),
  '../lib/worker.mjs',
)

/** @param {import('node:http').Server} server */
function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

function sendJson(res, body, status = 200) {
  const raw = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(raw)
}

/** Stand-in for session-data. */
function createSessionData() {
  return createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const p = url.pathname
    if (p === '/v1/menus') return sendJson(res, { menus: [] })
    if (p === '/v1/groups') return sendJson(res, { groups: [] })
    if (p === '/v1/entry-placements') return sendJson(res, { placements: [] })
    if (p === '/v1/rail-order') return sendJson(res, { layers: {} })
    if (p.startsWith('/v1/spaces/')) return sendJson(res, { space: { path: '' } })
    if (p === '/v1/actions/act_list') {
      return sendJson(res, {
        action: {
          id: 'act_list',
          title: '备忘',
          res_model: 'demo.note',
          view_mode: 'list',
        },
      })
    }
    if (p === '/v1/actions/act_web') {
      return sendJson(res, {
        action: {
          id: 'act_web',
          title: '站点',
          res_model: 'web_pages.page',
          view_mode: 'webpage',
          view_id: 'view_web',
        },
      })
    }
    if (p === '/v1/views/view_web') {
      return sendJson(res, {
        view: { id: 'view_web', arch: { url: `http://127.0.0.1:${globalThis.__sitePort}/` } },
      })
    }
    if (p === '/v1/views') return sendJson(res, { views: [] })
    if (p === '/v1/models/demo.note/search') {
      return sendJson(res, { records: [{ id: 'r1', name: '甲' }] })
    }
    if (p === '/v1/models/demo.note/records/r1') {
      return sendJson(res, { record: { id: 'r1', name: '甲' } })
    }
    return sendJson(res, { error: 'not_found' }, 404)
  })
}

/** Loopback site the proxy fronts. */
function createSite() {
  return createServer((req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': 90 })
      res.end(
        '<!doctype html><a href="/page2">next</a><img src="/a.png"><p>site-home-marker</p>'.padEnd(90, ' '),
      )
      return
    }
    res.writeHead(200, { 'content-type': 'text/plain' })
    res.end('site-other')
  })
}

describe('sepzok-saas business routes need pairing', () => {
  /** @type {import('node:child_process').ChildProcess} */
  let child
  let data = ''
  let port = 0
  let base = ''
  let sessionServer
  let siteServer
  let sitePort = 0
  let ownerToken = ''
  let peerToken = ''

  before(async () => {
    siteServer = createSite()
    sitePort = await listen(siteServer)
    globalThis.__sitePort = sitePort
    sessionServer = createSessionData()
    const sessionPort = await listen(sessionServer)
    data = mkdtempSync(join(tmpdir(), 'saas-space-auth-'))
    child = spawn(process.execPath, [workerPath], {
      env: {
        ...process.env,
        SEPZOK_SAAS_DATA: data,
        SEPZOK_SAAS_HTTPS_ORIGIN: 'https://space-auth.example',
        SEPZOK_SAAS_NAME: 'space-auth',
        SEPZOK_DSH_SPACE_ID: 'space_test',
        RECORD_STORE_URL: `http://127.0.0.1:${sessionPort}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let ready
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('ready timeout')), 15_000)
      child.stdout.on('data', (chunk) => {
        const line = String(chunk)
        if (line.includes('READY ')) {
          ready = JSON.parse(line.split('READY ')[1])
          clearTimeout(t)
          resolve(undefined)
        }
      })
      child.stderr.on('data', () => {})
      child.on('exit', (code) => {
        if (!ready) reject(new Error(`worker exit ${code}`))
      })
    })
    port = ready.replica_port
    base = `http://127.0.0.1:${port}`
    ownerToken = JSON.parse(readFileSync(join(data, 'identity.json'), 'utf8')).owner_token
    const pairRes = await fetch(`${base}/v1/replica/pairs`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ peer_origin: 'https://phone.example' }),
    })
    assert.equal(pairRes.status, 201)
    peerToken = (await pairRes.json()).token
  })

  after(() => {
    child?.kill('SIGTERM')
    sessionServer?.close()
    siteServer?.close()
    if (data) rmSync(data, { recursive: true, force: true })
  })

  const peerHeaders = () => ({ authorization: `Bearer ${peerToken}` })

  it('rejects all five business route families without a token', async () => {
    const legacy = [
      '/v1/replica/space-menus',
      '/v1/space-menus',
      '/v1/space-open/act_list',
      '/v1/space-ui/act_list',
      `/v1/loopback-proxy/${sitePort}/`,
      '/v1/flowdoc-bridge/preview?entry=x',
      '/v1/flowdoc-bridge/asset?path=x',
    ]
    for (const p of legacy) {
      const r = await fetch(`${base}${p}`)
      assert.equal(r.status, 401, p)
    }
  })

  it('keeps the pairing handshake open', async () => {
    const info = await fetch(`${base}/v1`)
    assert.equal(info.status, 200)
    const announce = await fetch(`${base}/v1/replica/announce`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ origin: 'https://x.example', anonymous_id: 'anon_x' }),
    })
    assert.equal(announce.status, 200)
  })

  it('serves space-menus to a paired peer and refuses a wrong token', async () => {
    const ok = await fetch(`${base}/v1/space-menus`, { headers: peerHeaders() })
    assert.equal(ok.status, 200)
    const bad = await fetch(`${base}/v1/space-menus`, {
      headers: { authorization: 'Bearer nope' },
    })
    assert.equal(bad.status, 401)
  })

  it('space-open returns ticketed urls; pages load and links stay under the ticket', async () => {
    const listRes = await fetch(`${base}/v1/space-open/act_list`, { headers: peerHeaders() })
    assert.equal(listRes.status, 200)
    const listBody = await listRes.json()
    const listUrl = new URL(listBody.url)
    assert.match(listUrl.pathname, /^\/v1\/p\/[0-9a-f]{32}\/space-ui\/act_list$/)
    const ticketPrefix = listUrl.pathname.replace(/\/space-ui\/act_list$/, '')

    const page = await fetch(`${base}${listUrl.pathname}`)
    assert.equal(page.status, 200)
    assert.match(page.headers.get('referrer-policy') || '', /no-referrer/)
    assert.equal(page.headers.get('access-control-allow-origin'), null)
    const html = await page.text()
    assert.doesNotMatch(html, /["']\/v1\/space-ui\//)
    assert.doesNotMatch(html, /["']\/v1\/loopback-proxy\//)
    assert.doesNotMatch(html, /["']\/v1\/flowdoc-bridge\//)
    assert.ok(html.includes(`${ticketPrefix}/space-ui/act_list/r/r1`))

    const record = await fetch(`${base}${ticketPrefix}/space-ui/act_list/r/r1`)
    assert.equal(record.status, 200)
    const formHtml = await record.text()
    assert.ok(formHtml.includes(`${ticketPrefix}/space-ui/act_list`))

    const webRes = await fetch(`${base}/v1/space-open/act_web`, { headers: peerHeaders() })
    assert.equal(webRes.status, 200)
    const webUrl = new URL((await webRes.json()).url)
    assert.equal(
      webUrl.pathname,
      `${ticketPrefix}/loopback-proxy/${sitePort}/`,
    )
    const site = await fetch(`${base}${webUrl.pathname}`)
    assert.equal(site.status, 200)
    const siteHtml = await site.text()
    assert.ok(siteHtml.includes('site-home-marker'))
    assert.ok(
      siteHtml.includes(`href="${ticketPrefix}/loopback-proxy/${sitePort}/page2"`),
      siteHtml,
    )
    assert.doesNotMatch(siteHtml, /["']\/v1\/loopback-proxy\//)
  })

  it('refuses a loopback port the space never registered', async () => {
    const webRes = await fetch(`${base}/v1/space-open/act_web`, { headers: peerHeaders() })
    const webUrl = new URL((await webRes.json()).url)
    const prefix = webUrl.pathname.replace(/\/loopback-proxy\/.*$/, '')
    const other = sitePort === 65535 ? sitePort - 1 : sitePort + 1
    const r = await fetch(`${base}${prefix}/loopback-proxy/${other}/`)
    assert.equal(r.status, 403)
  })

  it('rejects a forged ticket and never accepts a ticket as a Bearer token', async () => {
    const forged = '0'.repeat(32)
    for (const family of ['space-ui/act_list', `loopback-proxy/${sitePort}/`]) {
      const r = await fetch(`${base}/v1/p/${forged}/${family}`)
      assert.equal(r.status, 401, family)
    }
    const listRes = await fetch(`${base}/v1/space-open/act_list`, { headers: peerHeaders() })
    const ticket = new URL((await listRes.json()).url).pathname.split('/')[3]
    const asBearer = await fetch(`${base}/v1/replica/host-capabilities`, {
      headers: { authorization: `Bearer ${ticket}` },
    })
    assert.equal(asBearer.status, 401)
    const outside = await fetch(`${base}/v1/p/${ticket}/replica/host-capabilities`)
    assert.ok([401, 404].includes(outside.status), String(outside.status))
  })
})
