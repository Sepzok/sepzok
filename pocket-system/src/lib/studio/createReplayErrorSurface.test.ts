import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests, t } from '../i18n/runtime.ts'
import {
  isCreateReplayIncompleteTurnNoise,
  isCreateReplayToolErrorNoise,
  shouldSuppressCreateReplayAssistantSummary,
  shouldSuppressCreateReplayErrorToast,
} from './createReplayErrorSurface.ts'
import { setReplayChatFacade } from './replayChatRegistry.ts'
import { errorRepeatMessage } from '../agent/kernel/errorRepeat.ts'

describe('createReplayErrorSurface', () => {
  afterEach(() => {
    setReplayChatFacade(null, false)
  })

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    setReplayChatFacade(
      {
        chatCompletions: async () => ({
          status: 200,
          text: '{"choices":[]}',
        }),
      },
      true,
      { kind: 'app', appId: 'app_1' },
    )
  })

  it('suppresses generic toast for scripted tool gate noise', () => {
    const soft = t('errors.soft.generic')
    assert.equal(
      shouldSuppressCreateReplayErrorToast('非法路径：空路径', soft),
      true,
    )
    assert.equal(
      shouldSuppressCreateReplayErrorToast('rejectKind=empty_path', soft),
      true,
    )
  })

  it('does not suppress generic toast when replay is off', () => {
    setReplayChatFacade(null, false)
    const soft = t('errors.soft.generic')
    assert.equal(
      shouldSuppressCreateReplayErrorToast('非法路径：空路径', soft),
      false,
    )
  })

  it('suppresses incomplete assistant bubble when preview is usable under replay', () => {
    assert.equal(
      shouldSuppressCreateReplayAssistantSummary('这轮尚未完成', {
        endReason: 'incomplete',
        previewUsable: true,
      }),
      true,
    )
    assert.equal(
      shouldSuppressCreateReplayAssistantSummary('本轮已完成', {
        endReason: 'finished',
        previewUsable: true,
      }),
      false,
    )
    assert.equal(
      shouldSuppressCreateReplayAssistantSummary('这轮尚未完成', {
        endReason: 'incomplete',
        previewUsable: false,
      }),
      false,
    )
  })

  it('classifies replay loop stop copy as incomplete noise', () => {
    assert.equal(
      isCreateReplayIncompleteTurnNoise(errorRepeatMessage('zh-CN')),
      true,
    )
    assert.equal(isCreateReplayToolErrorNoise('create-replay: skip write_file'), true)
  })

  it('classifies light-app invoke finish gate copy as replay tool noise', () => {
    assert.equal(
      isCreateReplayToolErrorNoise(
        '本应用计划或已勾要调用已装动作，但应用 JS 里没有 sepzok.capability.invoke。只 set_meta requestedCapabilities 不够。',
      ),
      true,
    )
    const soft = t('errors.soft.generic')
    assert.equal(
      shouldSuppressCreateReplayErrorToast(
        'read_platform_example light-app-action-invoke',
        soft,
      ),
      true,
    )
  })
})