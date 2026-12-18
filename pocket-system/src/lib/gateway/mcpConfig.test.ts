import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { parseMcpServersJson, mcpDraftToConnection } from './mcpConfig.ts'

describe('parseMcpServersJson', () => {
  it('parses url + headers', () => {
    setLocaleForTests('zh-CN')
    const { drafts, errors } = parseMcpServersJson(
      JSON.stringify({
        mcpServers: {
          'vendor-a': {
            url: 'https://mcp.example.com/mcp',
            headers: { Authorization: 'Bearer tok' },
            label: 'Vendor A',
          },
        },
      }),
    )
    assert.equal(errors.length, 0)
    assert.equal(drafts.length, 1)
    assert.equal(drafts[0].id, 'vendor-a')
    assert.equal(drafts[0].type, 'mcp')
    assert.equal(drafts[0].baseUrl, 'https://mcp.example.com/mcp')
    assert.equal(drafts[0].credential.type, 'headers')
    assert.equal(drafts[0].credential.headers.Authorization, 'Bearer tok')
    const conn = mcpDraftToConnection(drafts[0])
    assert.equal(conn.provider, 'mcp')
  })

  it('rejects command/stdio without url', () => {
    const { drafts, errors } = parseMcpServersJson(
      JSON.stringify({
        mcpServers: {
          local: {
            command: 'npx',
            args: ['-y', 'some-mcp'],
            env: { KEY: 'x' },
          },
        },
      }),
    )
    assert.equal(drafts.length, 0)
    assert.ok(errors.some((e) => /本机进程|stdio|url/.test(e)))
  })

  it('rejects invalid url', () => {
    const { errors } = parseMcpServersJson(
      JSON.stringify({
        mcpServers: { bad: { url: 'ftp://x' } },
      }),
    )
    assert.ok(errors.some((e) => /http/.test(e)))
  })

  it('requires mcpServers', () => {
    const { errors } = parseMcpServersJson('{}')
    assert.ok(errors.some((e) => /mcpServers/.test(e)))
  })
})
