/**
 * Minimal Streamable HTTP MCP fixture for mobile MCP contract tests.
 * Returns application/json JSON-RPC (not SSE).
 */
import http from 'node:http'

const TOKEN = 'fixture-mobile-mcp-token'

const TOOLS = [
  {
    name: 'list_notes',
    description: 'List notes (read-only fixture tool)',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max items' },
      },
    },
  },
  {
    name: 'create_note',
    description: 'Create a note (write fixture tool)',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        body: { type: 'string' },
      },
      required: ['title'],
    },
  },
]

function checkAuth(req) {
  const auth = req.headers.authorization || ''
  return auth === `Bearer ${TOKEN}`
}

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

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

export function startFixtureMcpServer(port = 0) {
  const notes = []
  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      return sendJson(res, 200, { ok: true })
    }
    if (req.method !== 'POST' || (req.url !== '/mcp' && req.url !== '/mcp/')) {
      return sendJson(res, 404, { error: 'not found' })
    }
    if (!checkAuth(req)) {
      return sendJson(res, 401, {
        jsonrpc: '2.0',
        error: { code: -32001, message: 'unauthorized' },
        id: null,
      })
    }

    let msg
    try {
      msg = await readJson(req)
    } catch {
      return sendJson(res, 400, {
        jsonrpc: '2.0',
        error: { code: -32700, message: 'parse error' },
        id: null,
      })
    }

    if (msg.method === 'notifications/initialized') {
      res.writeHead(202)
      res.end()
      return
    }

    const id = msg.id ?? null
    if (msg.method === 'initialize') {
      return sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'pocket-fixture-mobile-mcp', version: '1.0.0' },
        },
      })
    }
    if (msg.method === 'tools/list') {
      return sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        result: { tools: TOOLS },
      })
    }
    if (msg.method === 'tools/call') {
      const name = msg.params?.name
      const args = msg.params?.arguments || {}
      if (name === 'list_notes') {
        const limit = Number(args.limit) || 20
        return sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(notes.slice(0, limit)) }],
          },
        })
      }
      if (name === 'create_note') {
        if (!args.title) {
          return sendJson(res, 200, {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'title required' },
          })
        }
        const note = {
          id: `n-${notes.length + 1}`,
          title: String(args.title),
          body: String(args.body || ''),
        }
        notes.push(note)
        return sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(note) }],
          },
        })
      }
      return sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `unknown tool: ${name}` },
      })
    }

    return sendJson(res, 200, {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `unknown method: ${msg.method}` },
    })
  })

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address()
      resolve({
        server,
        port: addr.port,
        baseUrl: `http://127.0.0.1:${addr.port}/mcp`,
        token: TOKEN,
        tools: TOOLS,
        close: () =>
          new Promise((r, j) => server.close((err) => (err ? j(err) : r()))),
      })
    })
  })
}

export { TOKEN as FIXTURE_MCP_TOKEN, TOOLS as FIXTURE_MCP_TOOLS }
