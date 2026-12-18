import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  INDEX_CROSS_ORIGIN,
  INDEX_INVALID,
  parseRegisterRoute,
  ProviderIndexError,
} from '../lib/provider-index.mjs'
import {
  DOCS_NONE,
  expandGrantCapabilities,
  readHttpProviderDocs,
  registerHttpProviderRoutes,
} from '../lib/studio-http-provider.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const notesLlms = readFileSync(
  join(here, 'fixtures/provider-index/obsidian-local-rest/llms.txt'),
  'utf8',
)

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

function codeOf(fn) {
  try {
    fn()
    return null
  } catch (err) {
    assert.ok(err instanceof ProviderIndexError)
    return err.code
  }
}

describe('registerHttpProviderRoutes', () => {
  const conn = {
    id: 'notes',
    type: 'http',
    baseUrl: 'https://notes.example/cloud',
    routes: [],
  }

  it('accepts same-origin relative path and defaults write confirm', () => {
    const result = registerHttpProviderRoutes(conn, [
      {
        name: 'list_notes',
        method: 'GET',
        path: '/index.php/apps/notes/api/v1/notes',
        readOnly: true,
        invokeStyle: 'json_body',
      },
      {
        name: 'create_note',
        method: 'POST',
        path: '/index.php/apps/notes/api/v1/notes',
        invokeStyle: 'json_body',
      },
    ])
    assert.equal(result.ok, true)
    assert.equal(result.connection.type, 'http')
    const create = result.connection.routes.find((r) => r.name === 'create_note')
    assert.equal(create.confirmRequired, true)
    assert.match(create.path, /\/apps\/notes\/api\//)
  })

  it('accepts same-origin absolute URL by converting to a relative path', () => {
    const route = parseRegisterRoute(
      {
        name: 'list_notes',
        method: 'GET',
        path: 'https://notes.example/cloud/index.php/apps/notes/api/v1/notes',
        readOnly: true,
        invokeStyle: 'json_body',
      },
      'https://notes.example/cloud',
    )
    assert.equal(route.path, '/cloud/index.php/apps/notes/api/v1/notes')
  })

  it('rejects off-origin URL, url params, and unknown invokeStyle', () => {
    assert.equal(
      codeOf(() =>
        parseRegisterRoute(
          {
            name: 'x',
            method: 'GET',
            path: 'https://evil.example/x',
            invokeStyle: 'json_body',
          },
          'https://notes.example',
        ),
      ),
      INDEX_CROSS_ORIGIN,
    )
    assert.equal(
      registerHttpProviderRoutes(conn, [
        {
          name: 'proxy',
          method: 'GET',
          path: '/v1/x',
          invokeStyle: 'json_body',
          url: 'https://evil.example/x',
        },
      ]).code,
      INDEX_INVALID,
    )
    assert.equal(
      registerHttpProviderRoutes(conn, [
        {
          name: 'proxy',
          method: 'GET',
          path: '/v1/x',
          invokeStyle: 'json_body',
          inputSchema: { type: 'object', properties: { url: { type: 'string' } } },
        },
      ]).code,
      INDEX_INVALID,
    )
    assert.equal(
      registerHttpProviderRoutes(conn, [
        {
          name: 'x',
          method: 'POST',
          path: '/v1/x',
          invokeStyle: 'mcp_tools_call',
        },
      ]).code,
      INDEX_INVALID,
    )
  })

  it('does not flip an MCP connection to HTTP', () => {
    const result = registerHttpProviderRoutes(
      { id: 'mcp-1', type: 'mcp', baseUrl: 'https://example.com/mcp', routes: [] },
      [
        {
          name: 'x',
          method: 'GET',
          path: '/v1/x',
          invokeStyle: 'json_body',
        },
      ],
    )
    assert.equal(result.ok, false)
    assert.equal(result.connection.type, 'mcp')
  })

  it('expands an existing agent grant so list_capabilities can see new names', () => {
    const grants = [
      { principal: 'agent', connectionId: 'notes', capabilities: ['placeholder_get'], enabled: true },
    ]
    const result = registerHttpProviderRoutes(conn, [
      {
        name: 'list_notes',
        method: 'GET',
        path: '/notes',
        readOnly: true,
        invokeStyle: 'json_body',
      },
    ])
    assert.equal(expandGrantCapabilities(grants, 'agent', 'notes', result.names).ok, true)
    assert.ok(grants[0].capabilities.includes('list_notes'))
    assert.ok(grants[0].capabilities.includes('placeholder_get'))
  })
})

describe('readHttpProviderDocs', () => {
  it('returns docs_none without fetching when nothing is declared', async () => {
    let hits = 0
    const fx = await listen((_req, res) => {
      hits += 1
      res.writeHead(200)
      res.end('secret')
    })
    servers.push(fx)
    const result = await readHttpProviderDocs({
      id: 'cal',
      type: 'http',
      baseUrl: fx.baseUrl,
      agentDocs: [],
    })
    assert.equal(result.ok, true)
    assert.equal(result.empty, true)
    assert.equal(result.code, DOCS_NONE)
    assert.match(result.message, /无提供方说明书/)
    assert.equal(hits, 0)
  })

  it('reads only declared relative paths and truncates', async () => {
    const fx = await listen((req, res) => {
      if (req.url === '/llms.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end(notesLlms)
        return
      }
      if (req.url === '/secret.txt') {
        res.writeHead(200)
        res.end('should-not-read')
        return
      }
      res.writeHead(404)
      res.end()
    })
    servers.push(fx)
    const result = await readHttpProviderDocs({
      id: 'notes',
      type: 'http',
      baseUrl: fx.baseUrl,
      agentDocs: [{ path: '/llms.txt' }],
    })
    assert.equal(result.ok, true)
    assert.equal(result.empty, false)
    assert.equal(result.docs[0].path, '/llms.txt')
    assert.match(result.docs[0].text, /Named HTTP routes/)
    assert.doesNotMatch(result.docs[0].text, /should-not-read/)
  })

  it('rejects absolute off-origin doc paths without fetching', async () => {
    let hits = 0
    const fx = await listen((_req, res) => {
      hits += 1
      res.writeHead(200)
      res.end('# stolen')
    })
    servers.push(fx)
    const result = await readHttpProviderDocs({
      id: 'notes',
      type: 'http',
      baseUrl: fx.baseUrl,
      agentDocs: [{ path: 'https://evil.example/llms.txt' }],
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, INDEX_INVALID)
    assert.equal(hits, 0)
  })
})

describe('studio http provider source lock', () => {
  it('wires Node endpoints without sending docs/register to MCP refresh', () => {
    const src = readFileSync(join(here, '../server.mjs'), 'utf8')
    assert.match(src, /\/v1\/http\/read-docs/)
    assert.match(src, /\/v1\/http\/register-routes/)
    assert.match(src, /readHttpProviderDocs/)
    assert.match(src, /registerHttpProviderRoutes/)
    const client = readFileSync(join(here, '../../src/lib/gateway/client.ts'), 'utf8')
    assert.match(client, /http\.readDocs/)
    assert.match(client, /http\.registerRoutes/)
    const tools = readFileSync(join(here, '../../src/lib/gateway/tools.ts'), 'utf8')
    assert.match(tools, /read_provider_docs/)
    assert.match(tools, /register_http_routes/)
    const kotlin = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/gateway/GatewayCore.kt',
      ),
      'utf8',
    )
    assert.match(kotlin, /http\.readDocs/)
    assert.match(kotlin, /http\.registerRoutes/)
    const swift = readFileSync(
      join(here, '../../apps/ios-shell/Sepzok/Gateway/GatewayCore.swift'),
      'utf8',
    )
    assert.match(swift, /http\.readDocs/)
    assert.match(swift, /http\.registerRoutes/)
  })
})
