import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DISPLAY_STORAGE_MAX_BYTES,
  isBlockedDisplayStorageKey,
  isBlockedDisplayStorageValue,
  readDisplayStorage,
  sanitizeDisplayStorage,
  toDisplayPackage,
} from '../web/displayCast/storage.ts'

describe('display storage sanitizer', () => {
  it('keeps ordinary app notes and drops credential-shaped keys', () => {
    const out = sanitizeDisplayStorage({
      'my-app-notes': '会议纪要',
      'pocket-weixin-chat-session': JSON.stringify({ token: 'abc' }),
      openclawUserToken: 'abc',
      api_key: 'nope',
      highScore: '12',
    })
    assert.deepEqual(out, {
      highScore: '12',
      'my-app-notes': '会议纪要',
    })
    assert.equal(isBlockedDisplayStorageKey('pocket-weixin-chat-session'), true)
    assert.equal(isBlockedDisplayStorageKey('my-app-notes'), false)
  })

  it('drops JWT, sk-, and PEM values even under a safe key', () => {
    assert.equal(
      isBlockedDisplayStorageValue(
        'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturepart',
      ),
      true,
    )
    assert.equal(isBlockedDisplayStorageValue('sk-' + 'a'.repeat(24)), true)
    assert.equal(
      isBlockedDisplayStorageValue('-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----'),
      true,
    )
    const out = sanitizeDisplayStorage({
      notes: 'hello',
      stash: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturepart',
    })
    assert.deepEqual(out, { notes: 'hello' })
  })

  it('caps total size and only copies string fields from a package', () => {
    const huge = { a: 'x'.repeat(DISPLAY_STORAGE_MAX_BYTES + 8), keep: 'ok' }
    const capped = sanitizeDisplayStorage(huge)
    assert.equal(capped.keep, 'ok')
    assert.equal(capped.a, undefined)
    assert.deepEqual(
      readDisplayStorage({
        displayStorage: { notes: '1', skip: 2, also: null },
      }),
      { notes: '1' },
    )
    assert.deepEqual(readDisplayStorage({}), {})
  })

  it('strips studio messages and attaches sanitized storage', () => {
    const pkg = toDisplayPackage(
      {
        format: 'sepzok-app',
        version: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        app: {
          name: '展板',
          files: { 'index.html': '<p>ok</p>' },
          createPrompt: '把家里的密码写进应用',
          messages: [
            {
              id: 'm1',
              role: 'user',
              content: '把密钥写进包里',
              createdAt: 1,
            },
          ],
        },
      },
      { notes: '还是这些笔记', api_key: 'nope' },
    )
    assert.deepEqual(pkg.app.messages, [])
    assert.equal(pkg.app.createPrompt, undefined)
    assert.deepEqual(pkg.displayStorage, { notes: '还是这些笔记' })
  })
})
