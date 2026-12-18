import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from './aigcLabel.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
import { toPackage } from './exportImport.ts'
import {
  LIST_PREVIEW_MAX_CHARS,
  homeListSubtitle,
  homeListTime,
  isListPreviewBridgeRequest,
  normalizeListPreview,
  resolveListPreviewSet,
  clearListPreviews,
  handlePreviewListPreviewBridgeRequest,
  withListPreview,
} from './listPreview.ts'
import type { PocketApp } from '../types.ts'

function makeApp(partial: Partial<PocketApp> = {}): PocketApp {
  const now = Date.now()
  return {
    id: 'app-1',
    name: '记账',
    description: '记收支、翻月、改分类',
    files: { 'index.html': '<html></html>' },
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: 42,
    role: 'app',
    ...partial,
  }
}

describe('normalizeListPreview', () => {
  it('trims and keeps at', () => {
    const next = normalizeListPreview(
      { text: '  餐食 · -28.00 · 午饭面  ', at: 99 },
      1,
    )
    assert.deepEqual(next, { text: '餐食 · -28.00 · 午饭面', at: 99 })
  })

  it('defaults at and clips long text', () => {
    const next = normalizeListPreview({ text: 'x'.repeat(200) }, 7)
    assert.ok(next)
    assert.equal(next!.text.length, LIST_PREVIEW_MAX_CHARS)
    assert.equal(next!.at, 7)
  })

  it('rejects empty / non-object / html-only payload', () => {
    assert.equal(normalizeListPreview(null), null)
    assert.equal(normalizeListPreview('hi'), null)
    assert.equal(normalizeListPreview({ text: '   ' }), null)
    assert.equal(normalizeListPreview({ html: '<b>账</b>' }), null)
    assert.equal(normalizeListPreview({ text: 12 }), null)
  })

  it('strips markup from text', () => {
    const next = normalizeListPreview({ text: '<b>餐食</b>  -12' }, 1)
    assert.equal(next?.text, '餐食 -12')
  })
})

describe('resolveListPreviewSet', () => {
  it('keeps stored at when text is unchanged and at is omitted', () => {
    const next = resolveListPreviewSet(
      { text: '今日 3/8 杯 · 约 750 ml', at: 88 },
      { text: '今日 3/8 杯 · 约 750 ml' },
      999,
    )
    assert.deepEqual(next, { text: '今日 3/8 杯 · 约 750 ml', at: 88 })
  })

  it('uses caller at even when text is unchanged', () => {
    const next = resolveListPreviewSet(
      { text: '餐食 · -28.00', at: 88 },
      { text: '餐食 · -28.00', at: 12 },
      999,
    )
    assert.deepEqual(next, { text: '餐食 · -28.00', at: 12 })
  })

  it('uses now when text changes and at is omitted', () => {
    const next = resolveListPreviewSet(
      { text: '今日 2/8 杯 · 约 500 ml', at: 88 },
      { text: '今日 3/8 杯 · 约 750 ml' },
      999,
    )
    assert.deepEqual(next, { text: '今日 3/8 杯 · 约 750 ml', at: 999 })
  })
})

describe('withListPreview', () => {
  it('sets and clears without bumping updatedAt', () => {
    const app = makeApp({ updatedAt: 42 })
    const next = withListPreview(app, { text: '最近一笔', at: 9 })
    assert.equal(next.updatedAt, 42)
    assert.deepEqual(next.listPreview, { text: '最近一笔', at: 9 })
    const cleared = withListPreview(next, null)
    assert.equal(cleared.updatedAt, 42)
    assert.equal(cleared.listPreview, undefined)
  })
})

describe('home list display', () => {
  it('prefers live preview text and time', () => {
    const app = makeApp({
      listPreview: { text: '餐食 · -28.00 · 午饭面', at: 88 },
    })
    assert.equal(homeListSubtitle(app, '点开使用'), '餐食 · -28.00 · 午饭面')
    assert.equal(homeListTime(app), 88)
  })

  it('falls back to description / updatedAt', () => {
    const app = makeApp({ description: '记收支', updatedAt: 42 })
    assert.equal(homeListSubtitle(app, '点开使用'), '记收支')
    assert.equal(homeListTime(app), 42)
  })

  it('uses fallback when preview text is empty', () => {
    const app = makeApp({
      description: '',
      listPreview: { text: '   ', at: 1 },
    })
    assert.equal(homeListSubtitle(app, '点开使用'), '点开使用')
  })
})

describe('export excludes listPreview', () => {
  it('toPackage drops the local field', () => {
    const pkg = toPackage(
      makeApp({ listPreview: { text: '不该导出', at: 1 } }),
    )
    assert.equal(
      'listPreview' in pkg.app,
      false,
      'listPreview must stay local-only',
    )
  })
})

describe('clearListPreviews', () => {
  it('is exported as a batch helper', () => {
    assert.equal(typeof clearListPreviews, 'function')
  })
})

describe('handlePreviewListPreviewBridgeRequest', () => {
  it('accepts set without writing an app record', () => {
    const next = handlePreviewListPreviewBridgeRequest({
      source: 'sepzap-list-preview',
      type: 'request',
      id: 1,
      method: 'set',
      params: { text: '试填一行' },
    })
    assert.deepEqual(next, { text: '试填一行', at: (next as { at: number }).at })
    assert.equal(
      handlePreviewListPreviewBridgeRequest({
        source: 'sepzap-list-preview',
        type: 'request',
        id: 2,
        method: 'get',
      }),
      null,
    )
    assert.deepEqual(
      handlePreviewListPreviewBridgeRequest({
        source: 'sepzap-list-preview',
        type: 'request',
        id: 3,
        method: 'clear',
      }),
      { ok: true },
    )
  })
})

describe('isListPreviewBridgeRequest', () => {
  it('accepts set/get/clear requests', () => {
    assert.equal(
      isListPreviewBridgeRequest({
        source: 'sepzap-list-preview',
        type: 'request',
        id: 1,
        method: 'set',
        params: { text: 'a' },
      }),
      true,
    )
    assert.equal(
      isListPreviewBridgeRequest({ source: 'sepzap-remind', type: 'request' }),
      false,
    )
  })
})
