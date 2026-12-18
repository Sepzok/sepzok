import { readCreateReplaySource } from '../../../scripts/lib/read-studio-source.mjs'
import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { dispatchEmptyCreateSend, shouldHoldCreateBrief } from './createLayout.ts'
import { runAppAgent } from '../agent/runners/app.ts'
import { setPreviewCheckRunner } from '../agent/previewCheck.ts'
import {
  agentPromptForReplay,
  assertFillIteratePhase,
  assertFillPhase,
  assertLayoutIteratePhase,
  assertLayoutPhase,
  armCreateReplayLabScopeForTests,
  buildCreateReplayLoopDocument,
  createReplaySettings,
  installCreateReplayLlm,
  isCreateReplayActive,
  loadCreateReplayFixture,
  fixtureNeedsProvideConnection,
  withActionInvokeProvideConnection,
  ACTION_PROVIDE_CONNECTION_PLACEHOLDER,
  phaseToLoopLlmTurns,
  pickCreateReplayToolPhase,
  isCreateReplayAutofixUserPrompt,
  readCreateReplayQuery,
  runCreateReplayPhase,
  startCreateReplayFromQuery,
  createReplayLabAllowed,
  installCreateReplayLab,
  starterFilesForReplay,
  uninstallCreateReplay,
} from './createReplay.ts'
import { replayToolPhaseNeedsHostMakeFirst } from './createReplayPhases.ts'
import { formatCreateNotesFollowUp } from './createNoteQueue.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import { listBriefFollowUps } from './createBrief.ts'
import type { CreatePlan } from './createPlanTypes.ts'
import {
  applyCreatePlanUpdate,
  confirmCreatePlanOnApp,
  createPlanPatchFromToolArgs,
  formatCreatePlanStartPrompt,
  hasUsableCreatePlan,
  isCreateExecuting,
  seedCreatePlan,
} from './createPlan.ts'
import { CREATE_IDEA_SYSTEM, CREATE_IDEA_SYSTEM_EN } from '../createGuide/generateIdea.ts'
import { generateLlmPickIdea } from '../createGuide/brainstormKeywords.ts'
import {
  BRAINSTORM_KEYWORD_SYSTEM,
  BRAINSTORM_MIX_IDEA_SYSTEM,
  BRAINSTORM_IDEA_REWRITE_SYSTEM,
  parseBrainstormBoard,
  parseMixIdeas,
} from '../createGuide/brainstormKeywords.ts'
import { replayNoToolsPhase } from './createImIntent.ts'
import { OFFICIAL_HARNESS_IDS, getOfficialHarnessPack } from '../agent/harnessPacks/index.ts'
import { chatCompletions, type ChatToolDef } from '../chatClient.ts'
import { completeForCreateSession } from './createSessionCompletions.ts'
import { appWorkHint } from '../agent/runners/hints.ts'
import { isHostTtsLabMuted } from '../../../plugins/speech-synthesis/web/playHostTts.ts'
import type { WorkspaceState } from '../agent/tools/types.ts'
import '../appIcons/catalog.ts'

const here = dirname(fileURLToPath(import.meta.url))
const memory = new Map<string, string>()

before(() => {
  if (typeof globalThis.location === 'undefined') {
    Object.defineProperty(globalThis, 'location', {
      value: { hostname: 'localhost', search: '' },
      configurable: true,
    })
  }
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
  })
})

afterEach(() => {
  memory.clear()
})

describe('createReplay expense-v1', { concurrency: false }, () => {
  it('does not hold a brief card; replay still writes a usable first version', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    const files = starterFilesForReplay()
    assert.equal(isEmptyStarterApp(files), true)
    assert.equal(
      shouldHoldCreateBrief({
        emptyCreate: true,
        skipBrief: false,
        briefDone: false,
      }),
      false,
    )
    assert.equal(
      shouldHoldCreateBrief({
        emptyCreate: true,
        skipBrief: true,
        briefDone: false,
      }),
      false,
    )

    const layout = await runCreateReplayPhase({
      fixture,
      phase: 'layout',
      files,
      userPrompt: agentPromptForReplay(fixture),
    })
    assertLayoutPhase(layout.workspace.files, layout)

    const booted = startCreateReplayFromQuery({
      dev: true,
      search: '?pocket-create-replay=expense-v1',
    })
    assert.equal(booted?.id, 'expense-v1')
    assert.equal(isCreateReplayActive(), true)
    uninstallCreateReplay()
    assert.equal(isCreateReplayActive(), false)
  })

  it('first tool round writes the plan; persist starts after confirm', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    const files = starterFilesForReplay()
    const planned = await runCreateReplayPhase({
      fixture,
      phase: 'plan',
      files,
    })
    assert.equal(isEmptyStarterApp(planned.workspace.files), true)
    assert.equal(planned.workspace.meta.createPlan?.name, '记花销')
    assert.equal(planned.workspace.meta.createPlan?.icon?.id, 'wallet')
    assert.equal(planned.workspace.meta.createPlan?.confirmedAt, undefined)
    assert.match(String(planned.workspace.files['plans/1.md'] || ''), /加一笔/)
    assert.match(String(planned.workspace.files['plans/1.md'] || ''), /看合计/)
    assert.match(String(planned.workspace.files['plans/1.md'] || ''), /- \[[ xX]\]/)
    const layout = await runCreateReplayPhase({
      fixture,
      phase: 'layout',
      files: planned.workspace.files,
      userPrompt: '按这份计划开始做',
    })
    assertLayoutPhase(layout.workspace.files, layout)
    assert.match(layout.workspace.files['main.js'] || '', /pocket\.expense/)
    assert.notEqual(layout.workspace.meta.icon?.id, 'note')
  })

  it('send-to-start keeps the same user turn through plan into layout', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    const files = starterFilesForReplay()
    const createPlan: CreatePlan = {
      goal: '记花销',
      items: [
        { id: 'a', label: '记一笔', status: 'todo' },
        { id: 'b', label: '看合计', status: 'todo' },
      ],
      revision: 1,
      updatedAt: 1,
    }
    const started = confirmCreatePlanOnApp({
      name: '新应用',
      createPlan,
    })
    const uninstall = installCreateReplayLlm(fixture)
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const result = await runAppAgent({
        settings: createReplaySettings(),
        userPrompt: agentPromptForReplay(fixture),
        history: [],
        files,
        meta: {
          name: started.createPlan?.name || '新应用',
          description: '',
          entry: 'index.html',
          createPlan: started.createPlan,
          icon: started.createPlan?.icon ?? undefined,
        },
      })
      assert.match(result.workspace.files['main.js'] || '', /pocket\.expense/)
      assert.match(result.workspace.files['index.html'] || '', /记花销/)
      assert.equal(isEmptyStarterApp(result.workspace.files), false)
    } finally {
      setPreviewCheckRunner(null)
      uninstall()
    }
  })

  it('vague brief still asks follow-up dimensions', () => {
    const followUps = listBriefFollowUps({
      prompt: '记',
      form: '',
    })
    assert.deepEqual(followUps, ['form'])
  })

  it('typed empty-create send goes to the agent; chips can set dimensions', () => {
    let agentCalls = 0
    let briefCalls = 0
    const first = dispatchEmptyCreateSend({
      emptyCreate: true,
      skipBrief: false,
      briefDone: false,
      onBrief: () => {
        briefCalls += 1
      },
      onAgent: () => {
        agentCalls += 1
      },
    })
    assert.equal(first, 'agent')
    assert.equal(briefCalls, 0)
    assert.equal(agentCalls, 1)

    const afterChip = listBriefFollowUps({
      prompt: '记',
      form: 'app',
      explicitPrefIds: ['form'],
    })
    assert.equal(afterChip.includes('form'), false)

    const afterLook = listBriefFollowUps({
      prompt: '记花销，能加一笔和看合计',
      form: 'app',
      explicitPrefIds: ['form'],
    })
    assert.deepEqual(afterLook, [])

    const confirmed = dispatchEmptyCreateSend({
      emptyCreate: true,
      skipBrief: true,
      briefDone: true,
      onBrief: () => {
        briefCalls += 1
      },
      onAgent: () => {
        agentCalls += 1
      },
    })
    assert.equal(confirmed, 'agent')
    assert.equal(briefCalls, 0)
    assert.equal(agentCalls, 2)
  })

  it('empty starter workHint asks for a usable first version', () => {
    const files = starterFilesForReplay()
    const hint = appWorkHint(
      {
        files,
        meta: { name: '新应用', description: '', entry: 'index.html' },
      } as WorkspaceState,
      2048,
    )
    assert.match(hint, /usable first version in one pass/)
    assert.doesNotMatch(hint, /只写 HTML\/CSS/)
    assert.doesNotMatch(hint, /ask_user\(purpose=feedback\)/)
    assert.doesNotMatch(hint, /版面确认/)
    assert.doesNotMatch(hint, /CREATE_LAYOUT_STAY_HINT|空应用第一轮只/)
  })

  it('workHint overlays draft invoke keys before the model writes items', () => {
    const hint = appWorkHint(
      {
        files: starterFilesForReplay(),
        meta: {
          name: '新应用',
          description: '',
          entry: 'index.html',
          createIdeaHint: {
            invokeActionKeys: ['pkg:moments::excerpt'],
            actionHints: '调用动作：片刻留痕 / 一句话摘录。写成计划验收句',
          },
        },
      } as WorkspaceState,
      2048,
    )
    assert.match(hint, /一句话摘录/)
    assert.doesNotMatch(hint, /做出可玩的第一版/)
  })

  it('unconfirmed plan workHint revises the plan and does not start making', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const { applyCreatePlanUpdate } = await import('./createPlan.ts')
    const files = createEmptyApp('新应用').files
    const createPlan = applyCreatePlanUpdate(null, {
      name: '倒数计时贴',
      items: [
        { label: '输入分钟数并开始倒数' },
        { label: '大号数字显示剩余时间' },
      ],
    })
    const hint = appWorkHint(
      {
        files,
        meta: {
          name: '倒数计时贴',
          description: '',
          entry: 'index.html',
          createPlan,
        },
      } as WorkspaceState,
      2048,
    )
    assert.match(hint, /还没确定|not confirmed/)
    assert.match(hint, /update_create_plan/)
    assert.doesNotMatch(hint, /一轮做完|usable first version in one pass/)
    assert.doesNotMatch(hint, /ask_user\(purpose=feedback\)/)
  })

  it('routes no-tools completions by phase instead of always brief JSON', () => {
    const src = readCreateReplaySource()
    assert.match(src, /replayNoToolsPhase/)
    assert.match(src, /noToolsJson/)
    assert.match(src, /replayUserIntent/)
    assert.match(src, /REPLAY_WORKSPACE_HINT_MARKERS/)
    assert.match(src, /phase === 'idea'/)
    assert.match(src, /ideaJsonForLlmPick/)
    assert.match(src, /候选方向词/)
    assert.match(src, /phase === 'brainstorm'/)
    assert.equal(replayNoToolsPhase([{ role: 'system', content: CREATE_IDEA_SYSTEM }]), 'idea')
    assert.equal(replayNoToolsPhase([{ role: 'system', content: CREATE_IDEA_SYSTEM_EN }]), 'idea')
    assert.equal(
      replayNoToolsPhase([
        { role: 'system', content: '你为随造轻应用想一条可立刻动手做的点子。' },
      ]),
      'idea',
    )
    assert.doesNotMatch(src, /title: '记花销'/)
    assert.doesNotMatch(src, /Does not drive Android/)
    assert.doesNotMatch(src, /不驱动 Native/)
  })

  it('replays brainstorm board and mix-idea rounds from expense-v1', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    assert.ok(fixture.noTools.brainstorm?.parts?.length)
    assert.ok(fixture.noTools.brainstorm?.mixes?.length)
    parseBrainstormBoard(JSON.stringify(fixture.noTools.brainstorm))
    const uninstall = installCreateReplayLlm(fixture)
    armCreateReplayLabScopeForTests()
    try {
      const boardRaw = await completeForCreateSession({
        settings: createReplaySettings(),
        messages: [
          { role: 'system', content: BRAINSTORM_KEYWORD_SYSTEM },
          { role: 'user', content: '语言：zh-CN\n不定选题。' },
        ],
        capability: 'text',
      })
      const board = parseBrainstormBoard(String(boardRaw.message.content || ''))
      assert.equal(board.parts[0], '地铁')
      assert.match(board.mixes[0]?.idea || '', /通勤挤车/)
      const mixes = board.mixes.map((row) => row.mix)
      const mixRaw = await completeForCreateSession({
        settings: createReplaySettings(),
        messages: [
          { role: 'system', content: BRAINSTORM_MIX_IDEA_SYSTEM },
          { role: 'user', content: mixes.join('\n') },
        ],
        capability: 'text',
      })
      const mixIdeas = parseMixIdeas(String(mixRaw.message.content || ''), mixes)
      assert.equal(mixIdeas[0]?.idea, board.mixes[0]?.idea)
      const rewriteRaw = await completeForCreateSession({
        settings: createReplaySettings(),
        messages: [
          { role: 'system', content: BRAINSTORM_IDEA_REWRITE_SYSTEM },
          { role: 'user', content: mixes.join('\n') },
        ],
        capability: 'text',
      })
      assert.equal(replayNoToolsPhase([{ role: 'system', content: BRAINSTORM_IDEA_REWRITE_SYSTEM }]), 'brainstorm_rewrite')
      const rewritten = parseMixIdeas(String(rewriteRaw.message.content || ''), mixes)
      assert.equal(rewritten.length, mixes.length)
    } finally {
      uninstall()
    }
  })

  it('confirmCreatePlanAfterReplay stamps host make before fillIterate promo edit', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const { confirmCreatePlanAfterReplay } = await import(
      '../../light-app/createSession.ts'
    )
    const { unconfirmedEmptyStarterFinishMessage } = await import(
      './createPlanChatConfirm.ts'
    )
    const emptyApp = createEmptyApp('组间休息')
    const fixture = loadCreateReplayFixture('expense-v1')
    const planArgs = fixture.plan.completions
      .flatMap((row) => row.tools)
      .find((tool) => tool.name === 'update_create_plan')?.arguments
    assert.ok(planArgs && typeof planArgs === 'object')
    const restUsablePlan = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销' }),
      createPlanPatchFromToolArgs(planArgs as Record<string, unknown>),
    )
    assert.ok(restUsablePlan)
    assert.ok(hasUsableCreatePlan(restUsablePlan))
    const readyApp = { ...emptyApp, createPlan: restUsablePlan }
    const editPrompt = '十秒报数和开关'
    assert.equal(
      replayToolPhaseNeedsHostMakeFirst(
        readyApp.files,
        restUsablePlan,
        editPrompt,
      ),
      false,
    )
    const wrappedPrompt =
      '请据此继续修改应用，不要当作全新需求。' + editPrompt
    assert.equal(
      replayToolPhaseNeedsHostMakeFirst(
        readyApp.files,
        restUsablePlan,
        wrappedPrompt,
      ),
      true,
    )
    const stamped = confirmCreatePlanAfterReplay(readyApp)
    assert.equal(isCreateExecuting(stamped.createPlan), true)
    assert.equal(
      unconfirmedEmptyStarterFinishMessage(stamped.files, stamped.createPlan),
      null,
    )
  })

  it('plays idea and iterate queues from the fixture', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    assert.equal(fixture.entry, 'empty-brief')
    assert.equal(fixture.noTools.ideas[0]?.title, '记花销')
    assert.equal(fixture.noTools.ideas[1]?.title, '喝水记录')
    const uninstallIdeas = installCreateReplayLlm(fixture)
    armCreateReplayLabScopeForTests()
    const prevOnline = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    const nav = { onLine: false }
    Object.defineProperty(globalThis, 'navigator', {
      value: nav,
      configurable: true,
      writable: true,
    })
    try {
      const ideaMessages = [
        { role: 'system' as const, content: CREATE_IDEA_SYSTEM },
        { role: 'user' as const, content: '再出个点子' },
      ]
      // Create oneshot routing: offline + empty keys still hits the cassette.
      const offlineEmpty = {
        apiKey: '',
        baseUrl: '',
        model: 'qwen-plus',
        aiTransport: 'pocket_proxy' as const,
        providers: [],
        effortBindings: {
          turbo: { providerId: '', modelId: '' },
          standard: { providerId: '', modelId: '' },
          siege: { providerId: '', modelId: '' },
          uncapped: { providerId: '', modelId: '' },
        },
      }
      const first = await completeForCreateSession({
        settings: offlineEmpty,
        messages: ideaMessages,
        capability: 'text',
      })
      const second = await completeForCreateSession({
        settings: offlineEmpty,
        messages: ideaMessages,
        capability: 'text',
      })
      assert.match(String(first.message.content || ''), /记花销/)
      assert.match(String(second.message.content || ''), /喝水记录/)
      assert.doesNotMatch(String(second.message.content || ''), /记花销/)
    } finally {
      uninstallIdeas()
      if (prevOnline) Object.defineProperty(globalThis, 'navigator', prevOnline)
      else delete (globalThis as { navigator?: unknown }).navigator
    }
    assert.equal(
      pickCreateReplayToolPhase(
        formatCreateNotesFollowUp([{ text: '标题大一点', at: 0 }]) || '',
      ),
      'layoutIterate',
    )
    assert.equal(pickCreateReplayToolPhase('先不要「合计」'), 'layoutIterate')
    assert.equal(pickCreateReplayToolPhase('请据此继续修改应用，不要当作全新需求'), 'fillIterate')
    assert.equal(pickCreateReplayToolPhase('合计大一点'), 'fillIterate')
    assert.equal(pickCreateReplayToolPhase('Larger total'), 'fillIterate')
    assert.equal(
      isCreateReplayAutofixUserPrompt(
        '预览运行出错，请用 edit_file / write_file 修复，再用 check_preview 确认后 finish。\n\n错误：\n1. [error] SW',
      ),
      true,
    )
    assert.equal(
      isCreateReplayAutofixUserPrompt(
        'Preview crashed. Fix with edit_file / write_file, then check_preview and finish.\n\nError:\nx',
      ),
      true,
    )
    assert.equal(
      isCreateReplayAutofixUserPrompt('记花销，能加一笔和看合计'),
      false,
    )
    assert.equal(
      pickCreateReplayToolPhase(
        [
          '请据此继续修改应用，不要当作全新需求。合计大一点',
          '',
          '【工作区提示】当前文件：index.html；入口：index.html。',
          '若要改应用：用工具读写。空应用一轮做完可用的第一版，不要先只做版面再停下来问。',
        ].join('\n'),
      ),
      'fillIterate',
    )
    assert.equal(
      pickCreateReplayToolPhase(
        [
          '合计大一点',
          '',
          '【工作区提示】不要先只做版面再停下来问。',
        ].join('\n'),
      ),
      'fillIterate',
    )
    assert.equal(
      pickCreateReplayToolPhase(
        [
          'Continue modifying the app based on what you have, not as a brand-new request. Larger total.',
          '',
          '[Workspace] files: index.html; entry: index.html.',
          'On an empty app, ship a usable first version in one pass — do not stop after layout to ask.',
        ].join('\n'),
      ),
      'fillIterate',
    )
    assert.equal(
      pickCreateReplayToolPhase(
        'Continue modifying the app based on what you have, not as a brand-new request. Larger total.',
      ),
      'fillIterate',
    )
    assert.equal(pickCreateReplayToolPhase(agentPromptForReplay(fixture)), 'plan')
    assert.equal(pickCreateReplayToolPhase('按这份计划开始做'), 'layout')
    assert.equal(pickCreateReplayToolPhase('按改过的清单继续做'), 'layout')
    assert.equal(pickCreateReplayToolPhase('Apply this plan'), 'layout')
    assert.equal(
      pickCreateReplayToolPhase(
        'The user changed direction.\n按这份计划开始做。立刻写应用文件。',
      ),
      'layout',
    )
    assert.doesNotMatch(
      JSON.stringify(fixture.plan),
      /pocket\.expense\.v1/,
    )
    assert.match(JSON.stringify(fixture.layout), /pocket\.expense\.v1/)
    const usablePlan = applyCreatePlanUpdate(null, {
      name: '记花销',
      icon: { kind: 'catalog', id: 'calendar' },
      items: [{ label: '加一笔' }, { label: '看合计' }],
      replace: true,
    })
    const usableStart = formatCreatePlanStartPrompt(usablePlan)
    assert.match(usableStart, /^按这份计划开始做/)
    assert.equal(pickCreateReplayToolPhase(usableStart), 'layout')
    assert.equal(
      pickCreateReplayToolPhase(formatCreatePlanStartPrompt(null)),
      'plan',
    )
    assert.doesNotMatch(
      formatCreatePlanStartPrompt(null),
      /^按这份计划开始做/,
    )
    assert.match(formatCreatePlanStartPrompt(null), /先不要写应用文件/)
    assert.equal(
      pickCreateReplayToolPhase(
        [
          '记花销，能加一笔和看合计',
          '',
          '【工作区提示】按这份计划开始做。立刻写应用文件。',
        ].join('\n'),
      ),
      'plan',
    )
    assert.match(
      readCreateReplaySource(),
      /phase === 'plan'/,
    )

    const uninstallChain = installCreateReplayLlm(fixture)
    armCreateReplayLabScopeForTests()
    try {
      const tools: ChatToolDef[] = [
        {
          type: 'function',
          function: {
            name: 'update_create_plan',
            description: '',
            parameters: {},
          },
        },
      ]
      const messages = [
        { role: 'user' as const, content: agentPromptForReplay(fixture) },
      ]
      const names: string[] = []
      const rounds = fixture.plan.completions.length + 2
      for (let i = 0; i < rounds; i += 1) {
        const row = await completeForCreateSession({
          settings: createReplaySettings(),
          messages,
          tools,
          capability: 'text',
        })
        const calls = row.message.tool_calls || []
        for (const call of calls) names.push(String(call.function?.name || ''))
        if (!calls.length && names.includes('write_file')) break
      }
      assert.ok(names.includes('update_create_plan'))
      assert.ok(names.includes('write_file'))
    } finally {
      uninstallChain()
    }

    assert.equal(
      pickCreateReplayToolPhase(
        [
          '用户选定下面这个想法做应用（不要用对话里更晚的想法）：',
          '记花销，能加一笔和看合计',
          '先写出任务计划（plans/1.md 或 update_create_plan），等用户确定后再开始做。',
          '目标：记花销，能加一笔和看合计',
        ].join('\n'),
      ),
      'plan',
    )

    const files = starterFilesForReplay()
    const layout = await runCreateReplayPhase({ fixture, phase: 'layout', files })
    assertLayoutPhase(layout.workspace.files, layout)
    const iterated = await runCreateReplayPhase({
      fixture,
      phase: 'layoutIterate',
      files: layout.workspace.files,
    })
    assertLayoutIteratePhase(iterated.workspace.files, iterated)
    assert.match(iterated.workspace.files['main.js'] || '', /localStorage/)

    const fill = await runCreateReplayPhase({
      fixture,
      phase: 'fill',
      files: iterated.workspace.files,
    })
    assertFillPhase(fill.workspace.files, fill)
    const fillAgain = await runCreateReplayPhase({
      fixture,
      phase: 'fillIterate',
      files: fill.workspace.files,
    })
    assertFillIteratePhase(fillAgain.workspace.files, fillAgain)
    assertLayoutIteratePhase(fillAgain.workspace.files, fillAgain)
    for (const result of [layout, iterated, fill, fillAgain]) {
      assert.equal(result.endReason, 'finished')
      assert.deepEqual(result.toolLog.filter((line) => line.startsWith('✗')), [])
      assert.ok(result.workspace.files['tests/ui.js'])
      assert.ok(result.toolLog.some((line) => line.startsWith('✓ run_tests ')))
      assert.ok(result.toolLog.some((line) => line.startsWith('✓ finish ')))
    }
  })

  it('english menu words containing x still return the first fixture idea', async () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    const uninstall = installCreateReplayLlm(fixture)
    const prevOnline = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: false },
      configurable: true,
      writable: true,
    })
    try {
      const row = await generateLlmPickIdea({
        locale: 'en',
        menu: ['Inbox', 'Next', 'Photo', 'Note'],
        anchors: [],
        lockMenu: true,
        sampleSalt: 1,
      })
      assert.equal(row?.title, '记花销')
      assert.match(row?.mix || '', /Inbox/)
      assert.match(row?.mix || '', /Next/)
    } finally {
      uninstall()
      if (prevOnline) Object.defineProperty(globalThis, 'navigator', prevOnline)
      else delete (globalThis as { navigator?: unknown }).navigator
    }
  })

  it('remix entry installs the same tool queue but does not auto-open Studio', () => {
    const remix = loadCreateReplayFixture('remix-v1')
    assert.equal(remix.entry, 'remix')
    assert.equal(remix.remix?.exampleId, 'sepzok-ledger')
    const started = startCreateReplayFromQuery({
      dev: true,
      search: '?pocket-create-replay=remix-v1',
    })
    assert.equal(started?.id, 'remix-v1')
    uninstallCreateReplay()
    const app = readAppSource()
    assert.match(app, /startCreateReplayFromQuery\(\)/)
    assert.doesNotMatch(app, /beginNewAppStudio\(\{\s*seedDraft/)
    assert.doesNotMatch(app, /shouldAutoOpenCreateReplayStudio/)
    const openai = readFileSync(join(here, '../chatClient.ts'), 'utf8')
    const replaySrc = readCreateReplaySource()
    assert.doesNotMatch(openai, /createReplayChatFacade/)
    assert.doesNotMatch(openai, /isCreateReplayActive/)
    assert.doesNotMatch(replaySrc, /provide\(HOST_SPACES\.llmChat/)
    assert.doesNotMatch(replaySrc, /registerHostPlugin\([\s\S]*create-replay-llm/)
  })

  it('exports ScriptedLlm turns that include read_file and dirty writes', () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    const planTurns = phaseToLoopLlmTurns(fixture.plan)
    const planNames = planTurns.flatMap((row) =>
      row.tool_calls.map((call) => call.function.name),
    )
    assert.ok(planNames.includes('update_create_plan'))
    assert.equal(planNames.includes('write_file'), false)
    const turns = phaseToLoopLlmTurns(fixture.layout)
    const names = turns.flatMap((row) =>
      row.tool_calls.map((call) => call.function.name),
    )
    assert.ok(names.includes('read_file'))
    assert.ok(names.includes('write_file'))
    assert.equal(names.includes('set_icon'), false)
    const writes = turns.flatMap((row) =>
      row.tool_calls.filter((call) => call.function.name === 'write_file'),
    )
    assert.ok(writes.some((call) => /index\.html/.test(call.function.arguments)))
    const doc = buildCreateReplayLoopDocument(fixture, 'replay-doc-test-app')
    assert.ok(doc.phases.layout.llm[0]?.tool_calls.some((c) => c.function.name === 'read_file'))
    assert.ok(
      fixture.layout.completions.some((row) =>
        row.tools.some((tool) => tool.name === 'read_file'),
      ),
    )
  })

  it('mutes host TTS while the create replay lab is installed', () => {
    assert.equal(isHostTtsLabMuted(), false)
    installCreateReplayLab('expense-v1', { dev: true })
    assert.equal(isHostTtsLabMuted(), true)
    uninstallCreateReplay()
    assert.equal(isHostTtsLabMuted(), false)
  })

  it('create replay lab refuses to install when DEV and native are closed', () => {
    assert.equal(createReplayLabAllowed({ dev: false }), false)
    assert.throws(() => installCreateReplayLab('expense-v1', { dev: false }), /not allowed/)
  })

  it('throws when native setCreateReplayLab returns ok false', () => {
    const prev = globalThis.window
    globalThis.window = {
      dispatchEvent() {
        return true
      },
      SepzokAndroid: {
        createReplayLabAllowed: () => true,
        setCreateReplayLab: () => JSON.stringify({ ok: false, error: 'no asset' }),
      },
    } as unknown as typeof globalThis.window
    try {
      assert.throws(() => installCreateReplayLab('expense-v1', { dev: false }), /no asset/)
      assert.equal(isCreateReplayActive(), false)
    } finally {
      globalThis.window = prev
      uninstallCreateReplay()
    }
  })

  it('voxel-v1 writes island overlay, paints a catalog icon, and finishes', async () => {
    const fixture = loadCreateReplayFixture('voxel-v1')
    const pack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.voxel)
    assert.ok(pack)
    const files = starterFilesForReplay()
    const planned = await runCreateReplayPhase({
      fixture,
      phase: 'plan',
      files,
      harnessPack: pack,
    })
    assert.match(planned.workspace.files['index.html'] || '', /宫殿小岛/)
    assert.match(planned.workspace.files['main.js'] || '', /placeStamp/)
    assert.match(planned.workspace.files['main.js'] || '', /lookAt/)
    assert.doesNotMatch(planned.workspace.files['main.js'] || '', /three\.min\.js/)
    assert.equal(planned.workspace.finished, true)
    assert.equal(planned.workspace.meta.createPlan?.icon?.id, 'home')
    assert.equal(planned.workspace.meta.createPlan?.icon?.color, '#f0f5f2')
    assert.equal(planned.workspace.meta.createPlan?.icon?.background, '#0f766e')
    assert.equal(planned.workspace.meta.icon?.id, 'home')
    assert.equal(planned.workspace.meta.icon?.color, '#f0f5f2')
    assert.equal(planned.workspace.meta.icon?.background, '#0f766e')
    const booted = startCreateReplayFromQuery({
      dev: true,
      search: '?pocket-create-replay=voxel-v1',
    })
    assert.equal(booted?.id, 'voxel-v1')
    uninstallCreateReplay()
  })

  it('DEV query only starts when enabled and known', () => {
    assert.equal(
      startCreateReplayFromQuery({
        dev: false,
        search: '?pocket-create-replay=expense-v1',
      }),
      null,
    )
    assert.equal(readCreateReplayQuery('?pocket-create-replay=expense-v1'), 'expense-v1')
    assert.equal(readCreateReplayQuery('?pocket-create-replay=remix-v1'), 'remix-v1')
    assert.equal(readCreateReplayQuery('?pocket-create-replay=voxel-v1'), 'voxel-v1')
    assert.equal(
      readCreateReplayQuery('?pocket-create-replay=action-provide-v1'),
      'action-provide-v1',
    )
    assert.equal(
      readCreateReplayQuery('?pocket-create-replay=action-invoke-v1'),
      'action-invoke-v1',
    )
    assert.equal(readCreateReplayQuery('?pocket-create-replay=nope'), null)
    assert.equal(
      startCreateReplayFromQuery({
        dev: true,
        search: '?pocket-create-replay=nope',
      }),
      null,
    )
    assert.equal(
      startCreateReplayFromQuery({
        dev: true,
        search: '?pocket-create-replay=action-invoke-v1',
      }),
      null,
    )
  })
})

describe('createReplay action pair', { concurrency: false }, () => {
  afterEach(() => {
    uninstallCreateReplay()
    memory.clear()
  })

  it('provide fixture writes consume and set_meta write', async () => {
    const fixture = loadCreateReplayFixture('action-provide-v1')
    assert.equal(fixtureNeedsProvideConnection(fixture), false)
    const files = starterFilesForReplay()
    const planned = await runCreateReplayPhase({ fixture, phase: 'plan', files })
    assert.match(String(planned.workspace.files['plans/1.md'] || ''), /写下/)
    const layout = await runCreateReplayPhase({
      fixture,
      phase: 'layout',
      files: planned.workspace.files,
    })
    assert.match(layout.workspace.files['index.html'] || '', /记一条/)
    const js = layout.workspace.files['main.js'] || ''
    assert.match(js, /quickAction\.consume/)
    assert.doesNotMatch(js, /pkg:demo-action-provide/)
    assert.ok(layout.workspace.meta.quickActions?.some((row) => row.id === 'write'))
    assert.equal(layout.workspace.finished, true)
  })

  it('invoke fixture keeps a sentinel until subst', async () => {
    const fixture = loadCreateReplayFixture('action-invoke-v1')
    assert.equal(fixtureNeedsProvideConnection(fixture), true)
    const js = String(
      fixture.layout.completions[0]?.tools.find((tool) => tool.path === 'main.js')
        ?.contents || '',
    )
    assert.match(js, /capability\.invoke/)
    assert.match(js, new RegExp(ACTION_PROVIDE_CONNECTION_PLACEHOLDER))
    assert.doesNotMatch(js, /pkg:demo-action-provide/)
    assert.throws(
      () => installCreateReplayLab('action-invoke-v1', { dev: true }),
      /provideConnectionId/,
    )
    const wired = withActionInvokeProvideConnection(fixture, 'light:app-provide-1')
    assert.equal(fixtureNeedsProvideConnection(wired), false)
    const wiredJs = String(
      wired.layout.completions[0]?.tools.find((tool) => tool.path === 'main.js')
        ?.contents || '',
    )
    assert.match(wiredJs, /light:app-provide-1/)
    assert.doesNotMatch(wiredJs, new RegExp(ACTION_PROVIDE_CONNECTION_PLACEHOLDER))
    const meta = wired.layout.completions[0]?.tools.find((tool) => tool.name === 'set_meta')
      ?.arguments as { requestedCapabilities?: Array<{ connectionId?: string }> }
    assert.equal(meta?.requestedCapabilities?.[0]?.connectionId, 'light:app-provide-1')
    const installed = installCreateReplayLab('action-invoke-v1', {
      dev: true,
      provideConnectionId: 'light:app-provide-1',
    })
    assert.equal(installed.id, 'action-invoke-v1')
    assert.equal(isCreateReplayActive(), true)
  })

  it('fast action-pair e2e uses replay and a real grant click', () => {
    const src = readFileSync(
      join(
        here,
        '../../../e2e/guided-docs/flows/create-action-pair/index.js',
      ),
      'utf8',
    )
    assert.match(src, /action-provide-v1/)
    assert.match(src, /action-invoke-v1/)
    assert.match(src, /provideConnectionId/)
    assert.match(src, /typeCreateComposer/)
    assert.match(src, /confirmCreatePlanAfterReplay/)
    assert.doesNotMatch(src, /grantRequested/)
    assert.doesNotMatch(src, /POCKET_E2E_BYOK/)
    assert.doesNotMatch(src, /seedByok/)
  })
})
