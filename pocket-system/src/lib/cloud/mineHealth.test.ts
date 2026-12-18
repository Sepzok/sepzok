import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, it } from 'node:test'
import { fetchServiceHealth, isMineHealth } from './mineHealth.ts'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('mine health probe', () => {
  it('accepts role mine', () => {
    assert.equal(isMineHealth({ ok: true, role: 'mine' }), true)
    assert.equal(isMineHealth({ ok: true, role: 'full' }), false)
    assert.equal(isMineHealth({ ok: true, role: 'account' }), false)
  })

  it('rejects official or full health as 我的服务', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ ok: true, role: 'full', service: 'official' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch
    await assert.rejects(
      () => fetchServiceHealth('https://official.example'),
      /我的服务|My service/i,
    )
  })

  it('says the service is unreachable when the request fails', async () => {
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await assert.rejects(
      () => fetchServiceHealth('http://192.0.2.10:8787'),
      (err: Error) => {
        assert.match(err.message, /连接失败|Could not reach/)
        assert.equal(/随造服务不能加到这里|cannot be added here/.test(err.message), false)
        return true
      },
    )
  })

  it('accepts mine health', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ ok: true, role: 'mine', service: 'pocket-mine' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch
    const data = await fetchServiceHealth('https://mine.example/')
    assert.equal(data.role, 'mine')
  })
})

describe('mine connect error in the confirm sheet', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

  it('keeps the error color inside the modal body', () => {
    const css = readStyleBundle(join(root, 'src/styles/shell-nav.css'))
    const block = css.match(/\.modal \.modal-body > p\.field-error \{[^}]+\}/)?.[0] || ''
    assert.match(block, /color:\s*var\(--color-danger/)
  })

  it('lets the full Android host page call a LAN http service', () => {
    const src = readFileSync(
      join(
        root,
        'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
      ),
      'utf8',
    )
    assert.match(src, /HostPageMixedContent\.mode\(EditionCaps\.cleartextHttp\(\)\)/)
    assert.match(src, /HostPageMixedContentMode\.ALLOW -> WebSettings\.MIXED_CONTENT_ALWAYS_ALLOW/)
    assert.match(src, /HostPageMixedContentMode\.BLOCK -> WebSettings\.MIXED_CONTENT_NEVER_ALLOW/)
  })
})
