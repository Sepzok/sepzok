import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { ChatMessage } from '../../types.ts'
import {
  applyCreatePlanUpdate,
  createPlanPatchFromToolArgs,
  createPlanItemPrompt,
  createPlanUnread,
  collapseCreatePlanCardText,
  createPlanCardLines,
  formatCreatePlanHint,
  formatCreatePlanOpenItemsMessage,
  formatCreatePlanToolReceipt,
  createMakePhase,
  hasUsableCreatePlan,
  createPlanFeatureItems,
  createPlanRegionGroups,
  isCreatePlanConfirmed,
  isCreateExecuteRequested,
  isCreateExecuting,
  createWorkPhase,
  sealCreatePlanExecuteIfReady,
  isCreatePlanChatConfirmAsk,
  isCreatePlanChatConfirmIntent,
  createPlanChatConfirmAsk,
  resolveCreatePlanChatConfirmAskAnswer,
  shouldFlushCreatePlanDraft,
  shouldRevealCreatePlanSurface,
  shouldHostMakeCreatePlan,
  seedOrRefreshUnconfirmedPlanFromIdea,
  createPlanCurrentItem,
  markCreatePlanSeen,
  sanitizeCreatePlanText,
  seedCreatePlan,
  seedCreatePlanOnApp,
  setCreatePlanItemStatus,
  addCreatePlanItem,
  removeCreatePlanItem,
  setCreatePlanItemLabel,
  formatCreatePlanCard,
  upsertCreatePlanMessage,
  applyCreatePlanOnApp,
  applyCreatePlanSubmitOnApp,
  setCreatePlanGoal,
  setCreatePlanName,
  setCreatePlanIcon,
  createPlanSubmitPending,
  markCreatePlanSubmitted,
  markCreatePlanConfirmed,
  applyCreatePlanIdentityToApp,
  applyCreatePrefOrientationOnApp,
  confirmCreatePlanOnApp,
  beginCreateMakingOnApp,
  keepCreateExecuteOnApp,
  mergePreservedCreatePlan,
  shouldReplaceCreatePlan,
  shouldBeginCreateMakingOnSend,
  formatCreatePlanSubmitPrompt,
  formatCreatePlanSubmitLog,
  formatCreatePlanStartPrompt,
  formatCreatePlanWriteFirstPrompt,
  formatCreatePlanConfirmChoice,
  formatCreatePlanConfirmTranscript,
  formatCreatePlanWriteFirstChoice,
  unconfirmedEmptyStarterFinishMessage,
  waitingForCreatePlanConfirm,
  createPlanItemsRestateText,
  createPlanSkipReasonError,
  createPlanNameStatus,
  createPlanIconTickStatus,
  createPlanPreviewTickStatus,
  markCreatePlanPreviewPassed,
  sealCreatePlanEdition,
  openNextCreatePlanEdition,
  openNextSealedCreatePlanOnApp,
  shouldOpenNextCreatePlanEditionOnModifySend,
  createPlanEdition,
  isCreatePlanEditionSealed,
  createPlanDisplayName,
  createPlanDisplayIcon,
  createPlanIconChangeGate,
  createPlanIconPaintKey,
  userPromptAllowsIconChange,
  shouldShowCreatePlanGoal,
  shouldShowCreatePlanMeta,
  planContentEqual,
  setCreatePlanGroupOpinions,
  setCreatePlanMetaOpinions,
  setCreatePlanNeedOpinions,
  createPlanHasOpenChecklist,
  createPlanFinishItemsBlock,
  createPlanIconFinishBlock,
  formatCreatePlanIconRequiredMessage,
  parseCreatePlanIcon,
  createPlanIconArgError,
  createPlanIconSchemaEchoNote,
  isCreatePlanIconIdAllowed,
  isCreatePlanIconReady,
  type CreatePlan,
} from './createPlan.ts'

import { seedCreatePlanLockedIcon } from './createPlan.ts'

describe('sanitizeCreatePlanText', () => {
  it('drops paths and tool names', () => {
    assert.equal(sanitizeCreatePlanText('改 index.html 和 write_file'), '改 和')
    assert.equal(sanitizeCreatePlanText('用 localStorage 记一笔'), '用 记一笔')
    assert.match(sanitizeCreatePlanText('用 localStorage 存历史'), /存历史/)
    assert.doesNotMatch(sanitizeCreatePlanText('用 localStorage 存历史'), /localStorage/)
    assert.doesNotMatch(
      sanitizeCreatePlanText('列表显示客户名称'),
      /localStorage|index\.html|write_file/,
    )
  })
})

describe('createPlan identity on the floor', () => {
  it('fills an empty plan name from the app name and hides a duplicated goal', () => {
    const seeded = seedCreatePlan({ text: '记一笔想买的物品和预算' })
    assert.ok(seeded)
    const plan = {
      ...seeded,
      name: undefined,
      goal: '记一笔想买的物品和预算',
      items: [
        { id: 'first', label: '记一笔想买的物品和预算', status: 'todo' as const },
      ],
      groups: [
        {
          id: 'features',
          kind: 'region' as const,
          title: '功能',
          items: [
            { id: 'first', label: '记一笔想买的物品和预算', status: 'todo' as const },
          ],
        },
      ],
    }
    assert.equal(createPlanDisplayName(plan, '购物比价单'), '购物比价单')
    assert.equal(shouldShowCreatePlanGoal(plan, '购物比价单'), false)
    assert.equal(
      createPlanDisplayIcon(plan, { kind: 'catalog', id: 'cart' })?.id,
      'cart',
    )
    const skipped = { ...plan, iconStatus: 'dropped' as const }
    assert.equal(
      createPlanDisplayIcon(skipped, { kind: 'catalog', id: 'cart' })?.id,
      'cart',
    )
    assert.equal(createPlanIconTickStatus(skipped), 'todo')
  })

  it('drops a goal that only repeats the first step, and does not restore it', () => {
    const seeded = seedCreatePlan({ text: '购物比价单' })
    assert.ok(seeded)
    const duplicate = applyCreatePlanUpdate(seeded, {
      goal: '记一笔想买的物品和预算',
      items: [
        { label: '记一笔想买的物品和预算' },
        { label: '逛店时记下各店价格' },
      ],
      replace: true,
    })
    assert.equal(duplicate.goal, '')
    assert.equal(shouldShowCreatePlanGoal(duplicate, '购物比价单'), false)
    const again = applyCreatePlanUpdate(duplicate, {
      items: duplicate.items.map((row) => ({ id: row.id, status: row.status })),
    })
    assert.equal(again.goal, '')
  })

  it('keeps a distinct goal when later patches omit it', () => {
    const seeded = seedCreatePlan({ text: '购物比价单' })
    assert.ok(seeded)
    const withGoal = applyCreatePlanUpdate(seeded, {
      goal: '家庭记账',
      items: [{ label: '加一笔' }, { label: '看合计' }],
      replace: true,
    })
    assert.equal(withGoal.goal, '家庭记账')
    const ticked = applyCreatePlanUpdate(withGoal, {
      items: [{ id: withGoal.items[0]?.id, status: 'done' }],
    })
    assert.equal(ticked.goal, '家庭记账')
    assert.equal(ticked.items[0]?.status, 'done')
  })
})

describe('seedCreatePlan', () => {
  it('does not use a comma-clause request as the seeded name', () => {
    const plan = seedCreatePlan({
      text: '记每天花销，能加一笔、按分类看合计',
    })
    assert.ok(plan)
    assert.equal(plan.name, undefined)
    assert.match(plan.goal, /记每天花销/)
  })

  it('seeds a short name without inventing checklist rows', () => {
    const plan = seedCreatePlan({
      text: '随手账\n记下花销，能加一笔和看合计',
    })
    assert.ok(plan)
    assert.equal(plan.name, '随手账')
    assert.equal(plan.items.length, 0)
    assert.equal(hasUsableCreatePlan(plan), false)
    assert.equal(plan.revision, 1)
    assert.equal(plan.seenRevision, 1)
    assert.equal(plan.submittedRevision, 1)
    assert.equal(createPlanSubmitPending(plan), false)
    assert.equal(plan.icon, undefined)
    assert.equal(plan.confirmedAt, undefined)
  })

  it('seeds from a brief recap without splitting it into checklist rows', () => {
    const plan = seedCreatePlan({
      recap: '做个记花销，能加一笔看合计',
      text: '记花销，能加一笔和看合计',
    })
    assert.ok(plan)
    assert.match(plan.name || plan.goal, /记花销/)
    assert.equal(plan.items.length, 0)
    assert.equal(hasUsableCreatePlan(plan), false)
  })

  it('seeds a name-only plan from a short direct send', () => {
    const plan = seedCreatePlan({ text: '番茄钟' })
    assert.ok(plan)
    assert.equal(plan.goal, '番茄钟')
    assert.equal(plan.name, '番茄钟')
    assert.equal(plan.items.length, 0)
    assert.equal(hasUsableCreatePlan(plan), false)
  })

  it('returns null when nothing usable remains', () => {
    assert.equal(seedCreatePlan({ text: 'write_file index.html' }), null)
  })

  it('does not clip a long spoken sentence into a half phrase', () => {
    const plan = seedCreatePlan({
      text: '请做一个轻量本地应用：做个系统剪贴板管理。',
    })
    assert.ok(plan)
    const blob = [plan.name, plan.goal, ...plan.items.map((row) => row.label)].join('\n')
    assert.match(blob, /剪贴板/)
    assert.doesNotMatch(blob, /做个系统剪$/)
    assert.equal(blob.includes('做个系统剪') && !blob.includes('剪贴板'), false)
  })

  it('keeps 存历史 after stripping localStorage', () => {
    const plan = seedCreatePlan({ text: '用 localStorage 存历史' })
    assert.ok(plan)
    assert.match([plan.name, plan.goal].join(''), /存历史/)
  })

  it('does not split the pitch into checklist rows', () => {
    const text = '一键检测系统信息并总览展示，复制检测结果'
    const plan = seedCreatePlan({ text })
    assert.ok(plan)
    assert.equal(plan.items.length, 0)
    assert.equal(plan.items.filter((row) => row.label === text).length, 0)
    assert.equal(hasUsableCreatePlan(plan), false)
  })

  it('uses a short name without make-pref words', () => {
    const plan = seedCreatePlan({
      text: '就用这个：气球负压收集。按住吸气，松手下沉',
    })
    assert.ok(plan)
    assert.equal(plan.name, '气球负压收集')
    assert.equal(plan.items.length, 0)
    assert.equal(hasUsableCreatePlan(plan), false)
    assert.doesNotMatch(plan.name || '', /竖起手机|竖着玩/)
    const glued = seedCreatePlan({ text: '气球负压收集 竖起手机' })
    assert.ok(glued)
    assert.doesNotMatch(glued.name || glued.goal, /竖起手机/)
  })

  it('asks to write the task plan when the seed has no steps', () => {
    const plan = seedCreatePlan({
      text: '就用这个：气球负压收集。按住吸气，松手下沉',
    })
    assert.match(formatCreatePlanStartPrompt(plan), /先写 plans\/1\.md/)
    assert.match(formatCreatePlanStartPrompt(plan), /不要再写第二份计划/)
    assert.match(formatCreatePlanStartPrompt(plan), /气球负压收集/)
    assert.doesNotMatch(formatCreatePlanStartPrompt(plan), /ask_user\(purpose=choice\)/)
    assert.doesNotMatch(formatCreatePlanStartPrompt(plan), /立刻写应用文件/)
    assert.doesNotMatch(formatCreatePlanStartPrompt(plan), /做出可玩的第一版/)
  })

  it('treats punctuation-sliced pitch labels as a restatement', () => {
    assert.equal(
      createPlanItemsRestateText(
        ['按住吸气', '松手下沉'],
        '按住吸气，松手下沉',
      ),
      true,
    )
  })
})

describe('create plan provide/invoke flags', () => {
  it('copies provideActions and invokeActions onto a usable plan and reveals the plan page', () => {
    const plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        plan: ['暴露记一笔给其它应用调用', '打开就能记'],
        name: '随手记',
        provideActions: true,
        invokeActions: [
          { connectionId: 'pkg:notes', name: 'write', label: '记一笔' },
        ],
      }),
    )
    assert.equal(hasUsableCreatePlan(plan), true)
    assert.equal(plan.provideActions, true)
    assert.deepEqual(plan.invokeActions, [
      { connectionId: 'pkg:notes', name: 'write', label: '记一笔' },
    ])
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: false,
        usable: true,
        confirmed: false,
        surface: 'process',
      }),
      true,
    )
    const hint = formatCreatePlanHint(plan, 'zh-CN')
    assert.match(hint, /已勾可供调用/)
    assert.match(hint, /记一笔/)
    assert.match(hint, /invokeActions/)
    assert.match(hint, /capability\.invoke/)
  })

  it('does not treat chips-only as a usable plan', () => {
    const plan = applyCreatePlanUpdate(null, {
      provideActions: true,
      invokeActions: [{ connectionId: 'pkg:notes', name: 'write' }],
    })
    assert.equal(hasUsableCreatePlan(plan), false)
  })

  it('overlays draft invoke keys onto an unwritten plan hint', () => {
    const hint = formatCreatePlanHint(null, 'zh-CN', {
      invokeActions: [
        {
          connectionId: 'pkg:moments',
          name: 'excerpt',
          label: '一句话摘录',
        },
      ],
    })
    assert.match(hint, /一句话摘录/)
    assert.match(hint, /invokeActions/)
    assert.match(hint, /capability\.invoke/)
    assert.doesNotMatch(hint, /做出可玩的第一版/)
    const unlabeled = formatCreatePlanHint(null, 'zh-CN', {
      invokeActions: [{ connectionId: 'pkg:moments', name: 'excerpt' }],
      actionHints: '调用动作：片刻留痕 / 一句话摘录。写成计划验收句',
    })
    assert.match(unlabeled, /一句话摘录/)
    assert.doesNotMatch(unlabeled, /做出可玩的第一版/)
  })
})

describe('formatCreatePlanCard', () => {
  it('omits goal when it restates the first item or the joined items', () => {
    const first = {
      goal: '记一笔',
      items: [
        { id: 'a', label: '记一笔', status: 'todo' as const },
        { id: 'b', label: '按月翻页', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 1,
    }
    assert.deepEqual(createPlanCardLines(first), ['记一笔', '按月翻页'])
    assert.equal(formatCreatePlanCard(first), '记一笔\n按月翻页')

    const joined = {
      goal: '记一笔，按月翻页',
      items: [
        { id: 'a', label: '记一笔', status: 'todo' as const },
        { id: 'b', label: '按月翻页', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 1,
    }
    assert.deepEqual(createPlanCardLines(joined), ['记一笔', '按月翻页'])
    assert.doesNotMatch(formatCreatePlanCard(joined), /记一笔，按月翻页/)
  })

  it('drops a joined item when the other items already cover it', () => {
    const joined = '一键检测系统信息并总览展示，复制检测结果'
    const plan = {
      goal: joined,
      items: [
        { id: 'all', label: joined, status: 'todo' as const },
        { id: 'a', label: '一键检测系统信息并总览展示', status: 'todo' as const },
        { id: 'b', label: '复制检测结果', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 1,
    }
    assert.deepEqual(createPlanCardLines(plan), [
      '一键检测系统信息并总览展示',
      '复制检测结果',
    ])
    assert.equal(formatCreatePlanCard(plan).includes(joined), false)
    const next = applyCreatePlanUpdate(null, {
      replace: true,
      goal: joined,
      items: plan.items,
    })
    assert.deepEqual(
      next.items.map((row) => row.label),
      ['一键检测系统信息并总览展示', '复制检测结果'],
    )
    assert.equal(formatCreatePlanCard(next).includes(joined), false)
  })

  it('omits a wrapper recap that already contains the split items', () => {
    const plan = seedCreatePlan({
      recap: '做一个记花销小工具，能加一笔和看合计',
      text: '记花销，能加一笔和看合计',
    })
    assert.ok(plan)
    assert.equal(plan.items.length, 0)
    assert.equal(hasUsableCreatePlan(plan), false)
    assert.match(plan.name || plan.goal, /记花销/)
  })

  it('drops a filler item when the other items already sit inside it', () => {
    const next = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        plan: ['做一个记花销小工具，能加一笔和看合计', '加一笔', '看合计'],
      }),
    )
    const card = formatCreatePlanCard(next)
    assert.doesNotMatch(card, /做一个记花销小工具/)
    assert.match(card, /加一笔/)
    assert.match(card, /看合计/)
    assert.deepEqual(createPlanCardLines(next), ['加一笔', '看合计'])
  })

  it('keeps a distinct goal that the items do not restate', () => {
    const plan = {
      goal: '家庭记账',
      items: [
        { id: 'a', label: '加一笔', status: 'todo' as const },
        { id: 'b', label: '看合计', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 1,
    }
    assert.deepEqual(createPlanCardLines(plan), ['家庭记账', '加一笔', '看合计'])
  })

  it('keeps two items when one is only a substring of the other', () => {
    const plan = {
      goal: '看合计',
      items: [
        { id: 'a', label: '看合计', status: 'todo' as const },
        { id: 'b', label: '看合计图表', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 1,
    }
    assert.deepEqual(createPlanCardLines(plan), ['看合计', '看合计图表'])
  })

  it('folds a stale doubled message when live plan is missing', () => {
    const doubled = '记一笔\n按月翻页\n记一笔\n按月翻页'
    assert.equal(collapseCreatePlanCardText(doubled), '记一笔\n按月翻页')
    assert.equal(formatCreatePlanCard(null, doubled), '记一笔\n按月翻页')
    const wrapped =
      '做一个记花销小工具，能加一笔和看合计\n加一笔\n看合计'
    assert.equal(collapseCreatePlanCardText(wrapped), '加一笔\n看合计')
    assert.equal(formatCreatePlanCard(undefined, wrapped), '加一笔\n看合计')
  })
})

describe('seedCreatePlanOnApp', () => {
  it('source never writes items:[] into createPlan', () => {
    const src = readFileSync(
      new URL('./createPlanOnApp.ts', import.meta.url),
      'utf8',
    )
    const start = src.lastIndexOf(
      '/**',
      src.indexOf('export function seedCreatePlanOnApp'),
    )
    const end = src.indexOf('\nexport function shouldBeginCreateMakingOnSend', start)
    assert.ok(start >= 0 && end > start)
    const body = src.slice(start, end)
    assert.match(body, /stamp app\.name only/i)
    assert.doesNotMatch(body, /applyCreatePlanOnApp/)
    assert.doesNotMatch(body, /createPlan:\s*/)
    assert.doesNotMatch(body, /items:\s*\[\]/)
  })

  it('does not overwrite an existing plan', () => {
    const first = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        plan: ['记一笔', '看合计'],
        name: '记花销',
      }),
    )
    const app = { createPlan: first, name: '记花销' }
    const next = seedCreatePlanOnApp(app, { text: '别的' })
    assert.equal(next, app)
  })

  it('stamps app.name only — never installs an empty checklist as createPlan', () => {
    const app: { messages: ChatMessage[]; name: string; createPlan?: CreatePlan } = {
      messages: [],
      name: '未命名应用',
    }
    const next = seedCreatePlanOnApp(app, { text: '记花销' })
    assert.equal(next.createPlan, undefined)
    assert.equal(next.messages.length, 0)
    assert.equal(next.name, '记花销')
    const again = seedCreatePlanOnApp(next, { text: '别的' })
    assert.equal(again, next)
  })
})

describe('shouldBeginCreateMakingOnSend', () => {
  it('stamps a name on empty-starter send without inventing a thin createPlan', () => {
    assert.equal(
      shouldBeginCreateMakingOnSend({ emptyStarter: true }),
      true,
    )
    assert.equal(
      shouldBeginCreateMakingOnSend({
        emptyStarter: true,
        ideaDiscussActive: true,
      }),
      false,
    )
    assert.equal(
      shouldBeginCreateMakingOnSend({ emptyStarter: true, asIdea: true }),
      false,
    )
    assert.equal(
      shouldBeginCreateMakingOnSend({ emptyStarter: true, asModify: true }),
      false,
    )
    assert.equal(
      shouldBeginCreateMakingOnSend({
        emptyStarter: true,
        createPlan: { goal: '记花销', items: [], revision: 1, updatedAt: 1, executeRequestedAt: 9 },
      }),
      false,
    )
    const unnamed: { name: string; createPlan?: CreatePlan } = { name: '未命名应用' }
    const started = beginCreateMakingOnApp(
      unnamed,
      '记花销，能加一笔和看合计',
      12,
    )
    assert.equal(started.createPlan, undefined)
    assert.match(started.name, /记花销/)
    assert.equal(hasUsableCreatePlan(started.createPlan), false)
    const again = beginCreateMakingOnApp(started, '别的', 13)
    assert.equal(again.createPlan, undefined)
    const clockPlan: CreatePlan = {
      goal: '记花销',
      items: [
        { id: 'a', label: '记一笔', status: 'todo' },
        { id: 'b', label: '看合计', status: 'todo' },
      ],
      revision: 1,
      updatedAt: 1,
    }
    const clocked = beginCreateMakingOnApp(
      {
        name: '未命名应用',
        updatedAt: 1,
        createPlan: clockPlan,
      },
      '记花销',
      12,
    )
    assert.ok(clocked.createPlan?.confirmedAt)
    assert.equal(clocked.updatedAt, 12)
    assert.equal(
      shouldReplaceCreatePlan(
        {
          goal: '记花销',
          items: [
            { id: 'a', label: '记一笔', status: 'todo' },
            { id: 'b', label: '看合计', status: 'todo' },
          ],
          revision: 1,
          updatedAt: 1,
        },
        { goal: '记花销', items: [], revision: 2, updatedAt: 2 },
      ),
      false,
    )
    const merged = mergePreservedCreatePlan(
      { goal: '', items: [], revision: 1, updatedAt: 1, executeRequestedAt: 9 },
      { goal: '记花销', items: [], revision: 2, updatedAt: 2 },
    )
    assert.equal(merged?.executeRequestedAt, 9)
    assert.equal(hasUsableCreatePlan(merged), false)
    const kept = keepCreateExecuteOnApp(
      {
        id: 'a1',
        createPlan: {
          goal: '',
          items: [],
          revision: 1,
          updatedAt: 1,
          executeRequestedAt: 9,
        },
      },
      {
        id: 'a1',
        createPlan: { goal: '记花销', items: [], revision: 2, updatedAt: 2 },
      },
    )
    assert.equal(kept.createPlan?.executeRequestedAt, 9)
    assert.equal(kept.createPlan?.goal, '记花销')
    assert.equal(
      applyCreatePlanOnApp(
        {
          createPlan: {
            goal: '记花销',
            items: [
              { id: 'a', label: '记一笔', status: 'todo' as const },
              { id: 'b', label: '看合计', status: 'todo' as const },
            ],
            revision: 1,
            updatedAt: 1,
          },
        },
        undefined,
      ).createPlan?.items.length,
      2,
    )
    assert.equal(
      applyCreatePlanOnApp({ createPlan: undefined }, {
        goal: '记花销',
        items: [],
        revision: 1,
        updatedAt: 1,
      }).createPlan,
      undefined,
    )
  })

  it('hydrates through the same replace gate as host writes', async () => {
    const { serializeCreatePlanMarkdown } = await import('./createPlanMarkdown.ts')
    const { hydrateCreatePlanFromFiles } = await import('./planSync.ts')
    const usable = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        name: '记花销',
        plan: ['记一笔', '看合计'],
      }),
    )
    const thinFile = {
      'plans/1.md': '---\nname: 记花销\n---\n\n# 记花销\n',
    }
    const kept = hydrateCreatePlanFromFiles(thinFile, usable)
    assert.equal(hasUsableCreatePlan(kept), true)
    assert.ok(
      createPlanFeatureItems(kept).some((row) => row.label.includes('记一笔')),
    )
    const fromFile = hydrateCreatePlanFromFiles(
      { 'plans/1.md': serializeCreatePlanMarkdown(usable) },
      undefined,
    )
    assert.equal(hasUsableCreatePlan(fromFile), true)
  })

  it('does not let a meta-only snapshot wipe a usable checklist', () => {
    const usable = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        name: '记一条',
        plan: ['本页能写下并记下句子', '其它应用送来一句时列入已记下'],
      }),
    )
    const thin = {
      goal: '',
      items: [] as { id: string; label: string; status: 'todo' }[],
      name: '记一条',
      description: '简介',
      revision: usable.revision + 1,
      updatedAt: usable.updatedAt + 1,
    }
    const merged = mergePreservedCreatePlan(usable, thin)
    assert.equal(hasUsableCreatePlan(merged), true)
    assert.ok(
      createPlanFeatureItems(merged).some((row) =>
        row.label.includes('本页能写下'),
      ),
    )
    assert.equal(merged?.description, '简介')
    const onApp = applyCreatePlanOnApp({ createPlan: usable }, thin)
    assert.equal(hasUsableCreatePlan(onApp.createPlan), true)
    assert.ok(
      createPlanFeatureItems(onApp.createPlan).some((row) =>
        row.label.includes('本页能写下'),
      ),
    )
    assert.equal(onApp.createPlan?.description, '简介')
  })

  it('keeps a usable draft when a higher-revision thin plan arrives', () => {
    const usable = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        name: '记一条',
        plan: ['本页能写下并记下句子', '其它应用送来一句时列入已记下'],
      }),
    )
    const thin = {
      goal: '',
      items: [] as { id: string; label: string; status: 'todo' }[],
      name: '记一条',
      revision: usable.revision + 5,
      updatedAt: usable.updatedAt + 5,
    }
    assert.equal(shouldFlushCreatePlanDraft(usable, thin), true)
    assert.equal(shouldFlushCreatePlanDraft(thin, usable), false)
  })
})

describe('createPlanPatchFromToolArgs', () => {
  it('seeds from a plan string the model actually sent', () => {
    const patch = createPlanPatchFromToolArgs({
      plan: '【这版要有】\n- 一键检测系统信息并总览展示\n- 复制检测结果',
    })
    assert.equal(patch.replace, true)
    assert.match(patch.goal || '', /检测|总览|复制/)
    assert.doesNotMatch(patch.goal || '', /^[、【]/)
    assert.ok((patch.items?.length ?? 0) >= 2)
    const next = applyCreatePlanUpdate(null, patch)
    assert.equal(hasUsableCreatePlan(next), true)
  })

  it('seeds from a plan string array', () => {
    const patch = createPlanPatchFromToolArgs({
      plan: ['一键检测系统信息', '总览展示设备详情', '支持复制文本分享'],
    })
    const next = applyCreatePlanUpdate(null, patch)
    assert.equal(hasUsableCreatePlan(next), true)
    assert.ok(next.items.length >= 2)
  })

  it('keeps goal/items when those fields are present', () => {
    const patch = createPlanPatchFromToolArgs({
      goal: '记花销',
      items: [{ id: 'add', label: '加上一笔' }],
      plan: '这段应被忽略',
    })
    assert.equal(patch.goal, '记花销')
    assert.equal(patch.items?.[0]?.label, '加上一笔')
  })

  it('does not invent a plan from tech-only text', () => {
    const patch = createPlanPatchFromToolArgs({
      plan: 'write_file index.html',
    })
    const next = applyCreatePlanUpdate(null, patch)
    assert.equal(hasUsableCreatePlan(next), false)
  })

  it('accepts a markdown checklist without id or status', () => {
    const patch = createPlanPatchFromToolArgs({
      plan: '- [ ] 读取剪贴板\n- [x] 保存历史',
    })
    assert.ok((patch.items?.length ?? 0) >= 2)
    assert.equal(patch.items?.[0]?.label, '读取剪贴板')
    assert.equal(patch.items?.[1]?.status, 'done')
    const next = applyCreatePlanUpdate(null, patch)
    assert.equal(hasUsableCreatePlan(next), true)
  })

  it('accepts a short prose plan as one item', () => {
    const patch = createPlanPatchFromToolArgs({
      plan: '读取剪贴板，保存历史',
    })
    const next = applyCreatePlanUpdate(null, patch)
    assert.equal(hasUsableCreatePlan(next), false)
    assert.equal(patch.items?.length, 1)
    assert.equal(patch.items?.[0]?.label, '读取剪贴板，保存历史')
  })

  it('accepts a string array and title objects', () => {
    const fromList = createPlanPatchFromToolArgs({
      items: ['读取剪贴板', '保存历史'],
    })
    assert.deepEqual(
      fromList.items?.map((row) => row.label),
      ['读取剪贴板', '保存历史'],
    )
    const fromTitle = createPlanPatchFromToolArgs({
      items: [{ title: '读取剪贴板' }, { name: '空态' }, { text: '保存' }],
    })
    assert.equal(fromTitle.items?.[0]?.label, '读取剪贴板')
    assert.equal(fromTitle.items?.[1]?.label, '空态')
    assert.equal(fromTitle.items?.[2]?.label, '保存')
  })

  it('keeps an existing plan when a bad patch cleans to empty', () => {
    const seeded = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    const next = applyCreatePlanUpdate(seeded, {
      replace: true,
      items: [{ label: 'write_file' }],
    })
    assert.equal(hasUsableCreatePlan(next), true)
    assert.deepEqual(
      next.items.map((row) => row.label),
      ['加一笔', '看合计'],
    )
  })
})

describe('applyCreatePlanUpdate', () => {
  it('replaces items and bumps revision without touching seenRevision', () => {
    const seeded = seedCreatePlan({ text: '记花销，加一笔' })
    assert.ok(seeded)
    const next = applyCreatePlanUpdate(seeded, {
      replace: true,
      goal: '记花销',
      items: [
        { id: 'add', label: '加上一笔', status: 'doing' },
        { id: 'sum', label: '看合计', status: 'todo' },
      ],
      outOfScope: ['和别人对账'],
    })
    assert.equal(next.revision, 2)
    assert.equal(next.seenRevision, 1)
    assert.equal(next.submittedRevision, 2)
    assert.equal(createPlanSubmitPending(next), false)
    assert.equal(next.goal, '记花销')
    assert.deepEqual(
      next.items.map((row) => row.status),
      ['doing', 'todo'],
    )
    assert.deepEqual(next.outOfScope, ['和别人对账'])
    assert.equal(createPlanUnread(next), true)
  })

  it('patches by id and strips tech words', () => {
    const seeded = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({ plan: ['记一笔', '看合计'] }),
    )
    const id = seeded.items[0]?.id
    const next = applyCreatePlanUpdate(seeded, {
      items: [{ id, label: 'write_file 记一笔', status: 'done' }],
    })
    assert.equal(next.items[0]?.status, 'done')
    assert.equal(next.items[0]?.label.includes('write_file'), false)
    assert.match(next.items[0]?.label || '', /记一笔|花销/)
  })

  it('ticks by label or by treating the label as id, without minting a new row', () => {
    const seeded = applyCreatePlanUpdate(null, {
      items: [
        { label: '加一笔', status: 'todo' },
        { label: '看合计', status: 'todo' },
      ],
      name: '随手账',
    })
    const firstId = seeded.items[0]?.id
    const byLabel = applyCreatePlanUpdate(seeded, {
      items: [{ label: '加一笔', status: 'done' }],
    })
    assert.equal(byLabel.items.length, 2)
    assert.equal(byLabel.items[0]?.id, firstId)
    assert.equal(byLabel.items[0]?.status, 'done')
    assert.equal(byLabel.items[1]?.status, 'todo')

    const byIdAsLabel = applyCreatePlanUpdate(seeded, {
      items: [{ id: '看合计', status: 'done' }],
    })
    assert.equal(byIdAsLabel.items.length, 2)
    assert.equal(byIdAsLabel.items[1]?.label, '看合计')
    assert.equal(byIdAsLabel.items[1]?.status, 'done')
    assert.equal(byIdAsLabel.items[0]?.status, 'todo')
  })

  it('keeps done when the same plan phrases are sent again', () => {
    const seeded = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        plan: ['加一笔', '看合计'],
        name: '随手账',
      }),
    )
    const ticked = applyCreatePlanUpdate(seeded, {
      items: [{ label: '加一笔', status: 'done' }],
    })
    assert.equal(ticked.items[0]?.status, 'done')
    const again = applyCreatePlanUpdate(
      ticked,
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    assert.deepEqual(
      again.items.map((row) => row.label),
      ticked.items.map((row) => row.label),
    )
    assert.deepEqual(
      again.items.map((row) => row.id),
      ticked.items.map((row) => row.id),
    )
    assert.equal(again.items[0]?.status, 'done')
    assert.equal(again.items[1]?.status, 'todo')
  })

  it('puts ids and a copyable tick example on the tool receipt', () => {
    const plan = applyCreatePlanUpdate(null, {
      items: [
        { label: '加一笔', status: 'todo' },
        { label: '看合计', status: 'todo' },
      ],
    })
    const receipt = formatCreatePlanToolReceipt(plan)
    assert.match(receipt, /已更新这版要有（2 项）/)
    assert.match(receipt, /"id":/)
    assert.match(receipt, /打勾：update_create_plan/)
    assert.match(receipt, /"status":"done"/)
  })
})

describe('create plan helpers', () => {
  it('marks seen and formats a hint without tool-name UI copy', () => {
    const seeded = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    const dirty = applyCreatePlanUpdate(seeded, {
      items: [{ id: seeded.items[0]?.id, status: 'doing' }],
    })
    const seen = markCreatePlanSeen(dirty)
    assert.equal(createPlanUnread(seen), false)
    assert.equal(hasUsableCreatePlan(seen), true)
    const hint = formatCreatePlanHint(seen)
    assert.match(hint, /plans\/1\.md/)
    assert.match(hint, /update_create_plan/)
    assert.match(hint, /还没确定/)
    assert.match(hint, /加一笔/)
    assert.doesNotMatch(hint, /studio\.app\.make/)
    assert.doesNotMatch(hint, /ask_user\(purpose=choice\)/)
    assert.match(hint, /点子、计划和代码已经有了/)
    assert.match(hint, /不要 suggest_idea/)
    assert.doesNotMatch(hint, /做成一条就勾完成/)
    const confirmedHint = formatCreatePlanHint(markCreatePlanConfirmed(seen))
    assert.match(confirmedHint, /"id"/)
    assert.match(confirmedHint, /打勾：update_create_plan/)
    assert.match(confirmedHint, /做成一条就勾完成/)
    assert.match(confirmedHint, /点子、计划和代码已经有了/)
    assert.match(hint, /每个应用都要有目录图标/)
    assert.doesNotMatch(hint, /写法和平时列待办|Markdown|【这版要有】|- \[/)
    const emptyHint = formatCreatePlanHint(null)
    assert.match(emptyHint, /update_create_plan/)
    assert.match(emptyHint, /plans\/1\.md/)
    assert.match(emptyHint, /"color"/)
    assert.match(emptyHint, /"background"/)
    assert.doesNotMatch(emptyHint, /做出可玩的第一版/)
    assert.doesNotMatch(emptyHint, /点子、计划和代码已经有了/)
    assert.doesNotMatch(emptyHint, /不用图标|Skip icon/)
    assert.doesNotMatch(emptyHint, /写法和平时列待办|Markdown|【这版要有】/)
    assert.equal(createPlanItemPrompt('drop', '分类'), '先不要「分类」')
    assert.equal(createPlanItemPrompt('focus', '分类'), '先做「分类」')
    const dropped = setCreatePlanItemStatus(
      seen,
      seen.items[0]!.id,
      'dropped',
      '本版不做',
    )
    assert.equal(dropped.items[0]?.status, 'dropped')
    assert.equal(createPlanCurrentItem(null), null)
    assert.equal(createPlanCurrentItem(dirty)?.status, 'doing')
    const onlyTodo = applyCreatePlanUpdate(seeded, {
      items: [{ id: seeded.items[0]?.id, status: 'todo' }],
    })
    assert.equal(createPlanCurrentItem(onlyTodo)?.status, 'todo')
  })

  it('adds, edits, and removes items like a todo list', () => {
    const seeded = seedCreatePlan({ text: '记花销' })
    assert.ok(seeded)
    const added = addCreatePlanItem(seeded, '按月翻页')
    assert.ok(added.items.some((row) => row.label === '按月翻页'))
    const id = added.items.find((row) => row.label === '按月翻页')?.id
    assert.ok(id)
    const renamed = setCreatePlanItemLabel(added, id, '按月查看')
    assert.equal(
      renamed.items.find((row) => row.id === id)?.label,
      '按月查看',
    )
    const removed = removeCreatePlanItem(renamed, id)
    assert.equal(
      removed.items.some((row) => row.id === id),
      false,
    )
  })

  it('stores identity on the plan without writing a transcript card', () => {
    const seeded = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销' }),
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    assert.match(formatCreatePlanCard(seeded), /记花销|加一笔/)
    const added = addCreatePlanItem(seeded, '按月翻页')
    const first = upsertCreatePlanMessage([], added)
    assert.equal(first.length, 1)
    const cardHost: { messages: ChatMessage[]; createPlan?: CreatePlan } = {
      messages: first,
    }
    const applied = applyCreatePlanOnApp(cardHost, added)
    assert.equal(applied.messages?.length, 1)
    assert.equal(applied.createPlan, added)
    const renamed = setCreatePlanGoal(seeded, '记一笔花销')
    assert.equal(renamed.goal, '记一笔花销')
    assert.equal(createPlanSubmitPending(renamed), true)
  })

  it('submit logs a compact status snapshot without a second plan card', () => {
    const seeded = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销' }),
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    const added = addCreatePlanItem(seeded, '按月翻页')
    assert.equal(createPlanSubmitPending(added), true)
    const prompt = formatCreatePlanSubmitPrompt(added)
    assert.match(prompt, /用户改了这版要有的清单/)
    assert.match(prompt, /按月翻页/)
    assert.doesNotMatch(prompt, /update_create_plan/)
    const log = formatCreatePlanSubmitLog(added, '已改计划')
    assert.match(log, /按月翻页/)
    assert.ok(log.endsWith('已改计划'))
    const submitHost: { messages: ChatMessage[]; createPlan?: CreatePlan } = {
      messages: [],
    }
    const withCard = applyCreatePlanOnApp(submitHost, added)
    const submitted = applyCreatePlanSubmitOnApp(withCard, '已改计划')
    assert.equal(createPlanSubmitPending(submitted.createPlan), false)
    assert.equal(submitted.createPlan?.submittedRevision, added.revision)
    const kinds = submitted.messages?.map((row) => row.kind)
    assert.deepEqual(kinds, ['status'])
    const status = submitted.messages?.find((row) => row.kind === 'status')
    assert.equal(status?.role, 'system')
    assert.ok(status?.content.endsWith('已改计划'))
    assert.match(status?.content || '', /按月翻页/)
    assert.equal(
      submitted.messages?.filter((row) => row.kind === 'plan').length,
      0,
    )

    const joined = '一键检测系统信息并总览展示，复制检测结果'
    const stalePlan = {
      goal: joined,
      items: [
        { id: 'all', label: joined, status: 'todo' as const },
        { id: 'a', label: '一键检测系统信息并总览展示', status: 'todo' as const },
        { id: 'b', label: '复制检测结果', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 1,
    }
    const rewritten = applyCreatePlanOnApp(
      {
        createPlan: stalePlan,
        messages: [
          {
            id: 'plan',
            role: 'system',
            kind: 'plan',
            content: `${joined}\n一键检测系统信息并总览展示\n复制检测结果`,
            createdAt: 1,
          },
        ] as ChatMessage[],
      },
      stalePlan,
    )
    assert.equal(rewritten.messages?.[0]?.id, 'plan')
    assert.equal(rewritten.createPlan, stalePlan)
    assert.equal(applyCreatePlanSubmitOnApp(submitted, '已改计划'), submitted)
    const marked = markCreatePlanSubmitted(added)
    assert.equal(marked.submittedRevision, added.revision)
    assert.equal(createPlanSubmitPending(marked), false)
  })

  it('keeps name and icon on the plan and applies them only on confirm', () => {
    const seeded = seedCreatePlan({ text: '记花销' })
    assert.ok(seeded)
    const named = setCreatePlanName(seeded, '随手账')
    const withIcon = setCreatePlanIcon(named, { kind: 'catalog', id: 'wallet' })
    assert.equal(withIcon.name, '随手账')
    assert.equal(withIcon.icon?.id, 'wallet')
    assert.equal(withIcon.confirmedAt, undefined)
    const patched = applyCreatePlanUpdate(withIcon, {
      name: '日历',
      icon: { kind: 'catalog', id: 'calendar' },
      items: [{ label: '记一笔' }, { label: '看合计' }],
      replace: true,
    })
    assert.equal(patched.name, '日历')
    assert.equal(patched.icon?.id, 'calendar')
    assert.equal(patched.confirmedAt, undefined)
    const app = confirmCreatePlanOnApp({
      name: '未命名应用',
      description: '',
      icon: null,
      createPlan: patched,
    })
    assert.ok(app.createPlan?.confirmedAt)
    assert.equal(app.name, '日历')
    assert.equal(app.icon?.id, 'calendar')
    const identity = applyCreatePlanIdentityToApp(
      { name: '未命名应用', description: '', icon: null },
      markCreatePlanConfirmed(patched),
    )
    assert.equal(identity.name, '日历')
    assert.equal(identity.icon?.id, 'calendar')
    assert.match(formatCreatePlanStartPrompt(patched), /按这份计划开始做/)
    assert.match(formatCreatePlanStartPrompt(patched), /立刻写应用文件/)
    assert.equal(
      formatCreatePlanStartPrompt(patched).split('立刻写应用文件').length - 1,
      1,
    )
    assert.equal(formatCreatePlanConfirmChoice(false), '按这份计划开始做')
    assert.equal(formatCreatePlanConfirmChoice(true), '按改过的清单继续做')
    assert.equal(formatCreatePlanConfirmChoice(false, 'en'), 'Start from this plan')
    assert.equal(formatCreatePlanWriteFirstChoice(), '请先写出任务计划')
    assert.equal(formatCreatePlanWriteFirstChoice('en'), 'Write the task plan first')
    assert.equal(
      formatCreatePlanConfirmTranscript({
        adoptTitle: '单任务倒计时',
        usable: false,
      }),
      '开始制作：单任务倒计时',
    )
    assert.equal(
      formatCreatePlanConfirmTranscript({
        adoptTitle: '单任务倒计时',
        usable: true,
      }),
      '开始制作：单任务倒计时\n按这份计划开始做',
    )
    assert.equal(
      formatCreatePlanConfirmTranscript({
        usable: false,
        locale: 'en',
      }),
      'Start making',
    )
    assert.equal(
      formatCreatePlanConfirmTranscript({
        usable: false,
        executing: true,
      }),
      '开始做',
    )
    assert.equal(
      formatCreatePlanConfirmTranscript({
        usable: false,
        executing: true,
        locale: 'en',
      }),
      'Start making',
    )
    assert.equal(
      formatCreatePlanConfirmTranscript({
        adoptTitle: 'Pomodoro',
        usable: true,
        locale: 'en',
      }),
      'Start making: Pomodoro\nStart from this plan',
    )
  })

  it('applies portrait or landscape from making preferences', () => {
    const app = { name: '气球', preferredOrientation: undefined as 'portrait' | undefined }
    assert.equal(applyCreatePrefOrientationOnApp(app, 'portrait').preferredOrientation, 'portrait')
    assert.equal(applyCreatePrefOrientationOnApp(app, 'landscape').preferredOrientation, 'landscape')
    assert.equal(applyCreatePrefOrientationOnApp(app, 'any'), app)
  })
})

describe('create plan edition and ticks', () => {
  it('shows app-info rows only on the first edition', () => {
    assert.equal(shouldShowCreatePlanMeta(undefined), true)
    assert.equal(shouldShowCreatePlanMeta({ edition: 1 } as CreatePlan), true)
    assert.equal(shouldShowCreatePlanMeta({} as CreatePlan), true)
    assert.equal(shouldShowCreatePlanMeta({ edition: 2 } as CreatePlan), false)
    assert.equal(shouldShowCreatePlanMeta({ edition: 3 } as CreatePlan), false)
  })

  it('ticks name and icon when values are set; same values are a no-op', () => {
    const seeded = seedCreatePlan({ text: '记花销' })
    assert.ok(seeded)
    const named = applyCreatePlanUpdate(seeded, {
      name: '随手账',
      icon: { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
    })
    assert.equal(createPlanNameStatus(named), 'done')
    assert.equal(createPlanIconTickStatus(named), 'done')
    const again = applyCreatePlanUpdate(named, {
      name: '随手账',
      icon: { kind: 'catalog', id: 'wallet' },
    })
    assert.equal(again, named)
    const renamed = applyCreatePlanUpdate(named, { name: '日历' })
    assert.equal(renamed.name, '日历')
    assert.ok(renamed.revision > named.revision)
  })

  it('seeds a ready locked icon onto a plan that has no ready icon only', () => {
    const locked = {
      kind: 'catalog' as const,
      id: 'cart',
      color: '#112233',
      background: '#ffeedd',
    }
    const seeded = seedCreatePlan({ text: '记花销' })
    assert.ok(seeded)
    const bare = seedCreatePlanLockedIcon(seeded, locked)
    assert.notEqual(bare, seeded)
    assert.deepEqual(bare.icon, locked)
    assert.equal(createPlanIconTickStatus(bare), 'done')

    const painted = applyCreatePlanUpdate(seeded, {
      icon: { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
    })
    assert.equal(seedCreatePlanLockedIcon(painted, locked), painted)

    assert.equal(seedCreatePlanLockedIcon(seeded, { kind: 'catalog', id: 'cart' }), seeded)
    assert.equal(seedCreatePlanLockedIcon(null, locked), null)
    assert.equal(seedCreatePlanLockedIcon(undefined, locked), undefined)
  })

  it('locks a ready launcher icon unless the user asked to change it', () => {
    const ready = {
      kind: 'catalog' as const,
      id: 'wallet',
      color: '#1d3a2d',
      background: '#e8f0ec',
    }
    assert.equal(createPlanIconPaintKey(ready), 'wallet\n#1d3a2d\n#e8f0ec')
    assert.equal(userPromptAllowsIconChange('加删除'), false)
    assert.equal(userPromptAllowsIconChange('换个图标'), true)
    assert.equal(userPromptAllowsIconChange('change the icon'), true)
    const reject = createPlanIconChangeGate(
      ready,
      { kind: 'catalog', id: 'calendar', color: '#111111', background: '#eeeeee' },
      { allow: false, locale: 'zh-CN', iconOnly: true },
    )
    assert.equal(reject?.rejectOnly, true)
    const strip = createPlanIconChangeGate(
      ready,
      { kind: 'catalog', id: 'calendar', color: '#111111', background: '#eeeeee' },
      { allow: false, locale: 'zh-CN', iconOnly: false },
    )
    assert.equal(strip?.strip, true)
    assert.equal(
      createPlanIconChangeGate(
        ready,
        { kind: 'catalog', id: 'calendar', color: '#111111', background: '#eeeeee' },
        { allow: true, locale: 'zh-CN', iconOnly: true },
      ),
      null,
    )
    assert.equal(
      createPlanIconChangeGate(
        ready,
        { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
        { allow: false, locale: 'zh-CN', iconOnly: true },
      ),
      null,
    )
  })

  it('accepts bundled Lucide ids without a prior icon cache hydrate', () => {
    assert.equal(isCreatePlanIconIdAllowed('hammer'), true)
    assert.equal(isCreatePlanIconIdAllowed('not-a-real-icon-zzzz'), false)
    const painted = parseCreatePlanIcon({
      id: 'hammer',
      color: '#14603c',
      background: '#e4f5e6',
    })
    assert.equal(painted?.id, 'hammer')
    assert.equal(isCreatePlanIconReady(painted), true)
    assert.equal(createPlanIconArgError(painted), null)
    assert.match(
      createPlanIconArgError({ id: 'not-a-real-icon-zzzz' }, 'zh-CN') || '',
      /未知图标/,
    )
    assert.match(
      createPlanIconArgError({ id: 'not-a-real-icon-zzzz' }, 'en') || '',
      /Unknown icon/,
    )
    assert.match(
      createPlanIconSchemaEchoNote(
        { id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
        'zh-CN',
      ) || '',
      /提醒|paintPresets/,
    )
    assert.match(
      createPlanIconSchemaEchoNote(
        { id: 'wallet', color: '#1D3A2D', background: '#E8F0EC' },
        'en',
      ) || '',
      /Note:|paintPresets/i,
    )
    assert.equal(
      createPlanIconSchemaEchoNote({
        id: 'wallet',
        color: '#f0f5f2',
        background: '#0f766e',
      }),
      null,
    )
    const seeded = seedCreatePlan({ text: '单词打地鼠' })
    assert.ok(seeded)
    const withHammer = applyCreatePlanUpdate(seeded, {
      icon: {
        kind: 'catalog',
        id: 'hammer',
        color: '#14603c',
        background: '#e4f5e6',
      },
    })
    assert.equal(createPlanIconTickStatus(withHammer), 'done')
    assert.equal(createPlanFinishItemsBlock(withHammer), false)
  })

  it('needs icon paints; skip and id-only are not done', () => {
    const seeded = seedCreatePlan({ text: '记花销' })
    assert.ok(seeded)
    const idOnly = applyCreatePlanUpdate(seeded, {
      icon: { kind: 'catalog', id: 'wallet' },
    })
    assert.equal(createPlanIconTickStatus(idOnly), 'todo')
    const painted = applyCreatePlanUpdate(idOnly, {
      icon: { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
    })
    assert.equal(createPlanIconTickStatus(painted), 'done')
    assert.equal(painted.icon?.color, '#1d3a2d')
    assert.equal(painted.icon?.background, '#e8f0ec')
    const switched = applyCreatePlanUpdate(painted, {
      icon: { kind: 'catalog', id: 'calendar' },
    })
    assert.equal(switched.icon?.id, 'calendar')
    assert.equal(switched.icon?.color, undefined)
    assert.equal(switched.icon?.background, undefined)
    const dropped = applyCreatePlanUpdate(painted, { iconStatus: 'dropped' })
    assert.equal(createPlanIconTickStatus(dropped), 'done')
    assert.equal(dropped.iconStatus, undefined)
    const identity = applyCreatePlanIdentityToApp(
      { name: '未命名应用', icon: null },
      painted,
    )
    assert.equal(identity.icon?.id, 'wallet')
    assert.equal(identity.icon?.color, '#1d3a2d')
    assert.equal(identity.icon?.background, '#e8f0ec')
    const parsed = createPlanPatchFromToolArgs({
      icon: { id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
    })
    assert.equal(parsed.icon?.color, '#1d3a2d')
    assert.equal(parsed.iconStatus, undefined)
    const skipPatch = createPlanPatchFromToolArgs({ iconStatus: 'dropped' })
    assert.equal(skipPatch.iconStatus, undefined)
  })

  it('lists open items and ignores a model marking preview done', () => {
    const seeded = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销，按月翻页' }),
      createPlanPatchFromToolArgs({ plan: ['按月翻页', '看合计'] }),
    )
    const named = applyCreatePlanUpdate(seeded, {
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
      previewStatus: 'done',
    })
    assert.equal(createPlanPreviewTickStatus(named, false), 'todo')
    const msg = formatCreatePlanOpenItemsMessage(named, { previewPassed: false })
    assert.match(msg || '', /还没勾/)
    assert.match(msg || '', /打勾：update_create_plan/)
    assert.match(msg || '', /"id":/)
    assert.doesNotMatch(msg || '', /预览/)
    assert.doesNotMatch(msg || '', /本轮要预览|尚未 check_preview/)
    const ticked = applyCreatePlanUpdate(named, {
      items: named.items.map((row) => ({ id: row.id, status: 'done' })),
    })
    const passed = markCreatePlanPreviewPassed(ticked)
    assert.equal(createPlanPreviewTickStatus(passed, true), 'done')
    assert.equal(
      formatCreatePlanOpenItemsMessage(passed, { previewPassed: true }),
      null,
    )
  })

  it('seals on delivery then opens the next edition when items change', () => {
    const seeded = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销' }),
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    const done = applyCreatePlanUpdate(seeded, {
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet' },
      items: seeded.items.map((row) => ({ id: row.id, status: 'done' })),
      previewStatus: 'dropped',
    })
    const sealed = sealCreatePlanEdition(done)
    assert.equal(createPlanEdition(sealed), 1)
    assert.equal(isCreatePlanEditionSealed(sealed), true)
    const next = applyCreatePlanUpdate(sealed, {
      replace: true,
      items: [{ label: '按周统计' }, { label: '导出月报' }],
    })
    assert.equal(createPlanEdition(next), 2)
    assert.equal(isCreatePlanEditionSealed(next), false)
    assert.equal(createPlanPreviewTickStatus(next, false), 'todo')
    assert.match(formatCreatePlanOpenItemsMessage(next) || '', /按周统计/)
    assert.doesNotMatch(formatCreatePlanOpenItemsMessage(next) || '', /记花销/)
    const fromPin = addCreatePlanItem(sealed, '按周统计')
    assert.equal(createPlanEdition(fromPin), 2)
    assert.equal(isCreatePlanEditionSealed(fromPin), false)
  })

  it('openNext on a sealed plan copies checklist and keeps identity', () => {
    const sealed = sealCreatePlanEdition(
      applyCreatePlanUpdate(
        null,
        createPlanPatchFromToolArgs({
          plan: ['加一笔', '看合计'],
          name: '记花销',
          description: '简介',
          icon: { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
        }),
      ),
    )
    assert.equal(hasUsableCreatePlan(sealed), true)
    const next = openNextCreatePlanEdition(sealed)
    assert.equal(createPlanEdition(next), 2)
    assert.equal(isCreatePlanEditionSealed(next), false)
    assert.equal(hasUsableCreatePlan(next), true)
    assert.equal(next.editionRewritePending, true)
    assert.deepEqual(createPlanFeatureItems(next).map((row) => row.label), [
      '加一笔',
      '看合计',
    ])
    assert.equal(next.name, '记花销')
    assert.equal(next.description, '简介')
    assert.equal(next.icon?.id, 'wallet')
    const app = openNextSealedCreatePlanOnApp({
      name: '记花销',
      files: { 'index.html': '<!doctype html>' },
      createPlan: sealed,
    })
    assert.equal(app.createPlan?.edition, 2)
    assert.equal(hasUsableCreatePlan(app.createPlan), true)
    assert.equal(app.createPlan?.editionRewritePending, true)
    assert.match(app.files['plans/1.md'] || '', /加一笔/)
    assert.equal(openNextSealedCreatePlanOnApp(app), app)
    const modifySentence = '把合计改成按周统计并支持导出'
    const afterModify = seedCreatePlanOnApp(
      openNextSealedCreatePlanOnApp({
        name: '记花销',
        files: app.files,
        createPlan: next,
      }),
      { text: modifySentence },
    )
    assert.equal(afterModify.createPlan, next)
    assert.equal(
      createPlanFeatureItems(afterModify.createPlan).some((row) =>
        row.label.includes(modifySentence),
      ),
      false,
    )
  })

  it('same-label full resubmit clears the rewrite hold; status ticks do not', () => {
    const opened = openNextCreatePlanEdition(
      sealCreatePlanEdition(
        applyCreatePlanUpdate(
          null,
          createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'], name: '记花销' }),
        ),
      ),
    )
    assert.equal(opened.editionRewritePending, true)
    const ticked = applyCreatePlanUpdate(opened, {
      items: opened.items.map((row) => ({ id: row.id, status: 'done' as const })),
    })
    assert.equal(ticked.editionRewritePending, true)
    const rewritten = applyCreatePlanUpdate(
      opened,
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    assert.equal(rewritten.editionRewritePending, undefined)
    assert.equal(hasUsableCreatePlan(rewritten), true)
    assert.deepEqual(
      createPlanFeatureItems(rewritten).map((row) => row.label),
      ['加一笔', '看合计'],
    )
    assert.equal(createPlanEdition(rewritten), 2)
  })

  it('modify-send gate only fires on explicit asModify with a sealed plan', () => {
    const sealed = sealCreatePlanEdition(
      applyCreatePlanUpdate(
        null,
        createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'], name: '记花销' }),
      ),
    )
    assert.equal(
      shouldOpenNextCreatePlanEditionOnModifySend({
        asModify: true,
        createPlan: sealed,
      }),
      true,
    )
    assert.equal(
      shouldOpenNextCreatePlanEditionOnModifySend({
        createPlan: sealed,
      }),
      false,
    )
    assert.equal(
      shouldOpenNextCreatePlanEditionOnModifySend({
        asModify: true,
        createPlan: { ...sealed, editionSealedAt: undefined },
      }),
      false,
    )
  })

  it('ticks an existing item by id without a label', () => {
    const seeded = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销，按月翻页' }),
      createPlanPatchFromToolArgs({ plan: ['按月翻页', '看合计'] }),
    )
    const named = applyCreatePlanUpdate(seeded, {
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
    })
    assert.ok(named.items.length >= 1)
    const patch = createPlanPatchFromToolArgs({
      items: named.items.map((row) => ({
        id: row.id,
        status: 'dropped',
        skipReason: '本版不做',
      })),
      previewStatus: 'dropped',
    })
    const next = applyCreatePlanUpdate(named, patch)
    assert.deepEqual(
      next.items.map((row) => row.label),
      named.items.map((row) => row.label),
    )
    assert.ok(next.items.every((row) => row.status === 'dropped'))
    assert.equal(next.previewStatus, 'dropped')
    assert.equal(formatCreatePlanOpenItemsMessage(next), null)
  })
})

describe('create plan groups and skip reason', () => {
  it('lifts a flat plan into a region group and keeps items in sync', () => {
    const plan = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({
        plan: ['记一笔', '按月翻页'],
        name: '记花销',
      }),
    )
    assert.ok(plan.groups?.length)
    assert.equal(plan.groups?.[0]?.kind, 'region')
    assert.deepEqual(
      plan.items.map((row) => row.label),
      plan.groups?.[0]?.items.map((row) => row.label),
    )
  })

  it('does not hide flat items behind empty titled groups', () => {
    const plan = {
      goal: '',
      name: '花销',
      items: [
        { id: 'i1', label: '加一笔', status: 'todo' as const },
        { id: 'i2', label: '看合计', status: 'todo' as const },
      ],
      groups: [
        {
          id: 'features',
          kind: 'region' as const,
          title: '功能',
          items: [],
        },
      ],
      revision: 2,
      updatedAt: 1,
    }
    assert.equal(hasUsableCreatePlan(plan), true)
    assert.deepEqual(
      createPlanFeatureItems(plan).map((row) => row.label),
      ['加一笔', '看合计'],
    )
    assert.equal(createPlanRegionGroups(plan)[0]?.items.length, 2)
  })

  it('writes groups from tool args and attaches needs', () => {
    const plan = applyCreatePlanUpdate(null, createPlanPatchFromToolArgs({
      groups: [
        {
          title: '首页',
          items: [
            {
              label: '记一笔',
              needs: [{ label: '本机存储', kind: 'capability' }],
            },
            { label: '看合计' },
          ],
        },
      ],
      name: '记花销',
    }))
    assert.equal(plan.groups?.[0]?.title, '首页')
    assert.equal(plan.items[0]?.label, '记一笔')
    assert.equal(plan.items[0]?.needs?.[0]?.label, '本机存储')
    assert.match(formatCreatePlanStartPrompt(plan), /分组/)
    assert.match(formatCreatePlanStartPrompt(plan), /本机存储/)
  })

  it('rejects a skip without skipReason at the patch helper', () => {
    const seeded = applyCreatePlanUpdate(
      null,
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    const err = createPlanSkipReasonError(seeded, {
      items: [{ id: seeded.items[0]!.id, status: 'dropped' }],
    })
    assert.match(err || '', /skipReason/)
    const ok = createPlanSkipReasonError(seeded, {
      items: [
        { id: seeded.items[0]!.id, status: 'dropped', skipReason: '先不做' },
      ],
    })
    assert.equal(ok, null)
  })

  it('counts group and meta opinions as content changes and serializes them', () => {
    const seeded = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销' }),
      createPlanPatchFromToolArgs({
        groups: [
          {
            kind: 'region',
            title: '首页',
            items: [{ label: '记一笔' }, { label: '看合计' }],
          },
        ],
      }),
    )
    const groupId = seeded.groups?.[0]?.id
    assert.ok(groupId)
    const withGroup = setCreatePlanGroupOpinions(seeded, groupId, [
      { id: 'op1', label: '先做列表' },
    ])
    assert.equal(planContentEqual(seeded, withGroup), false)
    assert.match(formatCreatePlanSubmitPrompt(withGroup), /先做列表/)
    const withMeta = setCreatePlanMetaOpinions(withGroup, [
      { id: 'op2', label: '名称再短一点' },
    ])
    assert.equal(planContentEqual(withGroup, withMeta), false)
    assert.match(formatCreatePlanSubmitPrompt(withMeta), /名称再短一点/)
    const withNeed = applyCreatePlanUpdate(withMeta, {
      items: [
        {
          id: withMeta.items[0]!.id,
          needs: [{ label: '本机存储', kind: 'capability', opinions: [{ label: '只要本机' }] }],
        },
      ],
    })
    const withNeedOp = setCreatePlanNeedOpinions(
      withNeed,
      withNeed.items[0]!.id,
      withNeed.items[0]!.needs![0]!.id,
      [{ id: 'op3', label: '只要本机' }],
    )
    assert.match(formatCreatePlanSubmitPrompt(withNeedOp), /只要本机/)
  })

  it('blocks finish on an unconfirmed empty-starter plan', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const files = createEmptyApp('未命名应用').files
    const plan = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销，能加一笔和看合计' }),
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    assert.ok(plan)
    assert.match(
      unconfirmedEmptyStarterFinishMessage(files, plan) || '',
      /要做的需求/,
    )
    assert.equal(
      unconfirmedEmptyStarterFinishMessage(
        files,
        markCreatePlanConfirmed(plan),
      ),
      null,
    )
    assert.equal(unconfirmedEmptyStarterFinishMessage(files, null), null)
    assert.equal(
      unconfirmedEmptyStarterFinishMessage(
        { ...files, 'island.js': 'sepzok.voxel.current()' },
        plan,
      ),
      null,
    )
    assert.equal(waitingForCreatePlanConfirm(files, plan), true)
    assert.equal(
      waitingForCreatePlanConfirm(files, markCreatePlanConfirmed(plan)),
      false,
    )
    assert.equal(
      waitingForCreatePlanConfirm(
        { 'index.html': '<!doctype html><title>ok</title><p>hi</p>' },
        plan,
      ),
      false,
    )
    assert.equal(createMakePhase({ files, plan }), 'ready')
    assert.equal(createMakePhase({ files, plan: null }), 'draft')
    assert.equal(
      createMakePhase({ files, plan: markCreatePlanConfirmed(plan) }),
      'making',
    )
    assert.equal(
      createMakePhase({
        files,
        plan,
        makeRequested: true,
      }),
      'making',
    )
    assert.equal(
      createMakePhase({
        files: { 'index.html': '<main><h1>记花销</h1><p>合计</p></main>' },
        plan: markCreatePlanConfirmed(plan),
      }),
      'built',
    )
    const once = confirmCreatePlanOnApp({
      name: '记花销',
      createPlan: plan,
    })
    const twice = confirmCreatePlanOnApp(
      once,
      (once.createPlan?.confirmedAt || 0) + 50,
    )
    assert.equal(twice.createPlan?.confirmedAt, once.createPlan?.confirmedAt)
    assert.equal(twice.createPlan?.revision, once.createPlan?.revision)
    assert.deepEqual(
      twice.createPlan?.items.map((row) => row.label),
      once.createPlan?.items.map((row) => row.label),
    )
  })
})

describe('shouldFlushCreatePlanDraft', () => {
  it('does not write a seed template over a usable model plan', () => {
    const seed = seedCreatePlan({ text: '记花销' })
    assert.ok(seed)
    const usable = applyCreatePlanUpdate(null, {
      name: '花销',
      items: [{ label: '加一笔' }, { label: '看合计' }],
    })
    assert.equal(hasUsableCreatePlan(usable), true)
    assert.equal(hasUsableCreatePlan(seed), false)
    assert.equal(shouldFlushCreatePlanDraft(seed, usable), false)
    const sameRevision: typeof usable = {
      ...usable,
      revision: seed.revision,
      updatedAt: seed.updatedAt,
    }
    assert.equal(shouldFlushCreatePlanDraft(seed, sameRevision), false)
    const olderStamp: typeof seed = {
      ...seed,
      revision: usable.revision,
      updatedAt: usable.updatedAt - 1,
    }
    assert.equal(shouldFlushCreatePlanDraft(olderStamp, usable), false)
    const first = applyCreatePlanUpdate(null, {
      name: '花销',
      items: [{ label: '加一笔' }, { label: '看合计' }],
    })
    const second = applyCreatePlanUpdate(first, {
      items: [{ label: '记一笔' }, { label: '看月合计' }],
    })
    assert.equal(hasUsableCreatePlan(first), true)
    assert.equal(hasUsableCreatePlan(second), true)
    assert.equal(shouldFlushCreatePlanDraft(first, second), false)
  })

  it('writes local edits that are newer than the persisted plan', () => {
    const current = applyCreatePlanUpdate(null, {
      name: '花销',
      items: [{ label: '加一笔' }, { label: '看合计' }],
    })
    const edited = addCreatePlanItem(current, '按月翻页')
    assert.equal(shouldFlushCreatePlanDraft(edited, current), true)
    assert.equal(shouldFlushCreatePlanDraft(current, current), false)
  })
})

describe('shouldRevealCreatePlanSurface', () => {
  it('jumps to the plan page on the rising edge of a usable plan', () => {
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: false,
        usable: true,
        confirmed: false,
        surface: 'process',
      }),
      true,
    )
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: false,
        usable: true,
        confirmed: false,
        surface: 'idea',
      }),
      true,
    )
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: false,
        usable: true,
        confirmed: false,
        surface: 'plan',
      }),
      true,
    )
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: false,
        usable: true,
        confirmed: false,
        surface: 'preview',
      }),
      false,
      'do not leave a usable first-version preview',
    )
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: true,
        usable: true,
        confirmed: false,
        surface: 'process',
      }),
      false,
    )
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: false,
        usable: true,
        confirmed: true,
        surface: 'process',
      }),
      true,
      'late plan during make still opens the plan page once',
    )
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: null,
        usable: true,
        confirmed: false,
        surface: 'process',
      }),
      false,
      'first sample of an already-planned conversation must stay put',
    )
    assert.equal(
      shouldRevealCreatePlanSurface({
        wasUsable: false,
        usable: false,
        confirmed: false,
        surface: 'process',
      }),
      false,
    )
  })
})

describe('create plan chat confirm', () => {
  it('matches typed confirm intent after folding punctuation', () => {
    assert.equal(isCreatePlanChatConfirmIntent('确定'), true)
    assert.equal(isCreatePlanChatConfirmIntent(' 可以了。'), true)
    assert.equal(isCreatePlanChatConfirmIntent('就这样'), true)
    assert.equal(isCreatePlanChatConfirmIntent('按这份计划开始做'), true)
    assert.equal(isCreatePlanChatConfirmIntent('开始做'), true)
    assert.equal(isCreatePlanChatConfirmIntent('Confirm'), true)
    assert.equal(isCreatePlanChatConfirmIntent('再改改'), false)
    assert.equal(isCreatePlanChatConfirmIntent('开始做一笔'), false)
    assert.equal(isCreatePlanChatConfirmIntent('把合计放到顶部'), false)
  })

  it('resolves the host ask without sending 再改改 to the model', () => {
    const zh = createPlanChatConfirmAsk('zh-CN')
    const ask = { question: zh.question, options: [zh.start, zh.keep] }
    assert.equal(isCreatePlanChatConfirmAsk(ask), true)
    assert.equal(isCreatePlanConfirmed(undefined), false)
    assert.equal(
      resolveCreatePlanChatConfirmAskAnswer(ask, zh.start, 'resume'),
      'start',
    )
    assert.equal(
      resolveCreatePlanChatConfirmAskAnswer(ask, zh.keep, 'resume'),
      'keep',
    )
    assert.equal(
      resolveCreatePlanChatConfirmAskAnswer(ask, '再改改', 'resume'),
      'keep',
    )
    assert.equal(
      isCreatePlanChatConfirmAsk({
        question: '要不要现在动手？',
        options: ['开始做', '再改改'],
      }),
      true,
    )
    assert.equal(
      createPlanChatConfirmAsk('zh-CN', { hasPlan: false }).question,
      '现在开始做？',
    )
    assert.equal(
      createPlanChatConfirmAsk('en', { hasPlan: false }).question,
      'Start making now?',
    )
    const en = createPlanChatConfirmAsk('en')
    assert.equal(
      resolveCreatePlanChatConfirmAskAnswer(
        { question: en.question, options: [en.start, en.keep] },
        en.keep,
        'resume',
      ),
      'keep',
    )
  })

  it('keeps i18n strings aligned with the matcher', async () => {
    const { studioZh } = await import('../i18n/locales/zh-CN/studio.ts')
    const { studioEn } = await import('../i18n/locales/en/studio.ts')
    const zh = createPlanChatConfirmAsk('zh-CN')
    const en = createPlanChatConfirmAsk('en')
    assert.equal(studioZh['studio.createPlan.chatConfirmAsk'], '按此计划开始制作？')
    assert.equal(zh.question, '按这份计划开始做？')
    assert.equal(studioZh['studio.createPlan.chatConfirmStart'], zh.start)
    assert.equal(studioZh['studio.createPlan.chatConfirmKeep'], '继续修改')
    assert.equal(zh.keep, '再改改')
    assert.equal(studioEn['studio.createPlan.chatConfirmAsk'], en.question)
    assert.equal(studioEn['studio.createPlan.chatConfirmStart'], en.start)
    assert.equal(studioEn['studio.createPlan.chatConfirmKeep'], en.keep)
  })
})

describe('create execute request', () => {
  const thinPlan: CreatePlan = {
    goal: '记花销',
    items: [{ id: 'a', label: '记一笔', status: 'todo' }],
    revision: 1,
    updatedAt: 1,
  }
  const usablePlan: CreatePlan = {
    goal: '记花销',
    items: [
      { id: 'a', label: '记一笔', status: 'todo' },
      { id: 'b', label: '看合计', status: 'todo' },
    ],
    revision: 1,
    updatedAt: 1,
  }

  it('does not enter execute without a usable plan; legacy thin execute asks for steps first', () => {
    const app = confirmCreatePlanOnApp({
      name: '未命名应用',
      createPlan: thinPlan,
    })
    assert.equal(app.createPlan?.confirmedAt, undefined)
    assert.equal(app.createPlan?.executeRequestedAt, undefined)
    assert.equal(isCreateExecuting(app.createPlan), false)
    assert.equal(createWorkPhase(app.createPlan), 'plan')
    const start = formatCreatePlanStartPrompt(app.createPlan)
    assert.match(start, /先写 plans\/1\.md/)
    assert.match(start, /记花销/)
    assert.doesNotMatch(start, /ask_user\(purpose=choice\)/)
    assert.doesNotMatch(start, /立刻写应用文件/)
    const legacy = {
      ...thinPlan,
      executeRequestedAt: 9,
    }
    const legacyStart = formatCreatePlanStartPrompt(legacy)
    assert.match(legacyStart, /先写 plans\/1\.md/)
    assert.match(legacyStart, /记花销/)
    assert.doesNotMatch(legacyStart, /ask_user\(purpose=choice\)/)
    assert.doesNotMatch(legacyStart, /立刻写应用文件/)
    const hint = formatCreatePlanHint(legacy)
    assert.match(hint, /先不要写应用文件|Do not write app files yet/)
    assert.match(hint, /不要再写第二份计划|do not write a second plan/)
    assert.doesNotMatch(hint, /立刻写文件/)
    const sealed = sealCreatePlanExecuteIfReady({
      ...usablePlan,
      executeRequestedAt: 9,
    })
    assert.ok(sealed.confirmedAt)
    assert.equal(createWorkPhase(undefined), 'plan')
    assert.equal(
      sealCreatePlanExecuteIfReady({
        ...thinPlan,
        executeRequestedAt: 9,
      }).confirmedAt,
      undefined,
    )
    const confirmed = confirmCreatePlanOnApp({
      name: '未命名应用',
      createPlan: usablePlan,
    })
    assert.ok(confirmed.createPlan?.confirmedAt)
  })

  it('hydrates execute prompt from plans/1.md when meta is not usable', async () => {
    const { serializeCreatePlanMarkdown } = await import('./createPlanMarkdown.ts')
    const { hydrateCreatePlanFromFiles, syncPlanDocumentsToFiles } =
      await import('./planSync.ts')
    const files = {
      'plans/1.md': serializeCreatePlanMarkdown(usablePlan),
    }
    const hydrated = hydrateCreatePlanFromFiles(files, {
      ...thinPlan,
      executeRequestedAt: 9,
    })
    assert.equal(hasUsableCreatePlan(hydrated), true)
    const prompt = formatCreatePlanStartPrompt(hydrated)
    assert.match(prompt, /记一笔/)
    assert.match(prompt, /看合计/)
    assert.doesNotMatch(prompt, /先写 plans\/1\.md/)
    assert.doesNotMatch(prompt, /再等用户确定|尚未写下/)
    const stamped = syncPlanDocumentsToFiles(files, {
      ...thinPlan,
      executeRequestedAt: 9,
    })
    assert.match(stamped['plans/1.md'] || '', /看合计/)
    const created = syncPlanDocumentsToFiles({}, {
      ...thinPlan,
      executeRequestedAt: 9,
    })
    assert.equal(created['plans/1.md'], undefined)
  })

  it('still asks to write a plan first when execute has no items or goal', () => {
    const prompt = formatCreatePlanStartPrompt({
      goal: '',
      items: [],
      revision: 1,
      updatedAt: 1,
      executeRequestedAt: 9,
    })
    assert.match(prompt, /先写 plans\/1\.md/)
    assert.match(prompt, /任务计划还不能勾/)
    assert.doesNotMatch(prompt, /目标：/)
    assert.doesNotMatch(prompt, /ask_user\(purpose=choice\)/)
    assert.doesNotMatch(prompt, /立刻写应用文件/)
  })

  it('does not tell the model to write app files when only a goal is stamped for execute', () => {
    const prompt = formatCreatePlanStartPrompt({
      goal: '排队降噪台',
      items: [],
      revision: 1,
      updatedAt: 1,
      executeRequestedAt: 9,
    })
    assert.match(prompt, /排队降噪台/)
    assert.match(prompt, /先写 plans\/1\.md/)
    assert.doesNotMatch(prompt, /立刻写应用文件/)
    assert.doesNotMatch(prompt, /按这份计划开始做/)
  })

  it('does not treat adopting an idea as entering execute', () => {
    assert.equal(
      shouldHostMakeCreatePlan({ ideaContent: '气球负压收集\n按住吸气' }),
      false,
    )
    assert.equal(shouldHostMakeCreatePlan({ ideaContent: '  ' }), true)
    assert.equal(shouldHostMakeCreatePlan({}), true)
    assert.equal(
      shouldHostMakeCreatePlan({
        ideaContent: '气球负压收集',
        alreadyConfirmed: true,
      }),
      true,
    )
    assert.equal(
      shouldHostMakeCreatePlan({
        ideaContent: '气球负压收集',
        alreadyExecuting: true,
      }),
      true,
    )
    assert.equal(shouldHostMakeCreatePlan({ adoptIdea: true }), false)
    assert.equal(
      shouldHostMakeCreatePlan({
        adoptIdea: true,
        alreadyConfirmed: true,
      }),
      true,
    )
    const idea = '气球负压收集。按住吸气，松手下沉'
    const ideaHost: { name: string; createPlan?: CreatePlan } = { name: '未命名应用' }
    const seeded = seedOrRefreshUnconfirmedPlanFromIdea(ideaHost, idea)
    assert.equal(seeded.createPlan, undefined)
    assert.match(seeded.name || '', /气球负压收集/)
    const refreshed = seedOrRefreshUnconfirmedPlanFromIdea(
      {
        name: '旧名',
        createPlan: {
          goal: '旧 brief',
          items: [],
          revision: 1,
          updatedAt: 1,
        },
      },
      idea,
    )
    assert.equal(refreshed.createPlan, undefined)
    assert.match(refreshed.name || '', /气球负压收集/)
    assert.equal(
      seedOrRefreshUnconfirmedPlanFromIdea(
        { createPlan: { ...usablePlan, confirmedAt: 9 }, name: '记花销' },
        idea,
      ).createPlan?.goal,
      '记花销',
    )
    const replaced = seedOrRefreshUnconfirmedPlanFromIdea(
      { createPlan: { ...usablePlan }, name: '记花销' },
      idea,
    )
    assert.equal(replaced.createPlan, undefined)
    assert.equal(hasUsableCreatePlan(replaced.createPlan), false)
    assert.match(replaced.name || '', /气球负压收集/)
    const writePlan = formatCreatePlanWriteFirstPrompt(undefined)
    assert.match(writePlan, /发出明确需求后立刻开始做/)
    assert.doesNotMatch(writePlan, /立刻写应用文件/)
    assert.doesNotMatch(writePlan, /用户已经点确定/)
    const startPrompt = formatCreatePlanStartPrompt(undefined)
    assert.match(startPrompt, /先写 plans\/1\.md/)
    assert.doesNotMatch(startPrompt, /ask_user\(purpose=choice\)/)
    assert.doesNotMatch(startPrompt, /立刻写应用文件/)
  })
})

describe('createPlanHasOpenChecklist', () => {
  function usable(status: CreatePlan['items'][number]['status'], extra?: Partial<CreatePlan>): CreatePlan {
    return {
      goal: '桌面呼吸钟',
      icon: { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
      items: [
        { id: 'a', label: '呼吸页圆圈随呼吸缩放', status },
        { id: 'b', label: '节奏与时长可选', status },
      ],
      revision: 1,
      updatedAt: 1,
      confirmedAt: 9,
      ...extra,
    }
  }

  it('is a host signal of open checkboxes, not preview smoke', () => {
    assert.equal(createPlanHasOpenChecklist(undefined), false)
    assert.equal(
      createPlanHasOpenChecklist({
        ...usable('todo'),
        confirmedAt: undefined,
      }),
      false,
    )
    assert.equal(createPlanHasOpenChecklist(usable('todo')), true)
    assert.equal(createPlanHasOpenChecklist(usable('doing')), true)
    assert.equal(createPlanHasOpenChecklist(usable('done')), false)
    assert.equal(
      createPlanHasOpenChecklist(
        usable('dropped', {
          items: [
            {
              id: 'a',
              label: '呼吸页圆圈随呼吸缩放',
              status: 'dropped',
            },
            { id: 'b', label: '节奏与时长可选', status: 'done' },
          ],
        }),
      ),
      true,
    )
    assert.equal(
      createPlanHasOpenChecklist(
        usable('dropped', {
          items: [
            {
              id: 'a',
              label: '呼吸页圆圈随呼吸缩放',
              status: 'dropped',
              skipReason: '本版不做',
            },
            { id: 'b', label: '节奏与时长可选', status: 'done' },
          ],
        }),
      ),
      false,
    )
    assert.equal(createPlanFinishItemsBlock(usable('todo')), true)
    assert.equal(createPlanFinishItemsBlock(usable('done')), false)
    assert.equal(
      createPlanFinishItemsBlock(
        usable('done', { icon: { kind: 'catalog', id: 'wallet' } }),
      ),
      true,
    )
    assert.equal(
      createPlanFinishItemsBlock(usable('done', { icon: undefined })),
      true,
    )
    const voxelOne: CreatePlan = {
      goal: '宫殿小岛',
      items: [{ id: 'i1', label: '能走上去看风景', status: 'done' }],
      revision: 1,
      updatedAt: 1,
    }
    assert.equal(hasUsableCreatePlan(voxelOne), false)
    assert.equal(createPlanFinishItemsBlock(voxelOne), false)
    assert.equal(createPlanIconFinishBlock(voxelOne), true)
    assert.equal(createPlanIconFinishBlock(undefined), true)
    assert.equal(
      createPlanIconFinishBlock({
        ...voxelOne,
        icon: { kind: 'catalog', id: 'home', color: '#1d3a2d', background: '#e8f0ec' },
      }),
      false,
    )
    assert.equal(formatCreatePlanIconRequiredMessage('zh-CN'), '还没勾：图标。')
    assert.equal(formatCreatePlanIconRequiredMessage('en'), 'Still unchecked: Icon.')
  })
})
