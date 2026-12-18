import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveFeedbackListTitle } from './feedbackListTitle.ts'

describe('resolveFeedbackListTitle', () => {
  it('prefers pack.title, then session app name, then the first body line', () => {
    assert.equal(
      resolveFeedbackListTitle({
        title: '负压气球',
        sessionAppName: '别的名字',
        message: '卡住了',
      }),
      '负压气球',
    )
    assert.equal(
      resolveFeedbackListTitle({
        sessionAppName: '海报',
        message: '卡住了\n第二行',
      }),
      '海报',
    )
    assert.equal(
      resolveFeedbackListTitle({
        message: '  预览空白  \n后面',
      }),
      '预览空白',
    )
  })

  it('never uses a feedback category as the headline', () => {
    assert.notEqual(
      resolveFeedbackListTitle({
        sessionAppName: '海报',
        message: '遇到问题',
      }),
      '遇到问题',
    )
    assert.equal(
      resolveFeedbackListTitle({
        title: '',
        sessionAppName: '',
        message: '卡住了',
      }),
      '卡住了',
    )
  })
})
