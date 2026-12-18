import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { INDEX_ABSENT, INDEX_CROSS_ORIGIN, INDEX_INVALID } from '../lib/provider-index.mjs'
import {
  INDEX_FETCH_FAILED,
  refreshHttpProviderIndex,
} from '../lib/refresh-provider-index.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const calendarBody = readFileSync(
  join(here, 'fixtures/provider-index/google-calendar/.well-known/agent-capabilities.json'),
  'utf8',
)

const templateRoutes = [
  { name: 'placeholder_get', method: 'GET', path: '/health', readOnly: true, invokeStyle: 'json_body' },
]

function listen(handler) {
  const server = createServer(handler)
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done, fail) => server.close((err) => (err ? fail(err) : done()))),
      })
    })
  })
}

const servers = []

after(async () => {
  for (const s of servers) await s.close()
})

describe('refreshHttpProviderIndex', () => {
  it('loads calendar routes from well-known JSON', async () => {
    const fx = await listen((req, res) => {
      if (req.url === '/.well-known/agent-capabilities.json') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(calendarBody)
        return
      }
      res.writeHead(404)
      res.end()
    })
    servers.push(fx)
    const result = await refreshHttpProviderIndex({
      id: 'cal',
      type: 'http',
      baseUrl: fx.baseUrl,
      routes: templateRoutes,
      templateRoutes,
    })
    assert.equal(result.ok, true)
    assert.equal(result.code, '')
    assert.equal(result.connection.type, 'http')
    assert.ok(result.connection.routes.some((r) => r.name === 'list_events'))
    assert.ok(result.connection.routes.some((r) => r.name === 'create_event'))
    assert.equal(
      result.connection.templateRoutes[0].name,
      'placeholder_get',
    )
  })

  it('treats 404 as index_absent and restores template routes', async () => {
    const fx = await listen((_req, res) => {
      res.writeHead(404)
      res.end()
    })
    servers.push(fx)
    const result = await refreshHttpProviderIndex({
      id: 'cal',
      type: 'http',
      baseUrl: fx.baseUrl,
      routes: [{ name: 'stale_index', method: 'GET', path: '/old', invokeStyle: 'json_body' }],
      templateRoutes,
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, INDEX_ABSENT)
    assert.equal(result.connection.type, 'http')
    assert.equal(result.connection.routes[0].name, 'placeholder_get')
  })

  it('keeps last routes on illegal JSON and does not switch to MCP', async () => {
    const fx = await listen((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end('{not json')
    })
    servers.push(fx)
    const current = [{ name: 'kept', method: 'GET', path: '/k', invokeStyle: 'json_body' }]
    const result = await refreshHttpProviderIndex({
      id: 'cal',
      type: 'http',
      baseUrl: fx.baseUrl,
      routes: current,
      templateRoutes,
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, INDEX_INVALID)
    assert.equal(result.connection.type, 'http')
    assert.equal(result.connection.routes[0].name, 'kept')
  })

  it('rejects unpinned cross-origin without fetching the docs host', async () => {
    let hits = 0
    const fx = await listen((_req, res) => {
      hits += 1
      res.writeHead(200)
      res.end('{}')
    })
    servers.push(fx)
    const result = await refreshHttpProviderIndex({
      id: 'cal',
      type: 'http',
      baseUrl: 'https://www.googleapis.com',
      agentIndexUrl: `${fx.baseUrl}/.well-known/agent-capabilities.json`,
      agentIndexPinned: false,
      routes: templateRoutes,
      templateRoutes,
    })
    assert.equal(result.code, INDEX_CROSS_ORIGIN)
    assert.equal(hits, 0)
    assert.equal(result.connection.type, 'http')
  })

  it('does not refresh MCP connections via the HTTP index path', async () => {
    const result = await refreshHttpProviderIndex({
      id: 'mcp-1',
      type: 'mcp',
      baseUrl: 'https://example.com/mcp',
      routes: templateRoutes,
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, INDEX_INVALID)
    assert.equal(result.connection.type, 'mcp')
  })

  it('records fetch failure without flipping protocol', async () => {
    const result = await refreshHttpProviderIndex(
      {
        id: 'cal',
        type: 'http',
        baseUrl: 'http://127.0.0.1:1',
        routes: templateRoutes,
        templateRoutes,
      },
      { timeoutMs: 200 },
    )
    assert.equal(result.ok, false)
    assert.equal(result.code, INDEX_FETCH_FAILED)
    assert.equal(result.connection.type, 'http')
  })

  it('wires the Node endpoint without sending HTTP index to MCP refresh', () => {
    const src = readFileSync(join(here, '../server.mjs'), 'utf8')
    assert.match(src, /\/v1\/http\/refresh-index/)
    assert.match(src, /refreshHttpProviderIndex/)
    assert.match(src, /仅 HTTP 连接可刷新索引/)
    const client = readFileSync(
      join(here, '../../src/lib/gateway/client.ts'),
      'utf8',
    )
    assert.match(client, /http\.indexRefresh/)
  })
})
