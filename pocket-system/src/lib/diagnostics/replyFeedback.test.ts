import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  REPLY_FEEDBACK_QUOTE_MAX,
  buildReplyDislikePrefill,
  buildReplyReportPrefill,
  questionBefore,
} from './replyFeedback.ts'
import {
  USER_FEEDBACK_REPORT_CATEGORIES,
  buildUserFeedbackPack,
  isUserFeedbackCategory,
  isUserFeedbackPackCategory,
} from './userFeedback.ts'

setLocaleForTests('zh-CN')

describe('reply feedback prefill', () => {
  it('不满意 goes to 遇到问题 with the question and the reply text', () => {
    const p = buildReplyDislikePrefill({ reply: '这是回复', question: '怎么创建轻应用' })
    assert.equal(p.category, 'problem')
    assert.equal(p.chipCategories, undefined)
    assert.match(p.message, /^【不满意的回复】/)
    assert.match(p.message, /我的问题：怎么创建轻应用/)
    assert.match(p.message, /回复：这是回复$/)
  })

  it('举报 never falls back to 遇到问题 and offers only report categories', () => {
    const p = buildReplyReportPrefill({ reply: '这是回复' })
    assert.notEqual(p.category, 'problem')
    assert.equal(p.category, 'generation')
    assert.deepEqual([...(p.chipCategories ?? [])], [...USER_FEEDBACK_REPORT_CATEGORIES])
    assert.match(p.message, /^【举报的回复】/)
    assert.equal(p.notice, '我们会在 7 个工作日内处理举报。')
  })

  it('shows the handling time only on reports, not on 不满意', () => {
    assert.equal(buildReplyDislikePrefill({ reply: 'r' }).notice, undefined)
  })

  it('omits the question line when the caller has none', () => {
    const p = buildReplyReportPrefill({ reply: '只有回复' })
    assert.doesNotMatch(p.message, /我的问题/)
    assert.match(p.message, /回复：只有回复/)
  })

  it('clips a long reply so the prefill fits the form limit', () => {
    const long = 'x'.repeat(REPLY_FEEDBACK_QUOTE_MAX + 50)
    const p = buildReplyDislikePrefill({ reply: long })
    const quoted = p.message.split('回复：')[1] ?? ''
    assert.equal(quoted.length, REPLY_FEEDBACK_QUOTE_MAX + 1)
    assert.ok(quoted.endsWith('…'))
  })
})

describe('questionBefore', () => {
  const turns = [
    { role: 'user', content: '第一问' },
    { role: 'assistant', content: '第一答' },
    { role: 'status', content: '状态' },
    { role: 'user', content: '第二问' },
    { role: 'assistant', content: '第二答' },
  ]

  it('returns the nearest user turn before the reply', () => {
    assert.equal(questionBefore(turns, 4), '第二问')
    assert.equal(questionBefore(turns, 1), '第一问')
  })

  it('returns empty when no user turn precedes the index', () => {
    assert.equal(questionBefore(turns, 0), '')
    assert.equal(questionBefore([{ role: 'assistant', content: 'hi' }], 1), '')
  })
})

describe('reply feedback open opts', () => {
  it('threads appId into the feedback host', () => {
    const src = readFileSync(new URL('./replyFeedback.ts', import.meta.url), 'utf8')
    assert.match(src, /appId: input\.appId/)
    assert.match(src, /appId\?: string/)
  })
})

describe('report categories reach the pack unchanged', () => {
  it('keeps report categories in the pack instead of coercing to other', () => {
    assert.equal(isUserFeedbackCategory('illegal'), false)
    assert.equal(isUserFeedbackPackCategory('illegal'), true)
    assert.equal(isUserFeedbackPackCategory('bug'), false)
    const pack = buildUserFeedbackPack({
      category: 'illegal',
      message: '举报正文',
      source: 'session',
    })
    assert.equal(pack.category, 'illegal')
  })
})
