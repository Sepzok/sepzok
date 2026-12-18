import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  getOfficialHarnessPack,
  OFFICIAL_COMPACT_TOOL_NAMES,
} from './harnessPacks/official.ts'
import { parseStudioHarnessPack } from './harnessPacks/parse.ts'
import { OFFICIAL_HARNESS_IDS } from './harnessPacks/types.ts'
import type { StudioHarnessPack } from './harnessPacks/types.ts'
import type { BudgetMessage } from './contextBudget.ts'
import { estimateChars } from './contextBudget.ts'
import {
  compactIfNeeded,
  CONTEXT_FOLD_RATIO,
  shouldFoldConversation,
} from './compactCheckpoint.ts'
import {
  capMinicpmToolReceipt,
  discloseMinicpmTools,
  fitMinicpmCharBudget,
  hasOpenWriteFile,
  isMinicpmDisclosedTool,
  MINICPM_PRESSURE_RATIO,
  MINICPM_SHORT_CTX_ON,
  MINICPM_TOOL_RECEIPT_MAX_CHARS,
  harnessPlusSwitchKeys,
  pairTrimMinicpmHistory,
  resolveMinicpmShortCtx,
} from './minicpmShortCtx.ts'
import { runToolLoop } from './kernel/runToolLoop.ts'
import {
  createByokProvider,
  DEFAULT_BYOK_PROVIDER_ID,
} from '../llm/aiProviders.ts'
import type { ApiSettings } from '../../types.ts'

const SUITE_SHORT_CTX = {
  ...MINICPM_SHORT_CTX_ON,
  discloseToolsByTurn: false,
} as const

function officialMinicpm(
  shortCtx?: StudioHarnessPack['loop']['shortCtx'],
): StudioHarnessPack {
  return {
    format: 'sepzap-studio-harness',
    version: 1,
    id: OFFICIAL_HARNESS_IDS.suite,
    title: '短页',
    domain: 'app',
    workspace: 'light-app',
    systemPrompt: '只做轻应用。',
    tools: [...OFFICIAL_COMPACT_TOOL_NAMES],
    loop: {
      requirePreview: true,
      salvageChatFiles: false,
      shortCtx: shortCtx ?? { ...SUITE_SHORT_CTX },
    },
  }
}

function communityWithShortCtx() {
  return parseStudioHarnessPack({
    format: 'sepzap-studio-harness',
    version: 1,
    id: 'community.mini',
    title: '短页',
    domain: 'app',
    workspace: 'light-app',
    systemPrompt: '只做轻应用。',
    tools: [
      'list_files',
      'read_file',
      'write_file',
      'edit_file',
      'set_meta',
      'check_preview',
      'ask_user',
      'finish',
    ],
    loop: {
      requirePreview: true,
      shortCtx: { ...MINICPM_SHORT_CTX_ON },
    },
  })
}

function toolPair(id: string, body: string): BudgetMessage[] {
  return [
    {
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id,
          type: 'function',
          function: { name: 'read_file', arguments: '{"path":"a.html"}' },
        },
      ],
    },
    { role: 'tool', tool_call_id: id, content: body },
  ]
}

function fixtureSettings(): ApiSettings {
  const provider = createByokProvider({ apiKey: 'sk-test' })
  const modelId = provider.models[0]?.id || 'deepseek-v4-flash'
  return {
    baseUrl: provider.baseUrl || 'https://api.deepseek.com/v1',
    apiKey: 'sk-test',
    model: modelId,
    aiTransport: 'byok',
    providers: [provider],
    effortBindings: {
      turbo: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId },
      standard: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId },
      siege: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId },
      uncapped: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId },
    },
  }
}

type AgentChatCompletions = typeof import('../chatClient.ts').agentChatCompletions

function scriptedAgentChat(
  message: Awaited<ReturnType<AgentChatCompletions>>['message'],
): ReturnType<AgentChatCompletions> {
  const body: Awaited<ReturnType<AgentChatCompletions>> = {
    message,
    finishReason: 'stop',
    raw: {},
    maxTokensUsed: 16,
    usage: null,
    thinking: null,
  }
  return new Promise<typeof body>((resolve) => {
    resolve(Promise.resolve(body))
  })
}

describe('resolveMinicpmShortCtx', () => {
  it('retired suite and standalone packs are absent', () => {
    assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.suite), undefined)
    assert.equal(
      getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.standalone),
      undefined,
    )
    assert.deepEqual(resolveMinicpmShortCtx(officialMinicpm()), SUITE_SHORT_CTX)
    assert.equal(resolveMinicpmShortCtx(undefined), null)
    assert.deepEqual(
      resolveMinicpmShortCtx({
        id: 'official.minicpm2b',
        loop: { shortCtx: { ...MINICPM_SHORT_CTX_ON } },
      }),
      MINICPM_SHORT_CTX_ON,
    )
  })

  it('returns null for official.app and community packs', () => {
    const app = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!
    assert.equal(resolveMinicpmShortCtx(app), null)
    const community = communityWithShortCtx()
    assert.equal(community.loop.shortCtx, undefined)
    assert.equal(resolveMinicpmShortCtx(community), null)
  })

  it('overlays saved prefs on a suite id only', () => {
    const pack = officialMinicpm()
    const flags = resolveMinicpmShortCtx(pack, {
      discloseToolsByTurn: false,
    })!
    assert.equal(flags.discloseToolsByTurn, false)
    assert.equal(flags.fitBudgetToNctx, true)
    assert.equal(
      resolveMinicpmShortCtx(
        getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app),
        { discloseToolsByTurn: false },
      ),
      null,
    )
  })

  it('lists plus switches only for the suite pack', () => {
    assert.deepEqual(harnessPlusSwitchKeys(OFFICIAL_HARNESS_IDS.suite), [
      'fitBudgetToNctx',
      'capToolReceipts',
      'pairTrimHistory',
      'compactOnPressure',
      'discloseToolsByTurn',
    ])
    assert.deepEqual(
      harnessPlusSwitchKeys('official.minicpm2b'),
      harnessPlusSwitchKeys(OFFICIAL_HARNESS_IDS.suite),
    )
    assert.deepEqual(harnessPlusSwitchKeys(OFFICIAL_HARNESS_IDS.standalone), [])
    assert.deepEqual(harnessPlusSwitchKeys(OFFICIAL_HARNESS_IDS.app), [])
    assert.deepEqual(harnessPlusSwitchKeys('community.mini'), [])
  })

  it('honors each switch independently', () => {
    const pack = officialMinicpm({
      fitBudgetToNctx: false,
      capToolReceipts: true,
      pairTrimHistory: false,
      compactOnPressure: true,
      discloseToolsByTurn: false,
    })
    const flags = resolveMinicpmShortCtx(pack)!
    assert.equal(flags.fitBudgetToNctx, false)
    assert.equal(flags.capToolReceipts, true)
    assert.equal(flags.pairTrimHistory, false)
    assert.equal(flags.compactOnPressure, true)
    assert.equal(flags.discloseToolsByTurn, false)
  })
})

describe('fitMinicpmCharBudget', () => {
  it('uses n_ctx minus reserved output for 1024 and 4096', () => {
    assert.equal(fitMinicpmCharBudget(1024), 480)
    assert.equal(fitMinicpmCharBudget(4096), 2016)
    assert.notEqual(fitMinicpmCharBudget(1024), 2400)
  })

  it('clamps a 512 ctx phone to the 400 floor', () => {
    assert.equal(fitMinicpmCharBudget(512), 400)
  })
})

describe('capMinicpmToolReceipt', () => {
  it('hard-caps tool text at 200 chars', () => {
    const long = '预览'.repeat(200)
    const capped = capMinicpmToolReceipt(long)
    assert.ok(capped.length <= MINICPM_TOOL_RECEIPT_MAX_CHARS)
    assert.ok(capped.endsWith('…'))
    assert.equal(capMinicpmToolReceipt('短'), '短')
  })
})

describe('pairTrimMinicpmHistory', () => {
  it('drops the oldest assistant+tool pair together', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: '做页' },
      ...toolPair('old', 'x'.repeat(400)),
      ...toolPair('new', 'y'.repeat(80)),
    ]
    const trimmed = pairTrimMinicpmHistory(messages, {
      hard: 200,
      keepRecentTurns: 1,
      atPressure: false,
    })
    const ids = trimmed
      .filter((m) => m.role === 'tool')
      .map((m) => (m.role === 'tool' ? m.tool_call_id : ''))
    assert.deepEqual(ids, ['new'])
    assert.ok(
      trimmed.some(
        (m) =>
          m.role === 'assistant' &&
          m.tool_calls?.some((tc) => tc.id === 'new'),
      ),
    )
    assert.equal(
      trimmed.some(
        (m) =>
          m.role === 'assistant' &&
          m.tool_calls?.some((tc) => tc.id === 'old'),
      ),
      false,
    )
  })
})

describe('discloseMinicpmTools', () => {
  it('hides ask_user and finish until preview is ready', () => {
    assert.deepEqual(discloseMinicpmTools(false), [
      'read_file',
      'write_file',
      'set_meta',
      'check_preview',
    ])
    assert.equal(isMinicpmDisclosedTool('ask_user', false), false)
    assert.equal(isMinicpmDisclosedTool('finish', false), false)
    assert.equal(isMinicpmDisclosedTool('write_file', false), true)
    assert.equal(isMinicpmDisclosedTool('ask_user', true), true)
    assert.equal(isMinicpmDisclosedTool('finish', true), true)
  })
})

beforeEach(() => {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'localhost',
  }
})

describe('compactOnPressure fold ratio', () => {
  it('does not fold at 75% with the default 90% ratio', () => {
    const hard = 10_000
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: '做页' },
      ...toolPair('a', 'z'.repeat(4_200)),
      ...toolPair('b', 'z'.repeat(4_200)),
    ]
    const layers = {
      prefix: 'sys'.length,
      summary: 0,
      conversation: estimateChars(messages) - 'sys'.length,
    }
    assert.equal(shouldFoldConversation(layers, hard), false)
    assert.equal(
      shouldFoldConversation(layers, hard, MINICPM_PRESSURE_RATIO),
      true,
    )
    const defaultFold = compactIfNeeded(messages, {
      budget: hard,
      fields: { currentPrompt: '做页' },
    })
    assert.equal(defaultFold.rebuilt, false)
    const pressure = compactIfNeeded(messages, {
      budget: hard,
      foldRatio: MINICPM_PRESSURE_RATIO,
      fields: { currentPrompt: '做页' },
    })
    assert.equal(pressure.rebuilt, true)
    assert.equal(CONTEXT_FOLD_RATIO, 0.9)
  })

  it('skips occupancy fold while a write_file call is still open', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: '做页' },
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'w1',
            type: 'function',
            function: {
              name: 'write_file',
              arguments: `{"path":"index.html","contents":"${'h'.repeat(80)}"}`,
            },
          },
        ],
      },
    ]
    assert.equal(hasOpenWriteFile(messages), true)
    assert.equal(
      hasOpenWriteFile([
        ...messages,
        { role: 'tool', tool_call_id: 'w1', content: '已写入' },
      ]),
      false,
    )
    const skipped = compactIfNeeded(messages, {
      budget: 200,
      foldRatio: MINICPM_PRESSURE_RATIO,
      skipPressureFold: true,
      fields: { currentPrompt: '做页' },
    })
    assert.equal(skipped.rebuilt, false)
  })
})

describe('runToolLoop MiniCPM shortCtx isolation', () => {
  it('fits budget, caps receipts, and hides ask_user before preview', async () => {
    const pack = officialMinicpm({ ...MINICPM_SHORT_CTX_ON })
    const requests: Array<{ tools: string[]; messages: Array<{ role?: string; content?: unknown }> }> =
      []
    const result = await runToolLoop({
      settings: fixtureSettings(),
      userPrompt: '写独立页',
      history: [],
      files: {},
      meta: {
        name: 't',
        description: '',
        entry: 'index.html',
        studioMode: 'app',
      },
      policy: {
        pack,
        systemPrompt: pack.systemPrompt,
        workHint: () => '',
        workspaceTag: 'app',
        runEndCheck: false,
        includeGatewayTools: false,
        syncConstraintPack: false,
        onDeviceNCtx: 1024,
        onDeviceRamKnown: true,
        minicpmOnDevice: true,
      },
      chatCompletions: ({ messages, tools }) => {
        requests.push({
          tools: (tools || []).map((row) => row.function.name),
          messages,
        })
        if (requests.length === 1) {
          return scriptedAgentChat({
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'w1',
                type: 'function',
                function: {
                  name: 'write_file',
                  arguments:
                    '{"path":"index.html","contents":"<!doctype html><p>hi</p>"}',
                },
              },
            ],
          })
        }
        return scriptedAgentChat({ role: 'assistant', content: '好了' })
      },
    })
    assert.equal(result.endReason, 'finished')
    assert.ok(requests[0].tools.includes('write_file'))
    assert.equal(requests[0].tools.includes('ask_user'), false)
    assert.equal(requests[0].tools.includes('finish'), false)
    const toolMsg = requests[1]?.messages.find((m) => m.role === 'tool')
    const toolText =
      typeof toolMsg?.content === 'string' ? toolMsg.content : ''
    assert.ok(toolText.length <= MINICPM_TOOL_RECEIPT_MAX_CHARS + 80)
  })

  it('keeps ask_user when discloseToolsByTurn is off', async () => {
    const pack = officialMinicpm({
      ...MINICPM_SHORT_CTX_ON,
      discloseToolsByTurn: false,
    })
    const requests: string[][] = []
    await runToolLoop({
      settings: fixtureSettings(),
      userPrompt: '写独立页',
      history: [],
      files: { 'index.html': '<p></p>' },
      meta: {
        name: 't',
        description: '',
        entry: 'index.html',
        studioMode: 'app',
      },
      policy: {
        pack,
        systemPrompt: pack.systemPrompt,
        workHint: () => '',
        workspaceTag: 'app',
        runEndCheck: false,
        includeGatewayTools: false,
        syncConstraintPack: false,
      },
      chatCompletions: ({ tools }) => {
        requests.push((tools || []).map((row) => row.function.name))
        return scriptedAgentChat({ role: 'assistant', content: '好了' })
      },
    })
    assert.ok(requests[0].includes('ask_user'))
    assert.ok(requests[0].includes('finish'))
  })
})
