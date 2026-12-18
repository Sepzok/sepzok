import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { createByokProvider, DEFAULT_BYOK_PROVIDER_ID } from '../llm/aiProviders.ts'
import type { ChatToolDef } from '../chatClient.ts'
import { completeForCreateSession } from './createSessionCompletions.ts'
import {
  installProductRemixReplayForApp,
  loadPromoReplayFixture,
  uninstallCreateReplay,
} from './createReplay.ts'
import { pickCreateReplayToolPhase } from './createReplayPhases.ts'
import { wrapCreateFillIterateAgentPrompt } from './createNoteQueue.ts'

const promoHere = dirname(fileURLToPath(import.meta.url))
import {
  assertPromoReplayUsage,
  sumPromoTurns,
  type PromoTurnRecord,
} from './promoReplayCapture.ts'

function turn(extra: Partial<PromoTurnRecord> = {}): PromoTurnRecord {
  return {
    elapsedMs: 10,
    model: 'deepseek-flash',
    finishReason: 'tool_calls',
    user: '组间休息一分半',
    promptTokens: 3,
    completionTokens: 2,
    totalTokens: 5,
    cacheHitTokens: 1,
    cacheHitReported: true,
    cacheMissTokens: 2,
    cacheMissReported: true,
    completionMs: 9,
    completionMsReported: true,
    toolCalls: [{ name: 'update_create_plan', arguments: '{"items":[]}' }],
    content: null,
    ...extra,
  }
}

afterEach(() => {
  uninstallCreateReplay()
  setLocaleForTests('zh-CN')
})

describe(
  'promo replay usage',
  { concurrency: false },
  () => {
  it('wraps promo-s1-rest follow-up edits into fillIterate after plan is exhausted', async () => {
    uninstallCreateReplay()
    const finallySrc = readFileSync(
      join(promoHere, '../../views/studio/agentRun/runStudioAgentRunFinally.ts'),
      'utf8',
    )
    assert.match(finallySrc, /pickCreateReplayToolPhase/)
    assert.match(finallySrc, /wrapCreateFillIterateAgentPrompt/)
    assert.match(finallySrc, /confirmCreatePlanAfterReplay/)
    assert.match(finallySrc, /replayToolPhaseNeedsHostMakeFirst/)
    const loaded = await loadPromoReplayFixture('promo-s1-rest')
    const fixture = installProductRemixReplayForApp(loaded, 'promo-s1-app', 'promo-s1-rest')
    const edit = fixture.promo?.edits?.[0]
    assert.ok(edit)
    assert.equal(pickCreateReplayToolPhase(edit), 'plan')
    const wrapped = wrapCreateFillIterateAgentPrompt(edit!, 'zh-CN')
    assert.equal(pickCreateReplayToolPhase(wrapped), 'fillIterate')
    const provider = createByokProvider({
      apiKey: 'sk-test',
      baseUrl: 'https://api.deepseek.com/v1',
      models: ['deepseek-flash'],
    })
    const settings = {
      baseUrl: provider.baseUrl,
      apiKey: 'sk-test',
      model: 'deepseek-flash',
      aiTransport: 'byok' as const,
      providers: [provider],
      effortBindings: {
        turbo: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
        standard: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
        siege: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
        uncapped: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
      },
    }
    const tools: ChatToolDef[] = [
      { type: 'function', function: { name: 'write_file', description: '', parameters: {} } },
      { type: 'function', function: { name: 'finish', description: '', parameters: {} } },
    ]
    for (let i = 0; i < fixture.plan.completions.length; i += 1) {
      await completeForCreateSession({
        settings,
        createSessionAppId: 'promo-s1-app',
        messages: [{ role: 'user', content: `plan round ${i}` }],
        tools: [
          {
            type: 'function',
            function: { name: 'update_create_plan', description: '', parameters: {} },
          },
        ],
        capability: 'text',
      })
    }
    const layoutRow = await completeForCreateSession({
      settings,
      createSessionAppId: 'promo-s1-app',
      messages: [{ role: 'user', content: edit! }],
      tools,
      capability: 'text',
    })
    const layoutNames = (layoutRow.message.tool_calls || []).map((c) => c.function?.name)
    assert.deepEqual(
      layoutNames,
      fixture.layout.completions[0]?.tools.map((t) => t.name),
    )
    const fillRow = await completeForCreateSession({
      settings,
      createSessionAppId: 'promo-s1-app',
      messages: [{ role: 'user', content: wrapped }],
      tools,
      capability: 'text',
    })
    const fillNames = (fillRow.message.tool_calls || []).map((c) => c.function?.name)
    assert.deepEqual(
      fillNames,
      fixture.fillIterate.completions[0]?.tools.map((t) => t.name),
    )
  })
  it('rejects a turn that omits cache or token fields', () => {
    const base = {
      turns: [turn()],
      totals: sumPromoTurns([turn()]),
      upstream: 'https://api.deepseek.com/v1',
    }
    assert.doesNotThrow(() => assertPromoReplayUsage(base))
    assert.throws(() =>
      assertPromoReplayUsage({
        ...base,
        turns: [turn({ cacheHitReported: false, cacheHitTokens: 0 })],
      }),
    )
    assert.throws(() =>
      assertPromoReplayUsage({
        ...base,
        turns: [turn({ promptTokens: undefined as unknown as number })],
      }),
    )
  })

  it('loads the four recordings and plays them without a network completion', async () => {
    setLocaleForTests('zh-CN')
    const ids = ['promo-s1-rest', 'promo-s2-whack', 'promo-s3-ledger', 'promo-s4-list']
    for (const id of ids) {
      const fixture = await loadPromoReplayFixture(id)
      assert.equal(fixture.promo?.upstream, 'https://api.deepseek.com/v1')
      for (const rel of [`./fixtures/promo/${id}.ts`, `./fixtures/promo/en/${id}.ts`]) {
        const text = readFileSync(new URL(rel, import.meta.url), 'utf8')
        assert.doesNotMatch(text, /sk-[A-Za-z0-9]/)
        assert.doesNotMatch(text, /CLOUD_LLM_API_KEY/)
      }
    }
    const ledger = await loadPromoReplayFixture('promo-s3-ledger')
    assert.ok((ledger.promo?.edits.length ?? 0) >= 3)
    const list = await loadPromoReplayFixture('promo-s4-list')
    const listFiles = JSON.stringify(list)
    assert.match(listFiles, /牛奶/)
    assert.match(listFiles, /12/)

    const loaded = await loadPromoReplayFixture('promo-s1-rest')
    installProductRemixReplayForApp(loaded, 'promo-play-app', 'promo-s1-rest')
    const provider = createByokProvider({
      apiKey: 'sk-test',
      baseUrl: 'https://api.deepseek.com/v1',
      models: ['deepseek-flash'],
    })
    const original = globalThis.fetch
    globalThis.fetch = () => {
      throw new Error('replay must not call the network')
    }
    try {
      const result = await completeForCreateSession({
        settings: {
          baseUrl: provider.baseUrl,
          apiKey: 'sk-test',
          model: 'deepseek-flash',
          aiTransport: 'byok',
          providers: [provider],
          effortBindings: {
            turbo: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
            standard: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
            siege: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
            uncapped: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId: 'deepseek-flash' },
          },
        },
        createSessionAppId: 'promo-play-app',
        messages: [{ role: 'user', content: '组间休息一分半，到点震一下，最后十秒报数' }],
        tools: [
          {
            type: 'function',
            function: {
              name: 'update_create_plan',
              description: '写计划',
              parameters: {},
            },
          },
        ],
        capability: 'text',
      })
      assert.ok(result.message.tool_calls?.length)
    } finally {
      globalThis.fetch = original
      uninstallCreateReplay()
    }
    setLocaleForTests('zh-CN')
    await assert.rejects(loadPromoReplayFixture('expense-v1'), /未找到做同款记录/)
  })
  },
)
