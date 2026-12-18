import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  createAndroidProjectBackend,
  hasAndroidProjectFs,
} from './androidProjectFs.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

describe('androidProjectFs', () => {
  it('hasAndroidProjectFs is false without bridge', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    ;(globalThis as { window: unknown }).window = {}
    assert.equal(hasAndroidProjectFs(), false)
  })

  it('backend list/read/write round-trip via mock projectFsRpc', async () => {
    const files = new Map<string, string>()
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const bridge = {
      projectFsRpc(_token: string, method: string, bodyJson: string) {
        const body = JSON.parse(bodyJson || '{}') as Record<string, unknown>
        if (method === 'list') {
          const prefix =
            body.path === '.' || !body.path ? '' : `${String(body.path)}/`
          const names = new Set<string>()
          for (const key of files.keys()) {
            if (prefix && !key.startsWith(prefix)) continue
            const rest = prefix ? key.slice(prefix.length) : key
            if (!rest) continue
            const slash = rest.indexOf('/')
            names.add(slash < 0 ? rest : `${rest.slice(0, slash)}/`)
          }
          return JSON.stringify({ ok: true, entries: [...names].sort() })
        }
        if (method === 'write') {
          files.set(String(body.path), String(body.contents ?? ''))
          return JSON.stringify({ ok: true })
        }
        if (method === 'read') {
          const text = files.get(String(body.path))
          if (text == null) {
            return JSON.stringify({ ok: false, error: '文件不存在' })
          }
          return JSON.stringify({ ok: true, contents: text })
        }
        if (method === 'run_command') {
          return JSON.stringify({
            ok: true,
            exitCode: 0,
            stdout: 'hi\n',
            stderr: '',
          })
        }
        return JSON.stringify({ ok: false, error: `unknown ${method}` })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'tok',
      SepzokAndroid: bridge,
    }
    assert.equal(hasAndroidProjectFs(), true)
    const backend = createAndroidProjectBackend()
    await backend.write('notes.txt', 'hello')
    assert.equal(await backend.read('notes.txt'), 'hello')
    assert.deepEqual(await backend.list('.'), ['notes.txt'])
    const cmd = await backend.runCommand('echo hi')
    assert.equal(cmd.exitCode, 0)
    assert.match(cmd.stdout, /hi/)
  })
})
