import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { helpArticleBodyKeyForPack } from '../help/packBody.ts'
import { getLocale, setLocaleForTests, t } from '../i18n/runtime.ts'
import { buildVoiceChatMessages, type VoiceChatTurn } from './reply.ts'
import {
  buildVoiceChatSystemPrompt,
  VOICE_CHAT_COMPACT_FACT_ARTICLE_IDS,
  VOICE_CHAT_ONDEVICE_HISTORY_TURNS,
  VOICE_CHAT_PRODUCT_NOTE_ARTICLE_IDS,
} from './systemPrompt.ts'

const startLocale = getLocale()
afterEach(() => setLocaleForTests(startLocale))

describe('voice chat system prompt (official)', () => {
  it('carries the shared help notes behind the suggested questions', () => {
    const prompt = buildVoiceChatSystemPrompt()
    for (const id of VOICE_CHAT_PRODUCT_NOTE_ARTICLE_IDS) {
      const body = t(helpArticleBodyKeyForPack(id))
      assert.ok(body && !body.startsWith('help.'), `missing body for ${id}`)
      assert.ok(prompt.includes(body), `prompt lacks ${id}`)
    }
  })

  it('includes style, safety, and product notes on the legacy official prompt builder', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocaleForTests(locale)
      const prompt = buildVoiceChatSystemPrompt()
      for (const key of [
        'voiceChat.systemPrompt',
        'voiceChat.rules.style',
        'voiceChat.rules.safety',
        'voiceChat.productNotes.intro',
      ]) {
        const text = t(key)
        assert.ok(text && text !== key, `${locale} lacks ${key}`)
        assert.ok(prompt.includes(text), `${locale} prompt lacks ${key}`)
      }
    }
  })

  it('never ships raw i18n keys to the model', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocaleForTests(locale)
      for (const tier of ['official', 'ondevice'] as const) {
        assert.doesNotMatch(
          buildVoiceChatSystemPrompt(tier),
          /\b(help|voiceChat)\.[a-zA-Z-]+\.[a-zA-Z.-]+/,
        )
      }
    }
  })
})

describe('voice chat system prompt (on-device)', () => {
  it('stays small enough for a few-hundred-token context', () => {
    // Budget in characters: Chinese packs ~1 token per 1-1.5 chars, English ~4 chars per token.
    const budget = { 'zh-CN': 360, en: 960 } as const
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocaleForTests(locale)
      const size = buildVoiceChatSystemPrompt('ondevice').length
      assert.ok(size <= budget[locale], `${locale} compact prompt is ${size} chars`)
      assert.ok(
        size < buildVoiceChatSystemPrompt('official').length / 2.2,
        `${locale} compact prompt is not much smaller than the full one`,
      )
    }
  })

  it('quotes only interface names that the help bodies also use, in both legal packs', () => {
    const labels = {
      'zh-CN': ['「创建」', '「管理应用」', '「完成」', '设置 → 账号', '设置 → AI'],
      en: ['Create', 'Manage apps', 'Done', 'Settings → Account', 'Settings → AI', 'Recently deleted'],
    } as const
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocaleForTests(locale)
      const facts = t('voiceChat.compact.facts')
      for (const pack of ['zh-cn', 'intl']) {
        const helpText = VOICE_CHAT_COMPACT_FACT_ARTICLE_IDS.map((id) =>
          t(helpArticleBodyKeyForPack(id, pack)),
        ).join('\n')
        for (const label of labels[locale]) {
          assert.ok(facts.includes(label), `${locale} facts lack ${label}`)
          assert.ok(helpText.includes(label), `${locale}/${pack} help lacks ${label}`)
        }
      }
    }
  })
})

describe('buildVoiceChatMessages tiers', () => {
  const turns: VoiceChatTurn[] = Array.from({ length: 10 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `turn ${i}`,
  }))

  it('uses the full prompt and full history on the official route', () => {
    const [system, ...rest] = buildVoiceChatMessages(turns)
    assert.equal(system?.role, 'system')
    assert.equal(system?.content, buildVoiceChatSystemPrompt('official'))
    assert.equal(rest.length, turns.length)
  })

  it('uses the compact prompt and the latest turns only on the on-device route', () => {
    const [system, ...rest] = buildVoiceChatMessages(turns, 'ondevice')
    assert.equal(system?.content, buildVoiceChatSystemPrompt('ondevice'))
    assert.equal(rest.length, VOICE_CHAT_ONDEVICE_HISTORY_TURNS)
    assert.equal(rest.at(-1)?.content, 'turn 9')
  })
})
