import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  USER_FILE_CHUNK_BYTES,
  USER_FILE_MAX_BYTES,
  assertNoSaveDestFields,
  destForMime,
  handleUserFileMethod,
  sanitizeUserFileName,
} from './filesSave.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

describe('destForMime', () => {
  it('routes image and video to the gallery collections and files to downloads', () => {
    assert.equal(destForMime('image/jpeg'), 'pictures')
    assert.equal(destForMime('IMAGE/PNG'), 'pictures')
    assert.equal(destForMime('video/mp4'), 'movies')
    assert.equal(destForMime('application/pdf'), 'downloads')
    assert.equal(destForMime('audio/mpeg'), 'downloads')
    assert.equal(destForMime(''), 'downloads')
  })
})

describe('sanitizeUserFileName', () => {
  it('strips traversal and caps length', () => {
    assert.equal(sanitizeUserFileName('   '), 'file')
    assert.equal(sanitizeUserFileName('a/b.png'), 'a_b.png')
    assert.equal(sanitizeUserFileName('x..y.png'), 'x_y.png')
    assert.equal(sanitizeUserFileName('n'.repeat(200) + '.png').length, 120)
  })
})

describe('assertNoSaveDestFields', () => {
  it('rejects dest / where / folder on the light-app payload', () => {
    assert.throws(() => assertNoSaveDestFields({ dest: 'pictures' }), /按类型决定/)
    assert.throws(() => assertNoSaveDestFields({ where: 'downloads' }), /按类型决定/)
    assert.throws(() => assertNoSaveDestFields({ folder: '随造' }), /按类型决定/)
    assertNoSaveDestFields({ name: 'a.png', mimeType: 'image/png' })
  })
})

describe('handleUserFileMethod', () => {
  it('rejects dest on begin and oversized append chunks', () => {
    assert.throws(
      () => handleUserFileMethod('begin', { name: 'a.png', dest: 'pictures' }),
      /按类型决定/,
    )
    const began = handleUserFileMethod('begin', {
      name: 'note.txt',
      mimeType: 'text/plain',
    })
    const id = String(began.id || '')
    assert.ok(id)
    const huge = 'A'.repeat(USER_FILE_CHUNK_BYTES + 8)
    const b64 = btoa(huge)
    assert.throws(
      () => handleUserFileMethod('append', { id, base64: b64 }),
      /这一段太大/,
    )
  })

  it('does not silently download when the native save bridge is present and fails', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const clicks: string[] = []
    const bridge = {
      saveUserFileRpc(_token: string, method: string) {
        if (method === 'begin') {
          return JSON.stringify({ ok: true, status: 200, body: { id: 'n1' } })
        }
        if (method === 'append') {
          return JSON.stringify({ ok: true, status: 200, body: { ok: true, bytes: 4 } })
        }
        return JSON.stringify({
          ok: false,
          status: 500,
          body: { error: '相册未允许' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
      document: {
        createElement() {
          return {
            set href(_v: string) {},
            set download(_v: string) {},
            click() {
              clicks.push('download')
            },
          }
        },
      },
    }
    handleUserFileMethod('begin', { name: 'a.png', mimeType: 'image/png' })
    handleUserFileMethod('append', { id: 'n1', base64: btoa('abcd') })
    assert.throws(
      () => handleUserFileMethod('finish', { id: 'n1' }),
      /相册未允许/,
    )
    assert.deepEqual(clicks, [])
  })

  it('exposes the chunk and size contract', () => {
    const cap = handleUserFileMethod('available', {})
    assert.equal(cap.maxBytes, USER_FILE_MAX_BYTES)
    assert.equal(cap.chunkBytes, USER_FILE_CHUNK_BYTES)
    assert.equal(cap.save, true)
  })
})
