import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  escapeHtml,
  isPhoneListSurface,
  renderFormHtml,
  renderListHtml,
} from '../lib/spacePhoneUi.mjs'

const PB = `/v1/p/${'ab'.repeat(16)}`

describe('spacePhoneUi', () => {
  it('detects standard list/form leaves for phone UI', () => {
    assert.equal(isPhoneListSurface(['list', 'form'], 'note.note'), true)
    // Custom immersive needs module.json phone declaration — not auto-list.
    assert.equal(isPhoneListSurface(['flowdoc.doc'], 'flowdoc.entry'), false)
    assert.equal(isPhoneListSurface(['flowdoc'], 'flowdoc.entry'), false)
    assert.equal(isPhoneListSurface(['sepzok-settings'], 'sepzok.home'), false)
    assert.equal(isPhoneListSurface(['list'], ''), false)
  })


  it('escapes HTML in list cells and links', () => {
    const html = renderListHtml({
      title: '笔记 <x>',
      actionId: 'note.action_note',
      pageBase: PB,
      columns: [{ name: 'name', title: '标题' }],
      records: [{ id: 'n1', name: '<script>alert(1)</script>' }],
    })
    assert.match(html, /&lt;script&gt;/)
    assert.doesNotMatch(html, /<script>alert/)
    assert.ok(html.includes(`href="${PB}/space-ui/note.action_note/r/n1"`))
    assert.match(html, /笔记 &lt;x&gt;/)
  })

  it('flowdoc.entry list links 阅读 to bridge preview proxy', () => {
    const html = renderListHtml({
      title: '文档',
      actionId: 'flowdoc.action_doc',
      pageBase: PB,
      model: 'flowdoc.entry',
      columns: [{ name: 'name', title: '名称' }],
      records: [
        {
          id: 'e1',
          name: '记花销',
          external_key: 'create-expense-zh-CN',
        },
      ],
    })
    assert.ok(
      html.includes(
        `href="${PB}/flowdoc-bridge/preview?entry=create-expense-zh-CN&tree=staging"`,
      ),
    )
    assert.match(html, />阅读</)
    assert.ok(html.includes(`href="${PB}/space-ui/flowdoc.action_doc/r/e1"`))
  })

  it('renders form with back link to list', () => {
    const html = renderFormHtml({
      title: '笔记',
      actionId: 'note.action_note',
      pageBase: PB,
      record: { id: 'n1', name: 'Hello', body: 'World' },
    })
    assert.match(html, /Hello/)
    assert.ok(html.includes(`href="${PB}/space-ui/note.action_note"`))
    assert.equal(escapeHtml('a&b'), 'a&amp;b')
  })

  it('flowdoc.entry form offers 打开文档', () => {
    const html = renderFormHtml({
      title: '文档',
      actionId: 'flowdoc.action_doc',
      pageBase: PB,
      model: 'flowdoc.entry',
      record: {
        id: 'e1',
        name: '记花销',
        external_key: 'create-expense-zh-CN',
      },
    })
    assert.match(html, /打开文档/)
    assert.ok(
      html.includes(
        `href="${PB}/flowdoc-bridge/preview?entry=create-expense-zh-CN&tree=staging"`,
      ),
    )
  })
})
