import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  collectPhoneActionPolicies,
  filterMenusForPhoneAdvertise,
  hasUndeclaredCustomPhoneMode,
  resolvePhoneOpenKind,
} from '../lib/phoneModulePolicy.mjs'
import { buildSpaceOpenPayload } from '../lib/spaceOpen.mjs'

describe('phoneModulePolicy', () => {
  it('detects undeclared custom immersive modes', () => {
    assert.equal(hasUndeclaredCustomPhoneMode(['flowdoc']), true)
    assert.equal(hasUndeclaredCustomPhoneMode(['list', 'form']), false)
    assert.equal(hasUndeclaredCustomPhoneMode(['sepzok-settings']), false)
  })

  it('collects phone.actions from module manifests', () => {
    const map = collectPhoneActionPolicies([
      {
        phone: {
          actions: {
            'flowdoc.action_console': {
              surface: 'remote',
              slot: 'flowdoc.bridge',
            },
            'flowdoc.action_doc': { surface: 'list' },
          },
        },
      },
    ])
    assert.equal(map.get('flowdoc.action_console')?.surface, 'remote')
    assert.equal(map.get('flowdoc.action_console')?.slot, 'flowdoc.bridge')
    assert.equal(map.get('flowdoc.action_doc')?.surface, 'list')
  })

  it('resolvePhoneOpenKind: undeclared immersive → desktop_only', () => {
    const k = resolvePhoneOpenKind({
      actionId: 'acme.action_x',
      viewModes: ['acme.immersive'],
    })
    assert.equal(k.kind, 'desktop_only')
  })

  it('resolvePhoneOpenKind: remote declaration', () => {
    const k = resolvePhoneOpenKind({
      actionId: 'flowdoc.action_console',
      viewModes: ['flowdoc'],
      phoneActions: new Map([
        [
          'flowdoc.action_console',
          { surface: 'remote', slot: 'flowdoc.bridge' },
        ],
      ]),
    })
    assert.equal(k.kind, 'remote')
    assert.equal(k.slot, 'flowdoc.bridge')
  })
})

const PB = `/v1/p/${'ab'.repeat(16)}`

describe('buildSpaceOpenPayload phone policy', () => {
  const phoneActions = new Map([
    ['flowdoc.action_console', { surface: 'remote', slot: 'flowdoc.bridge' }],
    ['flowdoc.action_doc', { surface: 'list', slot: '' }],
  ])

  it('routes declared remote to kind remote', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: '控制台',
        view_mode: ['flowdoc'],
        res_model: 'flowdoc.entry',
      },
      actionId: 'flowdoc.action_console',
      spaceId: 'space-1',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
      phoneActions,
    })
    assert.equal(out.body.kind, 'remote')
    assert.equal(out.body.slot, 'flowdoc.bridge')
  })

  it('routes declared list immersive to phone list URL', () => {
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
      phoneActions,
    })
    assert.equal(out.body.kind, 'webpage')
    assert.equal(
      out.body.url,
      `http://192.168.1.188:58598${PB}/space-ui/flowdoc.action_doc`,
    )
  })

  it('negative: custom view + model without declaration is not a list URL', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: '假模块',
        view_mode: ['acme.immersive'],
        res_model: 'acme.thing',
      },
      actionId: 'acme.action_x',
      spaceId: 'space-1',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
    })
    assert.equal(out.body.kind, 'unavailable')
    assert.equal(out.body.reason, 'no_run_surface')
    assert.notEqual(out.body.kind, 'webpage')
    assert.equal(out.body.url, undefined)
  })

  it('standard list/form still works without declaration', () => {
    const out = buildSpaceOpenPayload({
      action: {
        title: '笔记',
        view_mode: ['list', 'form'],
        res_model: 'note.note',
      },
      actionId: 'note.action_note',
      spaceId: 'space-1',
      phoneUiOrigin: 'http://192.168.1.188:58598',
      pageBase: PB,
    })
    assert.equal(out.body.kind, 'webpage')
    assert.match(String(out.body.url), /space-ui\/note/)
  })
})

describe('filterMenusForPhoneAdvertise', () => {
  it('keeps node menu tree including former desktop_only leaves; prunes empty folders only', () => {
    const phoneActions = new Map([
      ['sepzok.action_node', { surface: 'desktop_only', slot: '' }],
      ['sepzok.action_desktop', { surface: 'desktop_only', slot: '' }],
      ['sepzok.action_enter_studio', { surface: 'desktop_only', slot: '' }],
      ['sepzok.action_workspace', { surface: 'remote', slot: 'sepzok.workspace' }],
    ])
    const out = filterMenusForPhoneAdvertise(
      [
        { id: 'root', title: '随造', parent: null, actionId: null },
        {
          id: 'node',
          title: '随造节点',
          parent: 'root',
          actionId: 'sepzok.action_node',
        },
        {
          id: 'desk',
          title: '桌面视图',
          parent: 'root',
          actionId: 'sepzok.action_desktop',
        },
        {
          id: 'ws',
          title: '编程工作台',
          parent: 'root',
          actionId: 'sepzok.action_workspace',
        },
        {
          id: 'create',
          title: '创建',
          parent: 'root',
          actionId: null,
        },
        {
          id: 'studio',
          title: '进入创作页',
          parent: 'create',
          actionId: 'sepzok.action_enter_studio',
        },
        {
          id: 'orphan-folder',
          title: '空夹',
          parent: 'root',
          actionId: null,
        },
      ],
      phoneActions,
    )
    const titles = out.map((m) => m.title)
    assert.ok(titles.includes('随造节点'))
    assert.ok(titles.includes('桌面视图'))
    assert.ok(titles.includes('编程工作台'))
    assert.ok(titles.includes('进入创作页'))
    assert.ok(!titles.includes('空夹'))
  })

  it('keeps empty 临时会话 folder (pinned nav parity with desktop)', () => {
    const out = filterMenusForPhoneAdvertise(
      [
        {
          id: 'sv.menu_temp_sessions',
          title: '临时会话',
          parent: null,
          actionId: null,
        },
        {
          id: 'orphan-folder',
          title: '空夹',
          parent: null,
          actionId: null,
        },
      ],
      new Map(),
    )
    const ids = out.map((m) => m.id)
    assert.ok(ids.includes('sv.menu_temp_sessions'))
    assert.ok(!ids.includes('orphan-folder'))
  })
})
