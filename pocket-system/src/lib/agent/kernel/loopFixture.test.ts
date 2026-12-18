import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { getLocale, setLocaleForTests, t } from '../../i18n/runtime.ts'
import { setPreviewCheckRunner } from '../previewCheck.ts'
import { runToolLoop, type AgentKernelInput } from './runToolLoop.ts'
import {
  assertToolCallShape,
  fixtureRunEndCheck,
  fixtureSkipEndCheck,
  type StudioLoopFixtureCase,
  type StudioLoopFixtureFile,
  type StudioLoopFixtureLlmTurn,
} from './loopFixture.ts'
import type { AgentStudioMode, AgentToolName } from '../tools/types.ts'
import type { StudioHarnessPack } from '../harnessPacks/types.ts'
import {
  createByokProvider,
  DEFAULT_BYOK_PROVIDER_ID,
} from '../../llm/aiProviders.ts'
import type { ApiSettings } from '../../../types.ts'
import {
  FINISH_NOW_HINT_EN,
  FINISH_NOW_HINT_ZH,
  LENGTH_CONTINUE_HINT_EN,
  LENGTH_CONTINUE_HINT_ZH,
  PAGE_RETRY_HINT_EN,
  PAGE_RETRY_HINT_ZH,
  PREVIEW_THEN_FINISH_HINT_EN,
  PREVIEW_THEN_FINISH_HINT_ZH,
} from './loopDecide.ts'
import {
  absorbFlagsAllOn,
  installAbsorbFlagsForTests,
} from './absorbFlags.ts'

const ABSORB_ON_IDS = new Set(['parallel-writes', 'preview-job-inject'])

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

const here = dirname(fileURLToPath(import.meta.url))
const fixturePath = join(here, 'loopFixture.json')
const androidPath = join(
  here,
  '../../../../apps/mobile-shell/android/app/src/test/resources/studio/loopFixture.json',
)
const fixture = JSON.parse(
  readFileSync(fixturePath, 'utf8'),
) as StudioLoopFixtureFile

const initialLocale = getLocale()

afterEach(() => {
  setLocaleForTests(initialLocale)
  setPreviewCheckRunner(null)
  installAbsorbFlagsForTests(null)
})

beforeEach(() => {
  // The shared Android fixture asserts Chinese tool feedback.
  setLocaleForTests('zh-CN')
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'localhost',
  }
})

type LoopChat = NonNullable<AgentKernelInput['chatCompletions']>

/** Page fixtures share the app harness. Page is no longer a studio mode. */
function fixtureStudioMode(
  tag: StudioLoopFixtureCase['workspaceTag'],
): AgentStudioMode {
  if (tag === 'skin' || tag === 'scene') return tag
  return 'app'
}

function fixturePack(cse: StudioLoopFixtureCase): StudioHarnessPack {
  return {
    format: 'sepzap-studio-harness',
    version: 1,
    id: cse.packId || 'fixture.loop',
    title: 'fixture',
    domain: 'app',
    workspace: 'light-app',
    systemPrompt: fixture.systemPrompt,
    tools: cse.tools as AgentToolName[],
    loop: {
      maxTurns: cse.maxTurns,
      contextCharBudget: cse.contextCharBudget,
      requirePreview: true,
      requireTests: 'never',
      skipEndCheck: fixtureSkipEndCheck(cse),
    },
  }
}

function scriptedChat(turns: StudioLoopFixtureLlmTurn[]) {
  let llmIndex = 0
  let lastMessages: Array<{ role?: string; content?: unknown }> = []
  const requests: Array<{
    toolNames: string[]
    toolChoice: string | undefined
  }> = []
  return {
    get index() {
      return llmIndex
    },
    get lastMessages() {
      return lastMessages
    },
    get requests() {
      return requests
    },
    chat: (({
      messages,
      tools,
      toolChoice,
      onContent,
    }) => {
      lastMessages = messages
      requests.push({
        toolNames: (tools || [])
          .map((row) => row.function?.name || '')
          .filter(Boolean),
        toolChoice,
      })
      const turn = turns[llmIndex]
      if (!turn) throw new Error('no more fixture llm turns')
      llmIndex += 1
      if (turn.content) onContent?.(turn.content)
      const result = {
        message: {
          role: 'assistant' as const,
          content: turn.content || null,
          tool_calls: turn.tool_calls.length ? turn.tool_calls : undefined,
        },
        finishReason: turn.finish_reason,
        raw: {},
        maxTokensUsed: 16,
        usage: null,
        thinking: null,
      }
      return new Promise((resolve) => {
        resolve(Promise.resolve(result))
      })
    }) satisfies LoopChat,
  }
}

function joinedUserText(
  messages: Array<{ role?: string; content?: unknown }>,
): string {
  return messages
    .filter((row) => row.role === 'user')
    .map((row) => (typeof row.content === 'string' ? row.content : ''))
    .join('\n')
}

function assertHintKind(
  kind: NonNullable<StudioLoopFixtureCase['expect']['userHintKind']>,
  messages: Array<{ role?: string; content?: unknown }>,
) {
  const text = joinedUserText(messages)
  const pairs: Record<string, [string, string]> = {
    length_continue: [LENGTH_CONTINUE_HINT_ZH, LENGTH_CONTINUE_HINT_EN],
    nudge_finish: [FINISH_NOW_HINT_ZH, FINISH_NOW_HINT_EN],
    page_retry: [PAGE_RETRY_HINT_ZH, PAGE_RETRY_HINT_EN],
  }
  const [zh, en] = pairs[kind]
  assert.ok(
    text.includes(zh) ||
      text.includes(en) ||
      (kind === 'nudge_finish' &&
        (text.includes(PREVIEW_THEN_FINISH_HINT_ZH) ||
          text.includes(PREVIEW_THEN_FINISH_HINT_EN))),
    `missing ${kind} hint`,
  )
}

async function runCase(cse: StudioLoopFixtureCase) {
  installAbsorbFlagsForTests(ABSORB_ON_IDS.has(cse.id) ? absorbFlagsAllOn() : null)
  setPreviewCheckRunner(async ({ files }) => {
    const blob = Object.values(files).join('\n')
    const ok = !blob.includes('throw ')
    return {
      ok,
      waitMs: 0,
      errors: ok ? [] : [{ type: 'error', message: 'runtime' }],
      consoles: [],
    }
  })
  const pendingLive = [...(cse.pullLive ?? [])]
  const scripted = scriptedChat(cse.llm)
  const input = {
    settings: fixtureSettings(),
    userPrompt: cse.userPrompt,
    history: cse.history.map((row, i) => ({
      id: `h${i}`,
      role: row.role,
      content: row.content,
      createdAt: i + 1,
    })),
    files: { ...cse.files },
    meta: {
      name: 'fixture',
      description: '',
      entry: 'index.html',
      studioMode: fixtureStudioMode(cse.workspaceTag),
    },
    effortTier: cse.tier,
    policy: {
      pack: fixturePack(cse),
      systemPrompt: fixture.systemPrompt,
      workHint: () => '',
      workspaceTag: fixtureStudioMode(cse.workspaceTag),
      runEndCheck: fixtureRunEndCheck(cse),
      retryNoToolTextOnce: cse.retryNoToolTextOnce === true,
      includeGatewayTools: false,
      syncConstraintPack: false,
    },
    pullLiveAnswers: pendingLive.length
      ? () => {
          const next = pendingLive.shift()
          return next ? [{ question: '', answer: next }] : []
        }
      : undefined,
    chatCompletions: scripted.chat,
  }
  if (cse.expect.errorKind) {
    const errors = {
      page_need_tool: 'studio.loop.pageNeedTool',
      no_answer_no_files: 'studio.loop.noAnswerNoFiles',
      no_answer_no_edit: 'studio.loop.noAnswerNoEdit',
    } as const
    await assert.rejects(() => runToolLoop(input), {
      message: t(errors[cse.expect.errorKind]),
    })
    if (cse.expect.userHintKind) {
      assertHintKind(cse.expect.userHintKind, scripted.lastMessages)
    }
    return
  }
  const result = await runToolLoop(input)
  assert.equal(result.endReason, cse.expect.endReason)
  assert.equal(scripted.index, cse.expect.turns)
  if (cse.expect.systemSurvivesTrim) {
    assert.equal(scripted.lastMessages[0]?.role, 'system')
    assert.ok(
      scripted.lastMessages.some((m) => m.role === 'system'),
      'trimmed context dropped system',
    )
  }
  if (cse.expect.toolCallShape) {
    const seen = cse.llm.flatMap((row) => row.tool_calls)
    assert.equal(assertToolCallShape(seen), true)
  }
  if (cse.expect.wrotePath) {
    assert.ok(result.workspace.files[cse.expect.wrotePath])
  }
  if (cse.expect.files) {
    for (const [path, body] of Object.entries(cse.expect.files)) {
      assert.equal(result.workspace.files[path], body)
    }
  }
  if (cse.expect.userHintKind) {
    assertHintKind(cse.expect.userHintKind, scripted.lastMessages)
  }
  if (cse.expect.forceFinishTools) {
    const forced = scripted.requests.filter(
      (row) =>
        row.toolChoice === 'required' &&
        row.toolNames.length === 1 &&
        row.toolNames[0] === 'finish',
    )
    assert.ok(forced.length >= 1, 'missing finish-only required turn')
  }
  if (cse.expect.messageContains) {
    const blob = scripted.lastMessages
      .map((row) => (typeof row.content === 'string' ? row.content : ''))
      .join('\n')
    assert.ok(
      blob.includes(cse.expect.messageContains),
      `missing ${cse.expect.messageContains}`,
    )
  }
  if (!cse.resumeUserPrompt || !cse.resumeLlm || !cse.expectResume) return
  const resume = scriptedChat(cse.resumeLlm)
  const second = await runToolLoop({
    ...input,
    userPrompt: cse.resumeUserPrompt,
    history: [
      {
        id: 'prev-user',
        role: 'user',
        content: cse.userPrompt,
        createdAt: 1,
      },
      {
        id: 'prev-ask',
        role: 'assistant',
        content: result.assistantSummary || '要横排还是竖排？',
        createdAt: 2,
      },
    ],
    files: { ...result.workspace.files },
    chatCompletions: resume.chat,
    pullLiveAnswers: undefined,
  })
  assert.equal(second.endReason, cse.expectResume.endReason)
  assert.equal(resume.index, cse.expectResume.turns)
}

describe('studio loop fixture (TypeScript)', () => {
  it('keeps Android test copy in lockstep', () => {
    assert.equal(
      readFileSync(androidPath, 'utf8'),
      readFileSync(fixturePath, 'utf8'),
    )
  })

  it('covers required flow scripts and after-tools turn cap', () => {
    const required = [
      'length-continue',
      'app-nudge-then-finish',
      'app-force-then-accept-prose',
      'app-question-awaits',
      'page-prose-retry-then-write',
      'minicpm-prose-retry-then-write',
      'page-prose-retry-then-error',
      'parallel-writes',
      'same-path-serial',
      'preview-job-inject',
      'live-inject',
      'ask-then-resume',
      'turn-cap-turbo',
      'unknown-tool-continues',
    ]
    const ids = new Set(fixture.cases.map((row) => row.id))
    for (const id of required) {
      assert.ok(ids.has(id), `missing fixture ${id}`)
      const expect = fixture.cases.find((row) => row.id === id)?.expect
      assert.ok(
        expect?.userHintKind ||
          expect?.forceFinishTools ||
          expect?.files ||
          expect?.errorKind ||
          expect?.messageContains ||
          expect?.wrotePath,
        `${id} must lock a hint, file, or error`,
      )
    }
    const ask = fixture.cases.find((row) => row.id === 'ask-then-resume')
    assert.ok(ask?.resumeUserPrompt && ask.resumeLlm?.length && ask.expectResume)
    const loopSrc = readFileSync(join(here, 'runToolLoop.ts'), 'utf8')
    assert.match(
      loopSrc,
      /atMaxTurns:\s*maxTurns\s*!=\s*null\s*&&\s*turn\s*===\s*maxTurns/,
    )
    assert.match(loopSrc, /applyVisionUnavailableHint/)
    assert.doesNotMatch(loopSrc, /decideAfterTools\(\s*\{\s*atMaxTurns:\s*false/)
  })

  for (const cse of fixture.cases) {
    it(cse.id, async () => {
      await runCase(cse)
    })
  }
})
