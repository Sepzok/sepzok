import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  FEEDBACK_LIST_PAGE_SIZE,
  clampFeedbackListPage,
  feedbackListPageCount,
  sliceFeedbackListPage,
} from './paginateFeedbackList.ts'

describe('paginateFeedbackList', () => {
  it('counts pages of ten and clamps past the last page', () => {
    assert.equal(FEEDBACK_LIST_PAGE_SIZE, 10)
    assert.equal(feedbackListPageCount(0), 1)
    assert.equal(feedbackListPageCount(10), 1)
    assert.equal(feedbackListPageCount(11), 2)
    assert.equal(clampFeedbackListPage(0, 25), 1)
    assert.equal(clampFeedbackListPage(9, 25), 3)
    assert.deepEqual(
      sliceFeedbackListPage(['a', 'b', 'c'], 2, 2),
      ['c'],
    )
    assert.deepEqual(
      sliceFeedbackListPage(['a', 'b', 'c'], 8, 2),
      ['c'],
    )
  })
})
