import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { TRANSLATE_MAX_TOKENS } from './prompt.ts'
import { buildTranslateOnlineBody } from './online.ts'
import type { ApiSettings } from '../../types.ts'

describe('buildTranslateOnlineBody', () => {
  it('sends the dialogue model on the official proxy, not the plus-page Studio model', () => {
    const body = buildTranslateOnlineBody(
      {
        aiTransport: 'pocket_proxy',
        model: 'plus-page-model',
        effortBindings: {
          standard: { providerId: 'pocket_official', modelId: 'plus-page-model' },
        },
        configSets: {
          local: {
            name: '本地',
            isDefault: true,
            bindings: {
              chat: {
                standard: { providerId: 'pocket_official', modelId: 'dialogue-model' },
              },
            },
          },
        },
      } as unknown as ApiSettings,
      'Translate this',
    )
    assert.equal(body.model, 'dialogue-model')
    assert.equal(body.capability, 'chat')
    assert.equal(body.tier, undefined)
  })

  it('sends the BYOK model name', () => {
    const body = buildTranslateOnlineBody(
      { model: 'test-model' } as ApiSettings,
      'Translate this',
    )
    assert.equal(body.model, 'test-model')
    assert.equal(body.capability, 'chat')
    assert.equal(body.max_tokens, TRANSLATE_MAX_TOKENS)
  })
})
