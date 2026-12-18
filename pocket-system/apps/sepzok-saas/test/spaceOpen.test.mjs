import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildSpaceOpenPayload,
  rewriteLoopbackUrlForAdvertise,
  unwrapActionRecord,
  unwrapViewRecord,
} from '../lib/spaceOpen.mjs'

describe('spaceOpen unwrap', () => {
  it('unwraps session-data { action } envelope', () => {
    const action = unwrapActionRecord({
      action: {
        id: 'sepzok.action_phone',
        title: '手机视图',
        view_mode: ['sepzok-phone'],
      },
    })
    assert.equal(action.title, '手机视图')
    assert.deepEqual(action.view_mode, ['sepzok-phone'])
  })

  it('unwraps session-data { view } envelope', () => {
    const view = unwrapViewRecord({
      view: {
        id: 'web_pages.view_ops_cn_webpage',
        arch: { url: 'https://example.com/page-a' },
      },
    })
    assert.equal(view.id, 'web_pages.view_ops_cn_webpage')
    assert.equal(
      /** @type {{ url?: string }} */ (view.arch).url,
      'https://example.com/page-a',
    )
  })

  it('passes through already-flat action objects', () => {
    const action = unwrapActionRecord({
      title: '笔记',
      view_mode: ['list'],
    })
    assert.equal(action.title, '笔记')
  })
})

describe('rewriteLoopbackUrlForAdvertise', () => {
  it('retargets 127.0.0.1 to LAN host and keeps port/path', () => {
    assert.equal(
      rewriteLoopbackUrlForAdvertise(
        'http://127.0.0.1:8069/cr_operation_docs/browse',
        '192.168.1.188',
      ),
      'http://192.168.1.188:8069/cr_operation_docs/browse',
    )
  })

  it('leaves non-loopback URLs unchanged', () => {
    assert.equal(
      rewriteLoopbackUrlForAdvertise('https://example.com/page-a', '192.168.1.188'),
      'https://example.com/page-a',
    )
  })

  it('no-ops without advertise host', () => {
    assert.equal(
      rewriteLoopbackUrlForAdvertise('http://127.0.0.1:8069/x', ''),
      'http://127.0.0.1:8069/x',
    )
  })
})

const PB = `/v1/p/${'ab'.repeat(16)}`

describe('buildSpaceOpenPayload', () => {
  it('builds surface with title and viewMode from unwrapped action', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: '手机视图',
        view_mode: ['sepzok-phone'],
      },
      actionId: 'sepzok.action_phone',
      spaceId: 'space-1',
    })
    assert.equal(out.status, 200)
    assert.equal(out.body.kind, 'surface')
    assert.equal(out.body.title, '手机视图')
    assert.equal(out.body.viewMode, 'sepzok-phone')
  })

  it('with advertise host, sync path prefers LAN rewrite (hubs bind 0.0.0.0)', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: 'Browse',
        view_mode: ['webpage'],
        view_id: 'cedar_operation_docs.view_odoo_browse_webpage',
      },
      actionId: 'cedar_operation_docs.action_odoo_browse',
      spaceId: 'space-1',
      view: {
        arch: { url: 'http://127.0.0.1:8069/cr_operation_docs/browse' },
      },
      advertiseHost: '192.168.1.188',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
    })
    assert.equal(out.status, 200)
    assert.equal(out.body.kind, 'webpage')
    assert.equal(
      out.body.url,
      'http://192.168.1.188:8069/cr_operation_docs/browse',
    )
    assert.equal(out.body.title, 'Browse')
  })

  it('uses resolvedWebpageUrl from LAN probe / proxy picker', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: 'Browse',
        view_mode: ['webpage'],
        view_id: 'v1',
      },
      actionId: 'a1',
      spaceId: 'space-1',
      view: {
        arch: { url: 'http://127.0.0.1:39188/android' },
      },
      advertiseHost: '192.168.1.188',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
      resolvedWebpageUrl:
        `http://192.168.1.188:58598${PB}/loopback-proxy/39188/android`,
    })
    assert.equal(
      out.body.url,
      `http://192.168.1.188:58598${PB}/loopback-proxy/39188/android`,
    )
  })

  it('without advertise host, sync path proxies when phone origin is set', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: 'Browse',
        view_mode: ['webpage'],
        view_id: 'v1',
      },
      actionId: 'a1',
      spaceId: 'space-1',
      view: {
        arch: { url: 'http://127.0.0.1:8069/x' },
      },
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
    })
    assert.equal(
      out.body.url,
      `http://192.168.1.188:58598${PB}/loopback-proxy/8069/x`,
    )
  })

  it('without phone origin, still rewrites loopback host for LAN bind sites', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: 'Browse',
        view_mode: ['webpage'],
        view_id: 'v1',
      },
      actionId: 'a1',
      spaceId: 'space-1',
      view: {
        arch: { url: 'http://127.0.0.1:8069/x' },
      },
      advertiseHost: '192.168.1.188',
    })
    assert.equal(out.body.url, 'http://192.168.1.188:8069/x')
  })

  it('does not treat wrapped envelope as the action fields', () => {
    // Regression: reading the envelope left title=actionId and viewMode=null.
    const wrapped = unwrapActionRecord({
      action: {
        title: '文档',
        view_mode: ['flowdoc.doc'],
      },
    })
    const out = buildSpaceOpenPayload({
      action: wrapped,
      actionId: 'flowdoc.action_doc',
      spaceId: 'space-1',
    })
    assert.equal(out.body.title, '文档')
    assert.equal(out.body.viewMode, 'flowdoc.doc')
    assert.equal(out.body.kind, 'unavailable')
    assert.notEqual(out.body.title, 'flowdoc.action_doc')
  })

  it('routes list/form actions to node phone list URL', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: '笔记',
        view_mode: ['list', 'form', 'webpage'],
        res_model: 'note.note',
      },
      actionId: 'note.action_note',
      spaceId: 'space-1',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
    })
    assert.equal(out.body.kind, 'webpage')
    assert.equal(
      out.body.url,
      `http://192.168.1.188:58598${PB}/space-ui/note.action_note`,
    )
    assert.equal(out.body.viewMode, 'list')
  })

  it('undeclared immersive with model is unavailable no_run_surface (not fake list)', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: '文档',
        view_mode: ['flowdoc.doc'],
        res_model: 'flowdoc.entry',
      },
      actionId: 'flowdoc.action_doc',
      spaceId: 'space-1',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
    })
    assert.equal(out.body.kind, 'unavailable')
    assert.equal(out.body.reason, 'no_run_surface')
  })

  it('keeps sepzok host chrome as surface (phone app handles)', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: '设置',
        view_mode: ['sepzok-settings'],
        res_model: 'sepzok.home',
      },
      actionId: 'sepzok.action_settings',
      spaceId: 'space-1',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
    })
    assert.equal(out.body.kind, 'surface')
    assert.equal(out.body.viewMode, 'sepzok-settings')
  })
})


