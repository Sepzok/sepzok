import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  INDEX_CROSS_ORIGIN,
  INDEX_INVALID,
  parseAgentCapabilitiesJson,
  parseRegisterRoute,
  ProviderIndexError,
  resolveAgentIndexUrl,
} from './providerIndex.ts'

const here = dirname(fileURLToPath(import.meta.url))
const fixtures = join(here, '../../../gateway/test/fixtures/provider-index')

function codeOf(fn: () => unknown): string | null {
  try {
    fn()
    return null
  } catch (err) {
    assert.ok(err instanceof ProviderIndexError)
    return err.code
  }
}

describe('providerIndex TS twin', () => {
  it('matches the calendar and notes fixtures', () => {
    const calendar = parseAgentCapabilitiesJson(
      readFileSync(
        join(fixtures, 'google-calendar/.well-known/agent-capabilities.json'),
        'utf8',
      ),
    )
    const notes = parseAgentCapabilitiesJson(
      readFileSync(
        join(fixtures, 'obsidian-local-rest/.well-known/agent-capabilities.json'),
        'utf8',
      ),
    )
    assert.equal(calendar.routes.find((r) => r.name === 'list_events')?.readOnly, true)
    assert.equal(calendar.routes.find((r) => r.name === 'create_event')?.confirmRequired, true)
    assert.equal(notes.routes.find((r) => r.name === 'put_note')?.confirmRequired, true)
    assert.equal(existsSync(join(fixtures, 'google-calendar/llms.txt')), false)
    assert.equal(existsSync(join(fixtures, 'obsidian-local-rest/llms.txt')), true)
  })

  it('rejects unpinned cross-origin and MCP envelopes', () => {
    assert.equal(
      codeOf(() =>
        resolveAgentIndexUrl({
          baseUrl: 'https://www.googleapis.com',
          agentIndexUrl: 'https://evil.example/x',
        }),
      ),
      INDEX_CROSS_ORIGIN,
    )
    assert.equal(
      codeOf(() =>
        parseAgentCapabilitiesJson(
          JSON.stringify({ method: 'tools/call', params: { name: 'x' } }),
        ),
      ),
      INDEX_INVALID,
    )
  })

  it('register path accepts same-origin absolute URL and rejects url params', () => {
    assert.equal(
      parseRegisterRoute(
        {
          name: 'list_notes',
          method: 'GET',
          path: 'https://notes.example/index.php/apps/notes/api/v1/notes',
          readOnly: true,
          invokeStyle: 'json_body',
        },
        'https://notes.example',
      ).path,
      '/index.php/apps/notes/api/v1/notes',
    )
    assert.equal(
      codeOf(() =>
        parseRegisterRoute(
          {
            name: 'x',
            method: 'GET',
            path: '/v1/x',
            invokeStyle: 'json_body',
            inputSchema: { type: 'object', properties: { url: { type: 'string' } } },
          },
          'https://notes.example',
        ),
      ),
      INDEX_INVALID,
    )
  })
})
