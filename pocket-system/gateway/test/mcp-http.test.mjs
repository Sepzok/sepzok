import assert from 'node:assert/strict'
import { describe, it, before, after } from 'node:test'
import { startFixtureMcpServer } from './fixture-mcp-server.mjs'
import {
  invokeMcpToolHttp,
  listMcpToolsHttp,
  toolToRoute,
} from '../lib/mcp-http-client.mjs'
import { invokeMcpTool, listMcpTools } from '../lib/mcp-client.mjs'

describe('mobile MCP HTTP client + fixture', () => {
  /** @type {Awaited<ReturnType<typeof startFixtureMcpServer>>} */
  let fx

  before(async () => {
    fx = await startFixtureMcpServer(0)
  })

  after(async () => {
    await fx.close()
  })

  const connection = () => ({
    id: 'fixture-mcp',
    type: 'mcp',
    baseUrl: fx.baseUrl,
    credentialRef: 'fixture-mcp',
  })

  const credentials = () => ({
    'fixture-mcp': {
      type: 'headers',
      headers: { Authorization: `Bearer ${fx.token}` },
    },
  })

  it('lists tools with schema', async () => {
    const tools = await listMcpToolsHttp(connection(), credentials())
    assert.equal(tools.length, 2)
    assert.equal(tools[0].name, 'list_notes')
    assert.ok(tools[0].inputSchema)
    assert.equal(tools[1].name, 'create_note')
  })

  it('maps tools to routes with confirm heuristics', () => {
    const read = toolToRoute({ name: 'list_notes', description: 'x', inputSchema: {} })
    const write = toolToRoute({ name: 'create_note', description: 'y', inputSchema: {} })
    assert.equal(read.readOnly, true)
    assert.equal(read.confirmRequired, false)
    assert.equal(write.readOnly, false)
    assert.equal(write.confirmRequired, true)
  })

  it('calls list_notes', async () => {
    const route = toolToRoute({ name: 'list_notes' })
    const res = await invokeMcpToolHttp(connection(), route, credentials(), {
      arguments: { limit: 5 },
    })
    assert.equal(res.ok, true)
    assert.ok(res.data)
  })

  it('calls create_note', async () => {
    const route = toolToRoute({ name: 'create_note' })
    const res = await invokeMcpToolHttp(connection(), route, credentials(), {
      body: { title: 'hello', body: 'world' },
    })
    assert.equal(res.ok, true)
  })

  it('rejects missing auth with diagnosable error', async () => {
    await assert.rejects(
      () => listMcpToolsHttp(connection(), {}),
      /401|鉴权/,
    )
  })

  it('mcp-client entry rejects connection without url', async () => {
    await assert.rejects(
      () => listMcpTools({ id: 'x', type: 'mcp', command: 'npx' }, {}),
      /缺少 url|不支持本机进程/,
    )
  })

  it('mcp-client list/invoke via url', async () => {
    const tools = await listMcpTools(connection(), credentials())
    assert.equal(tools.length, 2)
    const res = await invokeMcpTool(
      connection(),
      toolToRoute({ name: 'list_notes' }),
      credentials(),
      { arguments: {} },
    )
    assert.equal(res.ok, true)
  })
})
