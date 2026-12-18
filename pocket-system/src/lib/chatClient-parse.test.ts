import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { installChannelSlot } from './capability/query.ts'
import {
  agentMaxTokenPlan,
  agentOutputTokenCap,
  extractThinking,
  humanizeHttpError,
  normalizeChatCompletionMessage,
  onDeviceChatContent,
  parseTokenUsage,
  resolveChatTemperature,
  messagesForThinkingMode,
  resolveThinkingField,
  shouldSendToolChoice,
} from './chatClient.ts'

describe('parseTokenUsage', () => {
  it('parses standard usage fields', () => {
    const usage = parseTokenUsage({
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
    })
    assert.deepEqual(usage, {
      promptTokens: 10,
      completionTokens: 20,
      totalTokens: 30,
    })
  })

  it('derives total when missing', () => {
    const usage = parseTokenUsage({
      usage: { prompt_tokens: 3, completion_tokens: 4 },
    })
    assert.deepEqual(usage, {
      promptTokens: 3,
      completionTokens: 4,
      totalTokens: 7,
    })
  })

  it('returns null when usage absent', () => {
    assert.equal(parseTokenUsage({ choices: [] }), null)
    assert.equal(parseTokenUsage(null), null)
  })

  it('keeps completion_ms and marks missing prompt as unknown', () => {
    const usage = parseTokenUsage({
      usage: { completion_tokens: 20, completion_ms: 2000 },
    })
    assert.deepEqual(usage, {
      promptTokens: 0,
      completionTokens: 20,
      totalTokens: 20,
      completionMs: 2000,
      promptUnknown: true,
    })
  })

  it('does not mark prompt unknown when prompt_tokens is present', () => {
    const usage = parseTokenUsage({
      usage: { prompt_tokens: 0, completion_tokens: 4, completion_ms: 400 },
    })
    assert.equal(usage?.promptUnknown, undefined)
    assert.equal(usage?.completionMs, 400)
    assert.equal(usage?.promptTokens, 0)
  })

  it('parses DeepSeek cache hit/miss fields', () => {
    const usage = parseTokenUsage({
      usage: {
        prompt_tokens: 1000,
        completion_tokens: 50,
        total_tokens: 1050,
        prompt_cache_hit_tokens: 900,
        prompt_cache_miss_tokens: 100,
      },
    })
    assert.deepEqual(usage, {
      promptTokens: 1000,
      completionTokens: 50,
      totalTokens: 1050,
      cacheHitTokens: 900,
      cacheMissTokens: 100,
    })
  })

  it('derives cache miss from prompt when only hit present', () => {
    const usage = parseTokenUsage({
      usage: {
        prompt_tokens: 800,
        completion_tokens: 10,
        total_tokens: 810,
        prompt_cache_hit_tokens: 700,
      },
    })
    assert.equal(usage?.cacheHitTokens, 700)
    assert.equal(usage?.cacheMissTokens, 100)
  })
})

describe('extractThinking', () => {
  it('reads reasoning_content first', () => {
    assert.equal(
      extractThinking({
        reasoning_content: '  think  ',
        reasoning: 'other',
        content: 'hi',
      }),
      'think',
    )
  })

  it('falls back to reasoning / thinking', () => {
    assert.equal(extractThinking({ reasoning: 'r1' }), 'r1')
    assert.equal(extractThinking({ thinking: 't1' }), 't1')
  })

  it('returns null when empty', () => {
    assert.equal(extractThinking({ content: 'only' }), null)
    assert.equal(extractThinking({ reasoning_content: '   ' }), null)
  })
})

describe('normalizeChatCompletionMessage', () => {
  it('lifts legacy function_call into tool_calls', () => {
    const msg = normalizeChatCompletionMessage({
      role: 'assistant',
      content: null,
      function_call: {
        name: 'list_files',
        arguments: '{"path":"."}',
      },
    })
    assert.equal(msg.tool_calls?.length, 1)
    assert.equal(msg.tool_calls?.[0]?.function.name, 'list_files')
    assert.equal(msg.tool_calls?.[0]?.function.arguments, '{"path":"."}')
  })

  it('stringifies object arguments', () => {
    const msg = normalizeChatCompletionMessage({
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id: '1',
          type: 'function',
          function: {
            name: 'read_file',
            // DeepSeek / some gateways return parsed objects
            arguments: { path: 'main.js' } as unknown as string,
          },
        },
      ],
    })
    assert.equal(
      msg.tool_calls?.[0]?.function.arguments,
      '{"path":"main.js"}',
    )
  })
})

describe('resolveThinkingField', () => {
  it('maps enabled / disabled explicitly', () => {
    assert.deepEqual(resolveThinkingField('enabled'), { type: 'enabled' })
    assert.deepEqual(resolveThinkingField('disabled'), { type: 'disabled' })
  })

  it('omits field when unset (proxy may default disabled)', () => {
    assert.equal(resolveThinkingField(undefined), undefined)
  })
})

describe('shouldSendToolChoice', () => {
  it('omits tool_choice only when thinking is enabled', () => {
    assert.equal(shouldSendToolChoice('enabled'), false)
    assert.equal(shouldSendToolChoice('disabled'), true)
    assert.equal(shouldSendToolChoice(undefined), true)
  })
})

describe('messagesForThinkingMode', () => {
  it('adds empty reasoning_content on assistant when thinking is on', () => {
    const messages: Array<{
      role: string
      content: string | null
      tool_calls?: unknown[]
      reasoning_content?: string
    }> = [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: null, tool_calls: [] },
    ]
    const out = messagesForThinkingMode(messages, 'enabled')
    assert.equal(out[1]?.reasoning_content, '')
    assert.equal(out[0]?.reasoning_content, undefined)
  })

  it('strips reasoning_content when thinking is off', () => {
    const out = messagesForThinkingMode(
      [
        {
          role: 'assistant',
          content: '',
          reasoning_content: '先前想过',
          tool_calls: [{ id: 'c1' }],
        },
      ],
      'disabled',
    )
    assert.equal(Object.hasOwn(out[0] || {}, 'reasoning_content'), false)
  })
})

describe('resolveChatTemperature', () => {
  it('defaults to 0.2 and keeps an explicit idea temperature', () => {
    assert.equal(resolveChatTemperature(), 0.2)
    assert.equal(resolveChatTemperature(undefined), 0.2)
    assert.equal(resolveChatTemperature(Number.NaN), 0.2)
    assert.equal(resolveChatTemperature(1.25), 1.25)
    const src = readFileSync(new URL('./chatClient.ts', import.meta.url), 'utf8')
    assert.match(src, /temperature:\s*resolveChatTemperature\(options\.temperature\)/)
  })
})

describe('official chat routing fields', () => {
  it('sends a capability field and does not route by effort tier', () => {
    const src = readFileSync(new URL('./chatClient.ts', import.meta.url), 'utf8')
    assert.match(src, /baseBody\.capability = capability/)
    assert.match(src, /hostDialogueModel\(settings\)/)
    assert.match(src, /hostStandardChatModel\(settings\)/)
    assert.doesNotMatch(src, /baseBody\.tier/)
  })
})

describe('agentMaxTokenPlan', () => {
  it('keeps 64K attempts for bring-your-own AI', () => {
    const plan = agentMaxTokenPlan('byok')
    assert.equal(plan.maxTokens, 65536)
    assert.deepEqual(plan.maxTokenAttempts, [65536, 32768, 16384, 8192])
  })

  it('caps official proxy Agent below the 300s HTTP cliff', () => {
    const plan = agentMaxTokenPlan('pocket_proxy')
    assert.equal(plan.maxTokens, 16384)
    assert.deepEqual(plan.maxTokenAttempts, [16384, 8192])
  })

  it('caps on-device Agent to the local context budget', () => {
    const plan = agentMaxTokenPlan('ondevice')
    assert.equal(plan.maxTokens, 768)
    assert.deepEqual(plan.maxTokenAttempts, [768, 512])
  })

  it('raises page on-device cap only when n_ctx is 4096', () => {
    const big = agentMaxTokenPlan('ondevice', { pageOnDevice: true, nCtx: 4096 })
    assert.equal(big.maxTokens, 1536)
    assert.deepEqual(big.maxTokenAttempts, [1536, 768])
    const small = agentMaxTokenPlan('ondevice', { pageOnDevice: true, nCtx: 2048 })
    assert.equal(small.maxTokens, 768)
    assert.deepEqual(small.maxTokenAttempts, [768, 512])
  })

  it('gives MiniCPM on-device a longer HTML write cap', () => {
    const phone = agentMaxTokenPlan('ondevice', { minicpmOnDevice: true, nCtx: 1024 })
    assert.equal(phone.maxTokens, 512)
    assert.deepEqual(phone.maxTokenAttempts, [512, 256])
    const wide = agentMaxTokenPlan('ondevice', { minicpmOnDevice: true, nCtx: 4096 })
    assert.equal(wide.maxTokens, 2048)
    assert.deepEqual(wide.maxTokenAttempts, [2048, 1536])
  })

  it('reads the cap from settings transport', () => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    try {
      assert.equal(agentMaxTokenPlan('pocket_proxy').maxTokens, 16384)
      assert.equal(agentOutputTokenCap({ aiTransport: 'byok' } as never), 65536)
      assert.equal(agentOutputTokenCap({ aiTransport: 'ondevice' } as never), 768)
    } finally {
      installChannelSlot(null)
    }
  })

  it('reports the on-device cap when ai.byok is off', () => {
    installChannelSlot(null)
    assert.equal(agentOutputTokenCap({ aiTransport: 'byok' } as never), 768)
  })
})

describe('onDeviceChatContent', () => {
  it('keeps image_url parts for native vision', () => {
    const parts = [
      { type: 'text', text: '看图' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,xx' } },
    ]
    const out = onDeviceChatContent(parts)
    assert.equal(Array.isArray(out), true)
    assert.equal((out as Array<Record<string, unknown>>)[1]?.type, 'image_url')
  })

  it('flattens text-only parts', () => {
    assert.equal(
      onDeviceChatContent([{ type: 'text', text: 'hi' }]),
      'hi',
    )
  })
})

describe('humanizeHttpError', () => {
  it('maps a content-safety block to the content message, not a generic 400', () => {
    const input = humanizeHttpError(
      400,
      '{"error":"content_blocked","direction":"input","message":"内容可能不符合使用规范，请调整后重试。"}',
    )
    assert.match(input, /使用规范|usage rules/)
    const output = humanizeHttpError(
      400,
      '{"error":"content_blocked","direction":"output","message":"AI 回复因内容安全要求未展示，请换一种问法。"}',
    )
    assert.match(output, /内容安全|content-safety/)
    const rawOutput = humanizeHttpError(
      400,
      '{"error":{"code":"data_inspection_failed","message":"Output text data may contain inappropriate content."}}',
    )
    assert.match(rawOutput, /内容安全|content-safety/)
  })

  it('maps Sepzok session 401 to sign-in, not API Key', () => {
    const msg = humanizeHttpError(
      401,
      '{"error":"unauthorized","message":"会话无效或已过期"}',
    )
    assert.match(msg, /登录已过期|Sign-in expired/)
    assert.doesNotMatch(msg, /API Key/)
  })

  it('keeps BYOK 401 on the API Key path', () => {
    const msg = humanizeHttpError(401, 'Incorrect API key provided')
    assert.match(msg, /API Key/)
  })

  it('maps nginx 503 html to official unavailable, not the raw page', () => {
    const msg = humanizeHttpError(
      503,
      `<html>
<head><title>503 Service Temporarily Unavailable</title></head>
<body>
<center><h1>503 Service Temporarily Unavailable</h1></center>
<hr><center>nginx/1.17.8</center>
</body>
</html>`,
    )
    assert.match(msg, /官方 AI 暂时不可用|Official AI is temporarily unavailable/)
    assert.doesNotMatch(msg, /<html|nginx/i)
  })

  it('keeps a JSON 503 quota body on the upstream-quota path', () => {
    const msg = humanizeHttpError(
      503,
      '{"error":"official_ai_upstream_quota","message":"官方 AI 暂时不可用，并非当前账号已用完。"}',
    )
    assert.match(msg, /你的点数未受影响|your credits are not affected/)
  })
})
