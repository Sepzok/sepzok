import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseTranslateInput, translateText } from './facade.ts'

describe('translate facade', () => {
  it('parses auto direction from the source text', () => {
    assert.deepEqual(parseTranslateInput({ text: '今天天气真好' }), {
      text: '今天天气真好',
      from: 'zh',
      to: 'en',
    })
    assert.deepEqual(parseTranslateInput({ text: 'Hello there', from: 'en' }), {
      text: 'Hello there',
      from: 'en',
      to: 'zh',
    })
  })

  it('opens unique offline without calling online', async () => {
    let online = 0
    const result = await translateText(
      { text: '帮我把灯关了。' },
      {
        route: () => ({ kind: 'offline' }),
        offline: async () => 'Please turn off the lights.',
        online: async () => {
          online += 1
          return 'nope'
        },
      },
    )
    assert.equal(online, 0)
    assert.deepEqual(result, { text: 'Please turn off the lights.' })
  })

  it('rejects empty, overlong, and same-language input', () => {
    assert.throws(() => parseTranslateInput({ text: '  ' }), /请先输入|Enter the text/)
    assert.throws(
      () => parseTranslateInput({ text: '字'.repeat(401) }),
      /太长|too long/,
    )
    assert.throws(
      () => parseTranslateInput({ text: '今天', from: 'zh', to: 'zh' }),
      /只支持中文和英文|Only Chinese/,
    )
    assert.throws(
      () => parseTranslateInput({ text: 'hello', from: 'en', to: 'ja' }),
      /只支持中文和英文|Only Chinese/,
    )
  })

  it('wraps engine failures into one failed line', async () => {
    await assert.rejects(
      () =>
        translateText(
          { text: '今天天气真好' },
          {
            route: () => ({ kind: 'online' }),
            online: async () => {
              throw new Error('无法连接 Sepzok LLM 代理 https://example.com')
            },
          },
        ),
      /翻译失败|Translation failed/,
    )
  })

  it('throws one unavailable line when the route is none', async () => {
    await assert.rejects(
      () =>
        translateText(
          { text: '今天天气真好' },
          { route: () => ({ kind: 'none' }) },
        ),
      /现在不能翻译|can't translate|cannot translate|translation is unavailable/i,
    )
  })
})
