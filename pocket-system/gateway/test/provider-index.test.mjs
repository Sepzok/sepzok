import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  INDEX_CROSS_ORIGIN,
  INDEX_INVALID,
  parseAgentCapabilitiesJson,
  ProviderIndexError,
  resolveAgentIndexUrl,
} from '../lib/provider-index.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const googleJson = join(
  here,
  'fixtures/provider-index/google-calendar/.well-known/agent-capabilities.json',
)
const notesJson = join(
  here,
  'fixtures/provider-index/obsidian-local-rest/.well-known/agent-capabilities.json',
)
const notesLlms = join(here, 'fixtures/provider-index/obsidian-local-rest/llms.txt')

function codeOf(fn) {
  try {
    fn()
    return null
  } catch (err) {
    assert.ok(err instanceof ProviderIndexError)
    return err.code
  }
}

describe('provider agent index fixtures', () => {
  it('parses calendar REST routes (not jsonrpc)', () => {
    const table = parseAgentCapabilitiesJson(readFileSync(googleJson, 'utf8'))
    const list = table.routes.find((r) => r.name === 'list_events')
    const create = table.routes.find((r) => r.name === 'create_event')
    assert.ok(list)
    assert.equal(list.method, 'GET')
    assert.equal(list.readOnly, true)
    assert.equal(list.invokeStyle, 'json_body')
    assert.match(list.path, /\/calendar\/v3\//)
    assert.doesNotMatch(list.path, /jsonrpc/)
    assert.ok(create)
    assert.equal(create.method, 'POST')
    assert.equal(create.confirmRequired, true)
    assert.equal(create.invokeStyle, 'json_body')
    assert.equal(existsSync(join(here, 'fixtures/provider-index/google-calendar/llms.txt')), false)
    assert.equal(table.docs.length, 0)
  })

  it('parses notes vault HTTP with a different path shape', () => {
    const table = parseAgentCapabilitiesJson(readFileSync(notesJson, 'utf8'))
    const names = table.routes.map((r) => r.name).sort()
    assert.deepEqual(names, ['get_note', 'list_notes', 'put_note'])
    const put = table.routes.find((r) => r.name === 'put_note')
    assert.equal(put.confirmRequired, true)
    assert.equal(put.method, 'PUT')
    assert.match(put.path, /^\/vault\//)
    const calendar = parseAgentCapabilitiesJson(readFileSync(googleJson, 'utf8'))
    assert.notEqual(put.path, calendar.routes[0].path)
    assert.ok(existsSync(notesLlms))
    assert.equal(table.docs[0].path, '/llms.txt')
  })
})

describe('provider agent index negatives', () => {
  it('rejects an unpinned cross-origin agentIndexUrl', () => {
    assert.equal(
      codeOf(() =>
        resolveAgentIndexUrl({
          baseUrl: 'https://www.googleapis.com',
          agentIndexUrl: 'https://developers.google.com/.well-known/agent-capabilities.json',
          pinned: false,
        }),
      ),
      INDEX_CROSS_ORIGIN,
    )
  })

  it('does not rewrite the API origin to a docs host', () => {
    const url = resolveAgentIndexUrl({
      baseUrl: 'https://www.googleapis.com/calendar/v3',
    })
    assert.equal(url, 'https://www.googleapis.com/.well-known/agent-capabilities.json')
    assert.doesNotMatch(url, /developers\.google\.com/)
  })

  it('allows a template-pinned cross-origin index URL', () => {
    const url = resolveAgentIndexUrl({
      baseUrl: 'https://www.googleapis.com',
      agentIndexUrl: 'https://developers.google.com/.well-known/agent-capabilities.json',
      pinned: true,
    })
    assert.equal(
      url,
      'https://developers.google.com/.well-known/agent-capabilities.json',
    )
  })

  it('rejects a missing name', () => {
    assert.equal(
      codeOf(() =>
        parseAgentCapabilitiesJson(
          JSON.stringify({
            routes: [{ method: 'GET', path: '/x', invokeStyle: 'json_body' }],
          }),
        ),
      ),
      INDEX_INVALID,
    )
  })

  it('rejects unknown invokeStyle and MCP tools/call envelopes', () => {
    assert.equal(
      codeOf(() =>
        parseAgentCapabilitiesJson(
          JSON.stringify({
            routes: [
              { name: 'x', method: 'GET', path: '/x', invokeStyle: 'mystery' },
            ],
          }),
        ),
      ),
      INDEX_INVALID,
    )
    assert.equal(
      codeOf(() =>
        parseAgentCapabilitiesJson(
          JSON.stringify({
            routes: [
              {
                name: 'x',
                method: 'POST',
                path: '/x',
                invokeStyle: 'mcp_tools_call',
              },
            ],
          }),
        ),
      ),
      INDEX_INVALID,
    )
    assert.equal(
      codeOf(() =>
        parseAgentCapabilitiesJson(
          JSON.stringify({
            jsonrpc: '2.0',
            method: 'tools/call',
            params: { name: 'x', arguments: {} },
          }),
        ),
      ),
      INDEX_INVALID,
    )
  })
})
