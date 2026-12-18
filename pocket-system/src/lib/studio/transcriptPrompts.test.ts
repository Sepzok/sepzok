import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../../types.ts'
import {
  PROMPT_ACTION_GOT_IT,
  PROMPT_ACTION_PIN_ADD,
  PROMPT_ACTION_PIN_LATER,
  firstSuccessNextStepPromptFields,
  firstSuccessPinPromptFields,
  PROMPT_ACTION_PACK_APK,
  hasOpenPrompt,
  hasPrompt,
  latestOpenPrompt,
  latestOpenPromptFor,
} from './transcriptPrompts.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> & Partial<ChatMessage>,
): ChatMessage {
  return { createdAt: 1, ...partial }
}

describe('transcriptPrompts', () => {
  it('builds a pin prompt with add and later actions', () => {
    const fields = firstSuccessPinPromptFields(
      '要把「设备信息」放到主屏幕吗？',
      '添加到主屏幕',
      '以后再说',
    )
    assert.equal(fields.kind, 'prompt')
    assert.equal(fields.promptPurpose, 'pin')
    assert.deepEqual(
      fields.actions.map((a) => a.id),
      [PROMPT_ACTION_PIN_ADD, PROMPT_ACTION_PIN_LATER],
    )
    assert.equal(fields.actions[0]?.variant, 'primary')
    const next = firstSuccessNextStepPromptFields({
      body: '「单位转换器」可以用了。要放到主屏幕，或装成独立应用吗？',
      addLabel: '添加到主屏幕',
      packLabel: '安装为独立应用',
      laterLabel: '以后再说',
    })
    assert.deepEqual(
      next.actions.map((a) => a.id),
      [PROMPT_ACTION_PIN_ADD, PROMPT_ACTION_PACK_APK, PROMPT_ACTION_PIN_LATER],
    )
  })

  it('treats unanswered prompt rows as open and taken rows as closed', () => {
    const open = msg({
      id: 'p1',
      role: 'assistant',
      content: '做好了。',
      kind: 'prompt',
      promptPurpose: 'tip',
    })
    const taken = { ...open, id: 'p2', actionTaken: PROMPT_ACTION_GOT_IT }
    const pin = msg({
      id: 'p3',
      role: 'assistant',
      content: '放到主屏幕？',
      kind: 'prompt',
      promptPurpose: 'pin',
    })
    assert.equal(hasOpenPrompt([open, pin], 'tip'), true)
    assert.equal(hasOpenPrompt([taken, pin], 'tip'), false)
    assert.equal(hasOpenPrompt([taken], 'pin'), false)
    assert.equal(hasOpenPrompt([pin], 'pin'), true)
    assert.equal(hasPrompt([taken], 'tip'), true)
    assert.equal(hasPrompt([pin], 'tip'), false)
    const withActions = {
      ...open,
      actions: [{ id: PROMPT_ACTION_GOT_IT, label: '知道了', variant: 'ghost' as const }],
    }
    const later = {
      ...pin,
      id: 'p4',
      actions: [
        { id: PROMPT_ACTION_PIN_LATER, label: '以后再说', variant: 'ghost' as const },
      ],
    }
    assert.equal(latestOpenPrompt([withActions, later])?.id, 'p4')
    assert.equal(latestOpenPrompt([{ ...later, actionTaken: PROMPT_ACTION_PIN_LATER }]), null)
    assert.equal(latestOpenPrompt([open]), null)
    assert.equal(latestOpenPromptFor([withActions, later], 'pin')?.id, 'p4')
    assert.equal(latestOpenPromptFor([withActions, later], 'tip')?.id, 'p1')
    assert.equal(
      latestOpenPromptFor([{ ...later, actionTaken: PROMPT_ACTION_PIN_LATER }], 'pin'),
      null,
    )
  })
})
