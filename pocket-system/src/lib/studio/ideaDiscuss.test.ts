import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createEmptyApp } from '../db.ts'
import {
  createChoiceMessage,
  createImOpUser,
  createImResult,
  hasIdeaAdoptAfter,
} from './createImTurns.ts'
import {
  appendIdeaDiscussHint,
  applyIdeaCardWrite,
  buildIdeaDiscussHint,
  IDEA_DISCUSS_BLOCKED_TOOLS,
  isHostMakePrompt,
  isIdeaDiscussActive,
  isIdeaDiscussHint,
  latestCompletedIdea,
  planAdoptIdeaPersist,
  planIdeaCardWrite,
  shouldBlockAskAfterCreatePlanConfirm,
  hostAskBlockedByPhase,
  shouldBlockAskWhileWaitingCreatePlanConfirm,
  shouldBlockIdeaDiscussWrites,
  suggestIdeaBlockedByPlanMessage,
} from './ideaDiscuss.ts'
import { serializeCreatePlanMarkdown } from './createPlanMarkdown.ts'

function ideaCard(title: string, goal: string) {
  return createImResult('idea', `${title}\n${goal}`)
}

describe('idea discuss', () => {
  const emptyFiles = createEmptyApp('测试').files
  const landed = { 'index.html': '<html><body><h1>记一笔</h1></body></html>' }

  it('upserts the latest completed idea card, not the last visible row', () => {
    const first = ideaCard('喝水提醒', '每两小时提醒')
    const laterChat = {
      id: 'u1',
      role: 'user' as const,
      content: '加个倒计时',
      createdAt: 2,
      kind: 'chat' as const,
    }
    const planned = planIdeaCardWrite(
      [first, laterChat],
      '喝水倒计时',
      '到点提醒并倒数',
    )
    assert.equal(planned.action, 'upsert')
    if (planned.action !== 'upsert') return
    assert.equal(planned.id, first.id)
    assert.match(planned.message.content, /喝水倒计时/)
    const next = applyIdeaCardWrite(
      [first, laterChat],
      '喝水倒计时',
      '到点提醒并倒数',
    )
    assert.equal(next.filter((row) => row.kind === 'idea').length, 1)
    assert.equal(next[0]?.id, first.id)
    assert.match(next[0]?.content || '', /喝水倒计时/)
  })

  it('blocks writes while an empty starter has an unadopted idea', () => {
    const idea = ideaCard('喝水提醒', '每两小时提醒')
    const user = {
      id: 'u1',
      role: 'user' as const,
      content: '加个倒计时',
      createdAt: 2,
      kind: 'chat' as const,
    }
    const messages = [idea, user]
    assert.equal(
      isIdeaDiscussActive({ files: emptyFiles, messages }),
      true,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages,
        toolName: 'write_file',
      }),
      true,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages,
        toolName: 'update_idea',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages,
        adoptedThisLoop: true,
        toolName: 'write_file',
      }),
      true,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: landed,
        messages,
        toolName: 'write_file',
      }),
      false,
    )
  })

  it('unlocks after an adopt marker on the latest card', () => {
    const idea = ideaCard('喝水提醒', '每两小时提醒')
    const adopt = planAdoptIdeaPersist({
      ideaContent: idea.content,
      locale: 'zh-CN',
    })
    const messages = [idea, adopt]
    assert.equal(hasIdeaAdoptAfter(messages, idea.id), true)
    assert.equal(
      isIdeaDiscussActive({ files: emptyFiles, messages }),
      false,
    )
    const older = ideaCard('旧想法', '不要用这个')
    const newer = ideaCard('新想法', '用这个')
    const adoptOld = createChoiceMessage({
      content: '就用这个：旧想法',
      source: 'idea',
    })
    assert.equal(
      isIdeaDiscussActive({
        files: emptyFiles,
        messages: [older, adoptOld, newer],
      }),
      true,
    )
  })

  it('does not treat chip lucky as adopt', () => {
    const idea = ideaCard('喝水提醒', '每两小时提醒')
    const lucky = createImOpUser('idea', '再出个点子')
    assert.equal(
      isIdeaDiscussActive({
        files: emptyFiles,
        messages: [idea, lucky],
      }),
      true,
    )
  })

  it('appends a discuss hint without putting the title in a system prefix', () => {
    const idea = ideaCard('喝水提醒', '每两小时提醒')
    const hint = buildIdeaDiscussHint(idea.content, 'zh-CN')
    assert.match(hint, /喝水提醒/)
    assert.match(hint, /当前想法/)
    assert.match(hint, /update_idea/)
    assert.match(hint, /update_create_plan/)
    assert.match(hint, /发出需求/)
    assert.equal(isIdeaDiscussHint(hint), true)
    assert.equal(
      isIdeaDiscussHint('当前点子（还在讨论，不要写文件）：旧会话'),
      true,
    )
    const rows = appendIdeaDiscussHint(
      [{ role: 'user', content: '更早的一句' }],
      hint,
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[1]?.role, 'user')
    assert.match(String(rows[1]?.content), /喝水提醒/)
    assert.ok(IDEA_DISCUSS_BLOCKED_TOOLS.has('write_file'))
    assert.ok(latestCompletedIdea([idea]))
  })

  it('blocks empty-starter writes until the plan is confirmed', () => {
    const plan = {
      goal: '记花销',
      items: [{ id: 'a', label: '记一笔', status: 'todo' as const }],
      revision: 1,
      updatedAt: 1,
    }
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: plan,
        toolName: 'write_file',
        path: 'plans/1.md',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: plan,
        toolName: 'write_file',
        path: 'index.html',
      }),
      true,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: { ...plan, confirmedAt: 9 },
        toolName: 'write_file',
      }),
      true,
    )
    const usable = {
      ...plan,
      items: [
        { id: 'a', label: '记一笔', status: 'todo' as const },
        { id: 'b', label: '看合计', status: 'todo' as const },
      ],
    }
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: { ...usable, executeRequestedAt: 9 },
        toolName: 'write_file',
        path: 'index.html',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: { ...plan, executeRequestedAt: 9 },
        toolName: 'write_file',
        path: 'index.html',
      }),
      true,
    )
    // Thin execute: still allow plan docs so the model can finish the checklist.
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: { ...plan, executeRequestedAt: 9 },
        toolName: 'write_file',
        path: 'plans/1.md',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: {
          ...emptyFiles,
          'plans/1.md': serializeCreatePlanMarkdown(usable),
        },
        messages: [],
        createPlan: { ...plan, executeRequestedAt: 9 },
        toolName: 'write_file',
        path: 'index.html',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: { ...usable, confirmedAt: 9 },
        toolName: 'write_file',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: landed,
        messages: [],
        createPlan: plan,
        toolName: 'write_file',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: plan,
        toolName: 'update_create_plan',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: plan,
        toolName: 'set_meta',
      }),
      true,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: plan,
        toolName: 'set_meta',
        harnessPackId: 'official.voxel',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: plan,
        adoptedThisLoop: true,
        toolName: 'write_file',
      }),
      true,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        adoptedThisLoop: true,
        createPlan: {
          ...plan,
          items: [
            { id: 'a', label: '记一笔', status: 'todo' as const },
            { id: 'b', label: '看合计', status: 'todo' as const },
          ],
          confirmedAt: 9,
        },
        toolName: 'write_file',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: plan,
        toolName: 'write_file',
        harnessPackId: 'official.voxel',
      }),
      false,
    )
    assert.equal(
      shouldBlockIdeaDiscussWrites({
        files: emptyFiles,
        messages: [],
        createPlan: plan,
        toolName: 'write_file',
        harnessPackId: 'official.standalone',
      }),
      false,
    )
  })

  it('blocks ask_user after confirm while the app is still the empty starter', () => {
    const plan = {
      goal: '记花销',
      items: [
        { id: 'a', label: '加一笔', status: 'todo' as const },
        { id: 'b', label: '看合计', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 1,
      confirmedAt: 9,
    }
    assert.equal(
      shouldBlockAskAfterCreatePlanConfirm({
        files: emptyFiles,
        createPlan: plan,
      }),
      true,
    )
    assert.equal(
      shouldBlockAskAfterCreatePlanConfirm({
        files: landed,
        createPlan: plan,
      }),
      false,
    )
  })

  it('blocks ask_user while an unconfirmed plan is waiting on the empty starter', () => {
    const plan = {
      goal: '记花销',
      items: [
        { id: 'a', label: '加一笔', status: 'todo' as const },
        { id: 'b', label: '看合计', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 1,
    }
    assert.equal(
      shouldBlockAskWhileWaitingCreatePlanConfirm({
        files: emptyFiles,
        createPlan: plan,
      }),
      true,
    )
    assert.equal(
      shouldBlockAskWhileWaitingCreatePlanConfirm({
        files: emptyFiles,
        createPlan: { ...plan, confirmedAt: 9 },
      }),
      false,
    )
    assert.equal(
      shouldBlockAskWhileWaitingCreatePlanConfirm({
        files: landed,
        createPlan: plan,
      }),
      false,
    )
  })

  it('tells the model not to suggest_idea once a plan exists', () => {
    assert.match(suggestIdeaBlockedByPlanMessage('zh-CN'), /已经有计划/)
    assert.match(suggestIdeaBlockedByPlanMessage('zh-CN'), /不要 suggest_idea/)
    assert.match(suggestIdeaBlockedByPlanMessage('en'), /A plan already exists/)
    assert.match(suggestIdeaBlockedByPlanMessage('en'), /Do not suggest_idea/)
  })

  it('blocks all asks while an unconfirmed plan waits; modify only after confirm', () => {
    const make = ['studio.app.make', 'studio.ask.dismiss']
    const modify = ['studio.app.modify', 'studio.ask.dismiss']
    assert.equal(
      hostAskBlockedByPhase({
        purpose: 'choice',
        optionActions: make,
        waitingUnconfirmed: true,
        confirmedEmpty: false,
      }),
      true,
    )
    assert.equal(
      hostAskBlockedByPhase({
        purpose: 'choice',
        optionActions: modify,
        waitingUnconfirmed: true,
        confirmedEmpty: false,
      }),
      true,
    )
    assert.equal(
      hostAskBlockedByPhase({
        purpose: 'choice',
        optionActions: make,
        waitingUnconfirmed: false,
        confirmedEmpty: true,
      }),
      true,
    )
    assert.equal(
      hostAskBlockedByPhase({
        purpose: 'choice',
        optionActions: modify,
        waitingUnconfirmed: false,
        confirmedEmpty: true,
      }),
      false,
    )
    assert.equal(
      hostAskBlockedByPhase({
        purpose: 'plan',
        optionActions: make,
        waitingUnconfirmed: true,
        confirmedEmpty: false,
      }),
      true,
    )
    assert.equal(
      hostAskBlockedByPhase({
        purpose: 'choice',
        optionActions: modify,
        waitingUnconfirmed: false,
        confirmedEmpty: false,
      }),
      false,
    )
    const hint = buildIdeaDiscussHint('标题：喝水\n简介：到点提醒', 'zh-CN')
    assert.match(hint, /宿主按偏好自动开始做/)
    assert.doesNotMatch(hint, /ask_user\(purpose=choice\)/)
    assert.doesNotMatch(hint, /同一轮接着写应用文件/)
  })
})

describe('host make prompt', () => {
  it('opens only the usable start text, not the plan-first prompt', () => {
    assert.equal(
      isHostMakePrompt(
        '按这份计划开始做。立刻写应用文件。\n【工作区提示】先写 plans/1.md',
      ),
      true,
    )
    assert.equal(
      isHostMakePrompt('用户要开始做，但任务计划还不能勾。\n先写 plans/1.md'),
      false,
    )
  })
})
