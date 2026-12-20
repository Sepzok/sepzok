import { readStudioViewSource } from '../../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  createByokProvider,
  DEFAULT_BYOK_PROVIDER_ID,
} from '../../llm/aiProviders.ts'
import type { ApiSettings } from '../../../types.ts'
import { setPreviewCheckRunner } from '../previewCheck.ts'
import type { StudioHarnessPack } from '../harnessPacks/types.ts'
import type { AgentEvent } from './types.ts'
import {
  absorbFlagsAllOff,
  absorbFlagsAllOn,
  installAbsorbFlagsForTests,
} from './absorbFlags.ts'
import { setLocaleForTests } from '../../i18n/runtime.ts'
import { agentChatCompletions } from '../../chatClient.ts'
import { runToolLoop } from './runToolLoop.ts'

const here = dirname(fileURLToPath(import.meta.url))
const loopSrc = readFileSync(join(here, 'runToolLoop.ts'), 'utf8')
const panelSrc = readFileSync(
  join(here, '../../../components/DeveloperSettingsPanel.tsx'),
  'utf8',
)
const zhSettings = readFileSync(
  join(here, '../../i18n/locales/zh-CN/settings.ts'),
  'utf8',
)
const enSettings = readFileSync(
  join(here, '../../i18n/locales/en/settings.ts'),
  'utf8',
)
const nativeSrc = readFileSync(join(here, '../../studioAgentNative.ts'), 'utf8')
const coreSrc = readFileSync(
  join(
    here,
    '../../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt',
  ),
  'utf8',
)

beforeEach(() => {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'localhost',
  }
})

afterEach(() => {
  installAbsorbFlagsForTests(null)
  setPreviewCheckRunner(null)
})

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

function pack(
  tools: StudioHarnessPack['tools'],
  extra?: { enableThinking?: boolean; skipEndCheck?: boolean },
): StudioHarnessPack {
  return {
    format: 'sepzap-studio-harness',
    version: 1,
    id: 'official.app',
    title: 'fixture',
    domain: 'app',
    workspace: 'light-app',
    systemPrompt: 'sys',
    tools,
    loop: {
      maxTurns: 8,
      contextCharBudget: 8000,
      requirePreview: false,
      requireTests: 'never',
      skipEndCheck: extra?.skipEndCheck !== false,
      ...(extra?.enableThinking != null ? { enableThinking: extra.enableThinking } : {}),
    },
  }
}

function scriptedChat(
  turns: Array<{
    content?: string
    thinking?: string | null
    tool_calls?: Array<{
      id: string
      name: string
      arguments: string
    }>
  }>,
) {
  let index = 0
  const chats: Array<
    Array<{ role?: string; content?: unknown; reasoning_content?: string }>
  > = []
  return {
    chats,
    chat: async ({
      messages,
      onContent,
    }: {
      messages: Array<{ role?: string; content?: unknown; reasoning_content?: string }>
      onContent?: (text: string) => void
    }) => {
      chats.push(messages)
      const turn = turns[index]
      if (!turn) throw new Error('no more scripted turns')
      index += 1
      if (turn.content) onContent?.(turn.content)
      return {
        message: {
          role: 'assistant' as const,
          content: turn.content || null,
          tool_calls: turn.tool_calls?.map((call) => ({
            id: call.id,
            type: 'function' as const,
            function: { name: call.name, arguments: call.arguments },
          })),
        },
        finishReason: 'stop' as const,
        raw: {},
        maxTokensUsed: 16,
        usage: null,
        thinking: turn.thinking ?? null,
      }
    },
  }
}

async function runAbsorbLoop(opts: {
  tools: StudioHarnessPack['tools']
  files?: Record<string, string>
  turns: Parameters<typeof scriptedChat>[0]
  onEvent?: (event: AgentEvent) => void
  enableThinking?: boolean
  skipEndCheck?: boolean
  runEndCheck?: boolean
  createPlan?: import('../../studio/createPlan.ts').CreatePlan | null
}) {
  const scripted = scriptedChat(opts.turns)
  const result = await runToolLoop({
    settings: fixtureSettings(),
    userPrompt: 'go',
    history: [],
    files: { ...(opts.files || {}) },
    meta: {
      name: 't',
      description: '',
      entry: 'index.html',
      studioMode: 'app',
      ...(opts.createPlan ? { createPlan: opts.createPlan } : {}),
    },
    onEvent: opts.onEvent,
    policy: {
      pack: pack(opts.tools, {
        enableThinking: opts.enableThinking,
        skipEndCheck: opts.skipEndCheck,
      }),
      systemPrompt: 'sys',
      workHint: () => '',
      workspaceTag: 'app',
      runEndCheck: opts.runEndCheck === true,
      retryNoToolTextOnce: false,
      includeGatewayTools: false,
      syncConstraintPack: false,
    },
    chatCompletions: scripted.chat as unknown as typeof agentChatCompletions,
  })
  return { result, scripted }
}

describe('runToolLoop schedule hook', () => {
  it('does not clone the whole workspace or mutate frozen tools mid-loop', () => {
    assert.doesNotMatch(loopSrc, /\{\s*\.\.\.workspace\.files\s*\}/)
    assert.doesNotMatch(loopSrc, /tools\s*=\s*\[\s*\.\.\.tools/)
    assert.match(loopSrc, /const tools =/)
    assert.match(loopSrc, /planToolGroups/)
    assert.match(loopSrc, /toolDirtyPatch/)
    const gatewayInject = loopSrc.indexOf('GATEWAY_AGENT_TOOLS')
    const toolsFreeze = loopSrc.indexOf('const tools =')
    const loopFor = loopSrc.indexOf('for (let turn = 1')
    assert.ok(toolsFreeze > 0 && toolsFreeze < loopFor)
    assert.ok(gatewayInject > 0 && gatewayInject < loopFor)
    assert.doesNotMatch(loopSrc, /tool\.function\.name === 'check_preview'/)
    assert.doesNotMatch(loopSrc, /job_list/)
    assert.doesNotMatch(loopSrc, /structuredClone\(\s*workspace\.files/)
    assert.doesNotMatch(loopSrc, /list_agents/)
    assert.match(
      loopSrc,
      /maxParallelToolCalls:\s*absorb\.parallel\s*\?[\s\S]*DEFAULT_MAX_PARALLEL_TOOL_CALLS[\s\S]*:\s*1/,
    )
    assert.match(loopSrc, /if \(absorb\.jobs && isBackgroundJobTool/)
    assert.match(loopSrc, /absorb\.explore\s*\?/)
    assert.doesNotMatch(loopSrc, /if \(absorb\.jobs \|\| isBackgroundJobTool/)
    assert.doesNotMatch(loopSrc, /WORKSPACE_MUTATING_TOOLS\.has\(call\.name\)/)
    assert.match(loopSrc, /workspaceMutated:\s*workspace\.mutatedThisRun/)
    assert.match(loopSrc, /mutated:\s*workspace\.mutatedThisRun/)
    assert.match(nativeSrc, /dirtyPathsMutateApp\(ev\.dirtyPaths\)/)
    assert.match(loopSrc, /let planTouchedThisTurn = false/)
    assert.match(
      loopSrc,
      /waitingForCreatePlanConfirm\([\s\S]*?\) &&\s*\(planTouchedThisTurn \|\| workspace\.writeHeldForPlanStart\)/,
    )
    assert.match(loopSrc, /isCreateStartMakeAsk/)
    assert.match(loopSrc, /workspace\.awaitingUser = null/)
    const agentLoopKt = readFileSync(
      join(
        here,
        '../../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentLoopWhile.kt',
      ),
      'utf8',
    )
    assert.match(agentLoopKt, /var planTouchedThisTurn = false/)
    assert.match(
      agentLoopKt,
      /hasUsablePlan\(s\.workspace\) &&\s*\(planTouchedThisTurn \|\| s\.workspace\.writeHeldForPlanStart\)/,
    )
    assert.match(agentLoopKt, /studio\.app\.make/)
    assert.match(agentLoopKt, /awaitingQuestion = null/)
  })

  it('developer copy names what turning on does, not classify tiers', () => {
    const viewSrc = readStudioViewSource()
    assert.doesNotMatch(viewSrc, /settings\.absorb\.\$\{id\}\.toggle/)
    assert.doesNotMatch(viewSrc, /absorbPlusSwitchKeys/)
    assert.match(panelSrc, /settings\.absorb\.\$\{id\}\.toggle/)
    assert.match(panelSrc, /ABSORB_DEV_KEYS/)
    assert.match(panelSrc, /settings\.devCreate\.title/)
    assert.doesNotMatch(panelSrc, /分类档位|并行模式|降低复杂度|保证基础流程/)
    assert.doesNotMatch(zhSettings, /分类档位|降低复杂度|保证基础流程/)
    assert.doesNotMatch(enSettings, /classify tier|lower complexity/)
    assert.match(nativeSrc, /absorb:\s*\{/)
    assert.match(coreSrc, /parseAbsorb/)
    assert.match(coreSrc, /if \(input\.absorbJobs\) StudioAgentJobs/)
    assert.match(coreSrc, /absorb\.explore \|\| it != "explore_readonly"/)
  })

  it('default-off: html/css/js writes are three groups, not one Promise.all', async () => {
    installAbsorbFlagsForTests(absorbFlagsAllOff())
    const types: string[] = []
    const { result } = await runAbsorbLoop({
      tools: ['write_file'],
      turns: [
        {
          tool_calls: [
            {
              id: 'w1',
              name: 'write_file',
              arguments: '{"path":"index.html","contents":"<p>h</p>"}',
            },
            {
              id: 'w2',
              name: 'write_file',
              arguments: '{"path":"styles.css","contents":"p{}"}',
            },
            {
              id: 'w3',
              name: 'write_file',
              arguments: '{"path":"main.js","contents":"void 0"}',
            },
          ],
        },
        { content: 'done' },
      ],
      onEvent: (event) => {
        if (event.type === 'tool_start' || event.type === 'tool_end') {
          types.push(event.type)
        }
      },
    })
    assert.equal(result.endReason, 'finished')
    assert.deepEqual(types, [
      'tool_start',
      'tool_end',
      'tool_start',
      'tool_end',
      'tool_start',
      'tool_end',
    ])
  })

  it('testhook-on: html/css/js writes start together then end', async () => {
    installAbsorbFlagsForTests(absorbFlagsAllOn())
    const types: string[] = []
    const { result } = await runAbsorbLoop({
      tools: ['write_file'],
      turns: [
        {
          tool_calls: [
            {
              id: 'w1',
              name: 'write_file',
              arguments: '{"path":"index.html","contents":"<p>h</p>"}',
            },
            {
              id: 'w2',
              name: 'write_file',
              arguments: '{"path":"styles.css","contents":"p{}"}',
            },
            {
              id: 'w3',
              name: 'write_file',
              arguments: '{"path":"main.js","contents":"void 0"}',
            },
          ],
        },
        { content: 'done' },
      ],
      onEvent: (event) => {
        if (event.type === 'tool_start' || event.type === 'tool_end') {
          types.push(event.type)
        }
      },
    })
    assert.equal(result.endReason, 'finished')
    assert.deepEqual(types, [
      'tool_start',
      'tool_start',
      'tool_start',
      'tool_end',
      'tool_end',
      'tool_end',
    ])
  })

  it('default-off: check_preview tool result is the preview, not a job id', async () => {
    installAbsorbFlagsForTests(absorbFlagsAllOff())
    setPreviewCheckRunner(async () => ({
      ok: true,
      waitMs: 0,
      errors: [],
      consoles: [],
    }))
    const ends: string[] = []
    const { result, scripted } = await runAbsorbLoop({
      tools: ['check_preview'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        {
          tool_calls: [{ id: 'p1', name: 'check_preview', arguments: '{}' }],
        },
        { content: 'done' },
      ],
      onEvent: (event) => {
        if (event.type === 'tool_end' && event.toolName === 'check_preview') {
          ends.push(event.toolResult || '')
        }
      },
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(ends.length, 1)
    assert.match(ends[0] || '', /预览检查通过/)
    assert.doesNotMatch(ends[0] || '', /已开始/)
    const blob = scripted.chats
      .flat()
      .map((row) => (typeof row.content === 'string' ? row.content : ''))
      .join('\n')
    assert.doesNotMatch(blob, /【任务完成/)
    assert.doesNotMatch(blob, /已开始 check_preview/)
  })

  it('testhook-on: check_preview first returns a job id, then injects the result', async () => {
    installAbsorbFlagsForTests(absorbFlagsAllOn())
    setPreviewCheckRunner(async () => ({
      ok: true,
      waitMs: 0,
      errors: [],
      consoles: [],
    }))
    const ends: string[] = []
    const { result, scripted } = await runAbsorbLoop({
      tools: ['check_preview'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        {
          tool_calls: [{ id: 'p1', name: 'check_preview', arguments: '{}' }],
        },
        { content: 'done' },
      ],
      onEvent: (event) => {
        if (event.type === 'tool_end' && event.toolName === 'check_preview') {
          ends.push(event.toolResult || '')
        }
      },
    })
    assert.equal(result.endReason, 'finished')
    assert.ok(ends.some((text) => /已开始/.test(text)))
    const blob = scripted.chats
      .flat()
      .map((row) => (typeof row.content === 'string' ? row.content : ''))
      .join('\n')
    assert.match(blob, /【任务完成/)
  })
})

describe('runToolLoop empty write and login stop', () => {
  beforeEach(() => {
    setLocaleForTests('zh-CN')
  })

  it('reminds after 4 consecutive empty-body writes and continues', async () => {
    const { result, scripted } = await runAbsorbLoop({
      tools: ['write_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        {
          tool_calls: [
            {
              id: 'w1',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', contents: '' }),
            },
            {
              id: 'w2',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', chars: 12 }),
            },
            {
              id: 'w3',
              name: 'write_file',
              arguments: JSON.stringify({
                path: 'a.js',
                _compressed: true,
                _note: '正文已从对话历史压缩，不是文件原文。',
              }),
            },
            {
              id: 'w4',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js' }),
            },
          ],
        },
        {
          tool_calls: [
            { id: 'f1', name: 'finish', arguments: JSON.stringify({ summary: '先停' }) },
          ],
        },
      ],
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(scripted.chats.length, 2)
    const second = scripted.chats[1] || []
    const reminder = second.find(
      (row) =>
        row.role === 'user' &&
        typeof row.content === 'string' &&
        /不要再用同一套缺参|expected keys/.test(row.content),
    )
    assert.ok(reminder)
  })

  it('stops incomplete after 5 consecutive empty-body writes', async () => {
    const { result, scripted } = await runAbsorbLoop({
      tools: ['write_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        {
          tool_calls: [
            {
              id: 'w1',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', contents: '' }),
            },
            {
              id: 'w2',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', chars: 12 }),
            },
            {
              id: 'w3',
              name: 'write_file',
              arguments: JSON.stringify({
                path: 'a.js',
                _compressed: true,
                _note: '正文已从对话历史压缩，不是文件原文。',
              }),
            },
            {
              id: 'w4',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js' }),
            },
            {
              id: 'w5',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'b.js', contents: '' }),
            },
            {
              id: 'w6',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', contents: 'const a = 1\n' }),
            },
          ],
        },
        { content: 'should not run' },
      ],
    })
    assert.equal(result.endReason, 'incomplete')
    assert.equal(scripted.chats.length, 1)
    assert.equal(result.workspace.files['a.js'], undefined)
    assert.match(result.assistantSummary, /连续 5 次|Stopped after 5 writes/)
    assert.doesNotMatch(result.assistantSummary, /连续 3 次|Stopped after 3 writes/)
  })

  it('passes reasoning_content on the next thinking-on request', async () => {
    const { result, scripted } = await runAbsorbLoop({
      tools: ['write_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      enableThinking: true,
      turns: [
        {
          thinking: '先改入口',
          tool_calls: [
            {
              id: 'w1',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', contents: 'const a = 1\n' }),
            },
          ],
        },
        {
          tool_calls: [
            { id: 'f1', name: 'finish', arguments: JSON.stringify({ summary: '好了' }) },
          ],
        },
      ],
    })
    assert.equal(result.endReason, 'finished')
    const assistant = (scripted.chats[1] || []).find((row) => row.role === 'assistant')
    assert.equal(assistant?.reasoning_content, '先改入口')
  })

  it('does not stop when a nonempty syntax failure resets the streak', async () => {
    const { result, scripted } = await runAbsorbLoop({
      tools: ['write_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        {
          tool_calls: [
            {
              id: 'w1',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', contents: '' }),
            },
            {
              id: 'w2',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', contents: 'const x = {\n' }),
            },
            {
              id: 'w3',
              name: 'write_file',
              arguments: JSON.stringify({ path: 'a.js', contents: '' }),
            },
          ],
        },
        {
          tool_calls: [
            { id: 'f1', name: 'finish', arguments: JSON.stringify({ summary: '先停' }) },
          ],
        },
      ],
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(scripted.chats.length, 2)
  })

  it('stops after seven edit_file misses in a row with the same not-found error', async () => {
    const { result, scripted } = await runAbsorbLoop({
      tools: ['read_file', 'edit_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        {
          tool_calls: [
            {
              id: 'r1',
              name: 'read_file',
              arguments: JSON.stringify({ path: 'index.html' }),
            },
            ...[1, 2, 3, 4, 5, 6, 7].map((i) => ({
              id: `e${i}`,
              name: 'edit_file',
              arguments: JSON.stringify({
                path: 'index.html',
                old_string: `zzz${i}`,
                new_string: 'y',
              }),
            })),
          ],
        },
        {
          tool_calls: [
            { id: 'f1', name: 'finish', arguments: JSON.stringify({ summary: '先停' }) },
          ],
        },
      ],
    })
    assert.equal(result.endReason, 'incomplete')
    assert.equal(scripted.chats.length, 1)
    assert.match(result.assistantSummary, /同一处连续失败了 7 次|same error repeated/)
  })

  it('an unknown tool name is rejected with the closest offered tool', async () => {
    const toolEnds: AgentEvent[] = []
    const { result } = await runAbsorbLoop({
      onEvent: (e) => {
        if (e.type === 'tool_end') toolEnds.push(e)
      },
      tools: ['grep_file', 'read_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        {
          tool_calls: [
            {
              id: 'g1',
              name: 'grep',
              arguments: JSON.stringify({ path: 'index.html', query: 'title' }),
            },
          ],
        },
        {
          tool_calls: [
            { id: 'f1', name: 'finish', arguments: JSON.stringify({ summary: '先停' }) },
          ],
        },
      ],
    })
    const grepEnd = toolEnds.find((e) => e.toolName === 'grep')
    assert.ok(grepEnd, 'grep tool_end emitted')
    assert.equal(grepEnd.isError, true)
    assert.equal(grepEnd.toolResult, '未知工具：grep。最接近的工具是 grep_file，请改用它。')
    assert.equal(result.endReason, 'finished')
  })

  it('stops the loop on official login expiry without more tool turns', async () => {
    const { CloudApiError } = await import('../../cloud/commercial-core.ts')
    const events: string[] = []
    const result = await runToolLoop({
      settings: fixtureSettings(),
      userPrompt: 'go',
      history: [],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      meta: { name: 't', description: '', entry: 'index.html', studioMode: 'app' },
      onEvent: (event) => {
        if (event.type === 'error' || event.type === 'status' || event.type === 'done') {
          events.push(event.text || '')
        }
      },
      policy: {
        pack: pack(['write_file', 'finish']),
        systemPrompt: 'sys',
        workHint: () => '',
        workspaceTag: 'app',
        runEndCheck: false,
        retryNoToolTextOnce: false,
        includeGatewayTools: false,
        syncConstraintPack: false,
      },
      chatCompletions: async () => {
        throw new CloudApiError('登录已过期，请在设置里重新登录。', 401, 'unauthorized')
      },
    })
    assert.equal(result.endReason, 'incomplete')
    assert.ok(
      events.some((text) => /登录已过期|Sign-in expired/.test(text)) ||
        /登录已过期|Sign-in expired/.test(result.assistantSummary || ''),
    )
    assert.doesNotMatch(events.join('\n'), /write_file/)
  })
})

describe('runToolLoop same-error repeat', () => {
  beforeEach(() => {
    setLocaleForTests('zh-CN')
  })

  function installShiftingPreviewFail(message = 'foo is not defined') {
    let n = 0
    setPreviewCheckRunner(async () => {
      n += 1
      return {
        ok: false,
        waitMs: 400 + n,
        errors: [
          {
            type: 'error' as const,
            message,
            source: 'about:srcdoc',
            lineno: 10 * n,
            colno: n,
            stack: `ReferenceError: ${message}\n    at run (about:srcdoc:${10 * n}:${n})`,
          },
        ],
        consoles: [],
      }
    })
  }

  it('stops incomplete after 7 identical preview errors in a row despite shifting srcdoc lines', async () => {
    installShiftingPreviewFail()
    const check = (i: number) => ({
      tool_calls: [{ id: `p${i}`, name: 'check_preview', arguments: '{}' }],
    })
    const { result, scripted } = await runAbsorbLoop({
      tools: ['check_preview', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [...[1, 2, 3, 4, 5, 6, 7].map(check), { content: 'should not run' }],
    })
    assert.equal(result.endReason, 'incomplete')
    assert.equal(scripted.chats.length, 7)
    assert.match(result.assistantSummary, /同一处连续失败了 7 次|same error repeated/)
  })

  it('a successful write between identical preview errors resets the count', async () => {
    installShiftingPreviewFail()
    const { result, scripted } = await runAbsorbLoop({
      tools: ['check_preview', 'write_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        {
          tool_calls: [1, 2, 3, 4, 5, 6, 7].flatMap((i) => [
            { id: `p${i}`, name: 'check_preview', arguments: '{}' },
            {
              id: `w${i}`,
              name: 'write_file',
              arguments: JSON.stringify({ path: 'main.js', contents: `const a = ${i}\n` }),
            },
          ]),
        },
        { content: 'stop here' },
      ],
    })
    assert.equal(scripted.chats.length, 2)
    assert.doesNotMatch(result.assistantSummary, /同一处连续失败|same error repeated/)
  })

  it('does not stop when the third preview error is a different message', async () => {
    let n = 0
    setPreviewCheckRunner(async () => {
      n += 1
      const message = n === 3 ? 'bar is not defined' : 'foo is not defined'
      return {
        ok: false,
        waitMs: 500,
        errors: [{ type: 'error' as const, message }],
        consoles: [],
      }
    })
    const { result, scripted } = await runAbsorbLoop({
      tools: ['check_preview', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        { tool_calls: [{ id: 'p1', name: 'check_preview', arguments: '{}' }] },
        { tool_calls: [{ id: 'p2', name: 'check_preview', arguments: '{}' }] },
        { tool_calls: [{ id: 'p3', name: 'check_preview', arguments: '{}' }] },
        {
          tool_calls: [
            { id: 'f1', name: 'finish', arguments: JSON.stringify({ summary: '先停' }) },
          ],
        },
      ],
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(scripted.chats.length, 4)
  })

  it('resets the preview fingerprint after a passing check', async () => {
    let n = 0
    setPreviewCheckRunner(async () => {
      n += 1
      if (n === 2) {
        return { ok: true, waitMs: 500, errors: [], consoles: [] }
      }
      return {
        ok: false,
        waitMs: 500,
        errors: [{ type: 'error' as const, message: 'foo is not defined' }],
        consoles: [],
      }
    })
    const { result, scripted } = await runAbsorbLoop({
      tools: ['check_preview', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        { tool_calls: [{ id: 'p1', name: 'check_preview', arguments: '{}' }] },
        { tool_calls: [{ id: 'p2', name: 'check_preview', arguments: '{}' }] },
        { tool_calls: [{ id: 'p3', name: 'check_preview', arguments: '{}' }] },
        { tool_calls: [{ id: 'p4', name: 'check_preview', arguments: '{}' }] },
        {
          tool_calls: [
            { id: 'f1', name: 'finish', arguments: JSON.stringify({ summary: '先停' }) },
          ],
        },
      ],
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(scripted.chats.length, 5)
  })

  it('does not treat a finished plan as an incomplete execution round', async () => {
    const { EMPTY_STARTER_ATTR } = await import('../../studio/emptyStarter.ts')
    const { result, scripted } = await runAbsorbLoop({
      tools: ['update_create_plan', 'write_file', 'finish'],
      files: {
        'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>呼吸节奏</h1><p>hint</p></main>`,
      },
      skipEndCheck: false,
      runEndCheck: true,
      turns: [
        {
          tool_calls: [
            {
              id: 'p1',
              name: 'update_create_plan',
              arguments: JSON.stringify({
                name: '呼吸节奏',
                icon: { id: 'heart' },
                plan: [
                  '一个大圆圈跟着节奏放大缩小',
                  '圆圈中间显示吸气屏息呼气和秒数',
                  '开始暂停重来',
                ],
              }),
            },
          ],
        },
        {
          content:
            '计划已经写好了。等你点确定我就开始做。',
        },
      ],
    })
    assert.equal(result.workspace.mutatedThisRun, false)
    assert.equal(result.endReason, 'finished')
    assert.notEqual(result.endReason, 'incomplete')
    assert.equal(scripted.chats.length, 1)
    assert.match(String(result.workspace.files['plans/1.md'] || ''), /一个大圆圈/)
  })

  it('waits for confirmation after reading records.js, then accepts a first page without the stub id', async () => {
    const { buildEmptyApp } = await import('../../durableStore/emptyApp.ts')
    const { markCreatePlanConfirmed } = await import('../../studio/createPlan.ts')
    const { createWorkspace } = await import('../tools/workspace.ts')
    const { execWriteFile } = await import('../tools/execute/fileTools.ts')
    const { files } = buildEmptyApp({ name: '手记', hint: '添加手记' })
    const { result, scripted } = await runAbsorbLoop({
      tools: ['read_file', 'update_create_plan', 'write_file', 'finish'],
      files,
      skipEndCheck: false,
      runEndCheck: true,
      turns: [
        { tool_calls: [{
          id: 'read', name: 'read_file', arguments: JSON.stringify({ path: 'shared/records.js' }),
        }] },
        { tool_calls: [{
          id: 'plan', name: 'update_create_plan',
          arguments: JSON.stringify({
            name: '手记', icon: { id: 'heart' },
            plan: ['填写标题和内容', '保存多条笔记', '重新打开后最新的排在前面'],
          }),
        }] },
      ],
    })
    const { meta, files: planned, finished } = result.workspace
    assert.equal(scripted.chats.length, 2)
    assert.equal(result.endReason, 'finished')
    assert.equal(finished, false)
    assert.ok(meta.createPlan?.items.length)
    assert.ok(planned['shared/records.js'])
    assert.equal(planned['index.html'], files['index.html'])
    assert.equal(planned['db-schema.json'], undefined)
    const ws = createWorkspace(planned, {
      ...meta,
      createPlan: markCreatePlanConfirmed(meta.createPlan),
    })
    const contents = '<!doctype html><html><body><main id="notes"></main></body></html>'
    const write = execWriteFile(ws, {
      id: 'html', name: 'write_file', arguments: JSON.stringify({ path: 'index.html', contents }),
    })
    assert.ok(!write.isError, write.content)
    assert.match(ws.files['index.html']!, /id="notes"/)
  })

  it('continues after read_file when an unconfirmed plan already exists', async () => {
    const { EMPTY_STARTER_ATTR } = await import('../../studio/emptyStarter.ts')
    const { applyCreatePlanUpdate } = await import('../../studio/createPlan.ts')
    const createPlan = applyCreatePlanUpdate(null, {
      name: '倒计时拼图',
      items: [
        { label: '显示倒计时' },
        { label: '全部走完显示完成页' },
      ],
    })
    const { result, scripted } = await runAbsorbLoop({
      tools: ['read_file', 'update_create_plan', 'finish'],
      files: {
        'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>倒计时拼图</h1><p>hint</p></main>`,
        'plans/1.md': '- [ ] 全部走完显示完成页 <!-- id:i9 -->\n',
      },
      createPlan,
      turns: [
        {
          tool_calls: [
            {
              id: 'r1',
              name: 'read_file',
              arguments: JSON.stringify({ path: 'plans/1.md' }),
            },
          ],
        },
        {
          tool_calls: [
            {
              id: 'p1',
              name: 'update_create_plan',
              arguments: JSON.stringify({
                name: '倒计时拼图',
                plan: [
                  '显示倒计时',
                  '全部走完显示完成页，并加一句鼓励',
                ],
              }),
            },
          ],
        },
        { content: 'should not run' },
      ],
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(scripted.chats.length, 2)
    assert.match(String(result.workspace.files['plans/1.md'] || ''), /鼓励/)
  })

  it('still marks an app-file round incomplete when finish never ran', async () => {
    const { result } = await runAbsorbLoop({
      tools: ['read_file', 'write_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title><p>list</p>' },
      skipEndCheck: false,
      runEndCheck: true,
      turns: [
        {
          tool_calls: [
            {
              id: 'r1',
              name: 'read_file',
              arguments: JSON.stringify({ path: 'index.html' }),
            },
          ],
        },
        {
          tool_calls: [
            {
              id: 'w1',
              name: 'write_file',
              arguments: JSON.stringify({
                path: 'index.html',
                contents: '<!doctype html><title>ok</title><p>updated</p>',
              }),
            },
          ],
        },
        { content: '列表改好了' },
        { content: '还是没调用 finish' },
      ],
    })
    assert.equal(result.workspace.mutatedThisRun, true)
    assert.notEqual(result.endReason, 'finished')
  })
})

describe('runToolLoop run_tests repeat contract', () => {
  beforeEach(() => {
    setLocaleForTests('zh-CN')
  })

  it('three identical run_tests failures do not stop the turn', async () => {
    const thinUi = {
      'index.html': '<!doctype html><title>ok</title>',
      'tests/ui.js': 'pocketTest.run(async()=>{ pocketTest.expectVisible("#app"); });',
    }
    const runTests = (i: number) => ({
      tool_calls: [{ id: `t${i}`, name: 'run_tests', arguments: '{}' }],
    })
    const { result, scripted } = await runAbsorbLoop({
      tools: ['run_tests', 'finish'],
      files: thinUi,
      turns: [runTests(1), runTests(2), runTests(3), { content: 'stop here' }],
    })
    assert.equal(scripted.chats.length, 4)
    assert.doesNotMatch(result.assistantSummary, /同一处连续失败|同一条测试失败|same error repeated/)
  })
})

describe('runToolLoop stop outcome when the app already passes gates', () => {
  beforeEach(() => {
    setLocaleForTests('zh-CN')
    installAbsorbFlagsForTests(absorbFlagsAllOff())
  })

  const okPreview = async () => ({ ok: true, waitMs: 0, errors: [], consoles: [] })
  const failPreview = async () => ({
    ok: false,
    waitMs: 0,
    errors: [
      {
        type: 'error' as const,
        message: 'boom',
        source: 'about:srcdoc',
        lineno: 1,
        colno: 1,
        stack: 'Error: boom',
      },
    ],
    consoles: [],
  })

  const writeMain = {
    id: 'w1',
    name: 'write_file',
    arguments: JSON.stringify({ path: 'main.js', contents: 'const a = 1\n' }),
  }
  const checkPreview = { id: 'p1', name: 'check_preview', arguments: '{}' }

  it('seven identical edit failures after a passing preview end finished, not incomplete', async () => {
    setPreviewCheckRunner(okPreview)
    const { result, scripted } = await runAbsorbLoop({
      tools: ['write_file', 'check_preview', 'edit_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        { tool_calls: [writeMain] },
        { tool_calls: [checkPreview] },
        {
          tool_calls: ['zzz1', 'zzz2', 'zzz3', 'zzz4', 'zzz5', 'zzz6', 'zzz7'].map((old, i) => ({
            id: `e${i}`,
            name: 'edit_file',
            arguments: JSON.stringify({ path: 'index.html', old_string: old, new_string: 'y' }),
          })),
        },
        { content: 'should not run' },
      ],
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(result.workspace.finished, true)
    assert.equal(scripted.chats.length, 3)
    assert.doesNotMatch(result.assistantSummary, /先停下|同一处连续失败|same error repeated/)
    assert.ok(result.assistantSummary.length > 0)
  })

  it('stop after a passing preview uses the fixed notice even when the model spoke mid-work', async () => {
    setPreviewCheckRunner(okPreview)
    const { result } = await runAbsorbLoop({
      tools: ['write_file', 'check_preview', 'edit_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        { tool_calls: [writeMain] },
        { tool_calls: [checkPreview] },
        {
          content: '我先去改 main.js',
          tool_calls: ['zzz1', 'zzz2', 'zzz3', 'zzz4', 'zzz5', 'zzz6', 'zzz7'].map((old, i) => ({
            id: `e${i}`,
            name: 'edit_file',
            arguments: JSON.stringify({ path: 'index.html', old_string: old, new_string: 'y' }),
          })),
        },
        { content: 'should not run' },
      ],
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(result.assistantSummary, '应用已通过检查，后续步骤重复失败，已停止继续修改。')
    assert.doesNotMatch(result.assistantSummary, /我先去改 main\.js/)
  })

  it('five consecutive empty writes after a passing preview end finished', async () => {
    setPreviewCheckRunner(okPreview)
    const emptyWrite = (i: number) => ({
      id: `z${i}`,
      name: 'write_file',
      arguments: JSON.stringify({ path: 'a.js', contents: '' }),
    })
    const { result, scripted } = await runAbsorbLoop({
      tools: ['write_file', 'check_preview', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        { tool_calls: [writeMain] },
        { tool_calls: [checkPreview] },
        { tool_calls: [0, 1, 2, 3, 4].map(emptyWrite) },
        { content: 'should not run' },
      ],
    })
    assert.equal(result.endReason, 'finished')
    assert.equal(result.workspace.finished, true)
    assert.equal(scripted.chats.length, 3)
    assert.doesNotMatch(result.assistantSummary, /先停下|连续 5 次|Stopped after 5 writes/)
  })

  it('same edit failures with a failing preview stay incomplete with the original text', async () => {
    setPreviewCheckRunner(failPreview)
    const { result } = await runAbsorbLoop({
      tools: ['write_file', 'check_preview', 'edit_file', 'finish'],
      files: { 'index.html': '<!doctype html><title>ok</title>' },
      turns: [
        { tool_calls: [writeMain] },
        { tool_calls: [checkPreview] },
        {
          tool_calls: ['zzz1', 'zzz2', 'zzz3', 'zzz4', 'zzz5', 'zzz6', 'zzz7'].map((old, i) => ({
            id: `e${i}`,
            name: 'edit_file',
            arguments: JSON.stringify({ path: 'index.html', old_string: old, new_string: 'y' }),
          })),
        },
        { content: 'should not run' },
      ],
    })
    assert.equal(result.endReason, 'incomplete')
    assert.match(result.assistantSummary, /同一处连续失败了 7 次|same error repeated/)
  })
})
