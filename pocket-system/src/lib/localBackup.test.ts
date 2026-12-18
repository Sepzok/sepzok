import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  PUBLIC_FILE_CHUNK_BYTES,
  backupFileName,
  canSavePublicFile,
  saveLocalBackupFile,
} from './localBackup.ts'

type Call = { method: string; body: Record<string, unknown> }

describe('localBackup', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
  })

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('names the file with a timestamp', () => {
    assert.equal(
      backupFileName(new Date('2026-08-30T01:02:03.000Z')),
      'sepzok-backup-2026-08-30-01-02-03.zip',
    )
  })

  it('canSavePublicFile needs token and native rpc', () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
    }
    assert.equal(canSavePublicFile(), false)
    const bridge = {
      savePublicFileRpc() {
        return '{"ok":true}'
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: '',
      SepzokAndroid: bridge,
    }
    assert.equal(canSavePublicFile(), false)
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.equal(canSavePublicFile(), true)
  })

  it('writes through begin/append/finish and never sends the file on finish', async () => {
    const calls: Call[] = []
    const chunks: number[] = []
    const body = new Uint8Array(PUBLIC_FILE_CHUNK_BYTES + 12)
    body.fill(7)
    const bridge = {
      savePublicFileRpc(
        this: unknown,
        token: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        assert.equal(token, 't')
        const parsed = JSON.parse(bodyJson) as Record<string, unknown>
        calls.push({ method, body: parsed })
        if (method === 'begin') {
          return JSON.stringify({ ok: true, status: 200, body: { id: 'sess-1' } })
        }
        if (method === 'append') {
          const b64 = String(parsed.base64 || '')
          const bytes = Buffer.from(b64, 'base64')
          chunks.push(bytes.length)
          assert.ok(bytes.length <= PUBLIC_FILE_CHUNK_BYTES)
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { ok: true, bytes: bytes.length },
          })
        }
        if (method === 'finish') {
          assert.equal(parsed.base64, undefined)
          assert.equal(parsed.file, undefined)
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { name: 'sepzok-backup-x.gz', where: 'downloads', folder: 'Sepzok' },
          })
        }
        throw new Error(`unexpected ${method}`)
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    const saved = await saveLocalBackupFile(body, 'sepzok-backup-x.gz')
    assert.deepEqual(saved, { name: 'sepzok-backup-x.gz', where: 'downloads' })
    assert.deepEqual(
      calls.map((c) => c.method),
      ['begin', 'append', 'append', 'finish'],
    )
    assert.deepEqual(chunks, [PUBLIC_FILE_CHUNK_BYTES, 12])
    assert.equal(calls[0]?.body.name, 'sepzok-backup-x.gz')
    assert.equal(calls[3]?.body.id, 'sess-1')
  })

  it('cancels the session when append fails', async () => {
    const methods: string[] = []
    const bridge = {
      savePublicFileRpc(_token: string, method: string) {
        methods.push(method)
        if (method === 'begin') {
          return JSON.stringify({ ok: true, status: 200, body: { id: 'sess-2' } })
        }
        if (method === 'append') {
          return JSON.stringify({
            ok: false,
            status: 413,
            body: { error: '这一段太大' },
          })
        }
        if (method === 'cancel') {
          return JSON.stringify({ ok: true, status: 200, body: { ok: true } })
        }
        throw new Error(`unexpected ${method}`)
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    await assert.rejects(
      () => saveLocalBackupFile(new Uint8Array([1, 2, 3]), 'x.gz'),
      /这一段太大/,
    )
    assert.deepEqual(methods, ['begin', 'append', 'cancel'])
  })

  it('falls back to browser download when the native save rpc is missing', async () => {
    const clicks: string[] = []
    const created: { href: string; download: string }[] = []
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: '',
    }
    const prevDoc = (globalThis as { document?: Document }).document
    const prevURL = (globalThis as { URL?: typeof URL }).URL
    ;(globalThis as { document: { createElement: (tag: string) => unknown } }).document = {
      createElement(tag: string) {
        assert.equal(tag, 'a')
        const a = {
          href: '',
          download: '',
          click() {
            clicks.push(this.download)
          },
        }
        created.push(a)
        return a
      },
    }
    ;(globalThis as unknown as { URL: { createObjectURL: () => string; revokeObjectURL: () => void } }).URL =
      {
        createObjectURL() {
          return 'blob:test'
        },
        revokeObjectURL() {},
      }
    try {
      const saved = await saveLocalBackupFile(new Uint8Array([9]), 'web.gz')
      assert.deepEqual(saved, { name: 'web.gz', where: 'browser' })
      assert.deepEqual(clicks, ['web.gz'])
    } finally {
      if (prevDoc) (globalThis as { document: Document }).document = prevDoc
      else delete (globalThis as { document?: Document }).document
      if (prevURL) (globalThis as { URL: typeof URL }).URL = prevURL
    }
  })
})
