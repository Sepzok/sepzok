import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  PROMPT_ACTION_LOGIN,
  hasOpenPrompt,
  studioLoginPromptFields,
} from './transcriptPrompts.ts'
import type { ChatMessage } from '../../types.ts'

describe('studioLoginPromptFields', () => {
  it('builds a setup prompt with login action and no errorDetail', () => {
    const fields = studioLoginPromptFields('登录随造账号后即可生成', '登录')
    assert.equal(fields.kind, 'prompt')
    assert.equal(fields.promptPurpose, 'setup')
    assert.equal(fields.content, '登录随造账号后即可生成')
    assert.deepEqual(fields.actions, [
      { id: PROMPT_ACTION_LOGIN, label: '登录', variant: 'primary' },
    ])
    assert.equal(
      Object.prototype.hasOwnProperty.call(fields, 'errorDetail'),
      false,
    )
    assert.equal(
      Object.prototype.hasOwnProperty.call(fields, 'detail'),
      false,
    )
  })

  it('dedupes open setup prompts', () => {
    const fields = studioLoginPromptFields('body', '登录')
    const open: ChatMessage = {
      id: '1',
      role: 'assistant',
      content: fields.content,
      kind: 'prompt',
      promptPurpose: 'setup',
      actions: fields.actions,
      createdAt: 1,
    }
    assert.equal(hasOpenPrompt([open], 'setup'), true)
    assert.equal(
      hasOpenPrompt([{ ...open, actionTaken: 'login' }], 'setup'),
      false,
    )
  })
})
