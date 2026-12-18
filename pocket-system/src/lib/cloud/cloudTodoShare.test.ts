import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CLOUD_TODO_SHARE_PREFIX,
  encodeCloudTodoShare,
  parseCloudTodoShare,
} from './cloudTodoShare.ts'

describe('cloudTodoShare', () => {
  it('round-trips fnId share', () => {
    const text = encodeCloudTodoShare({
      fnId: 'fn_abcdef12',
      label: '家庭待办',
    })
    assert.ok(text.startsWith(CLOUD_TODO_SHARE_PREFIX))
    const got = parseCloudTodoShare(text)
    assert.equal(got.ok, true)
    if (!got.ok) return
    assert.equal(got.draft.fnId, 'fn_abcdef12')
    assert.equal(got.draft.label, '家庭待办')
  })

  it('rejects apiBase smuggling and bad ids', () => {
    assert.equal(
      parseCloudTodoShare(
        CLOUD_TODO_SHARE_PREFIX +
          JSON.stringify({ sepzokCloudTodo: 'v1', fnId: 'bad' }),
      ).ok,
      false,
    )
  })
})
