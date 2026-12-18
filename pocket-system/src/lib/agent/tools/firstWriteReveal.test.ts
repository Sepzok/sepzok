import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createWorkspace } from './workspace.ts'
import {
  completedAppName,
  entryAppName,
  resolveParkedRevealName,
  applyAgentSetMetaName,
  applyFirstWriteReveal,
  hasWorkspaceEntryFile,
  resolveFirstWriteAppName,
  withNamedForLauncher,
} from './firstWriteReveal.ts'
import { shouldHideFromLauncher, withRevealedOnLauncher } from '../../libraryOrg.ts'

import { clipPlanName } from '../../studio/createPlanText.ts'
import { seedCreatePlanOnApp, seedOrRefreshUnconfirmedPlanFromIdea } from '../../studio/createPlanOnApp.ts'
import { parseCreatePlanMarkdown } from '../../studio/createPlanMarkdown.ts'
import { applyAppSpecPatch } from '../../studio/appSpec.ts'
import { uniqueAppName } from '../../appNames.ts'
import { DurableTree } from '../../durableStore/tree.ts'
import { MemoryVfs } from '../../durableStore/memoryVfs.ts'
import { prepareComposeFromShare } from '../../shareCompose.ts'
import { patchAppName } from '../../studioPersist.ts'

describe('firstWriteReveal', () => {
  it('prefers confirmed idea title then task brief', () => {
    assert.equal(
      resolveFirstWriteAppName({
        createPlanGoal: '歌词数独消',
        taskBrief: '先搭骨架',
        userVisibleHint: '就用这个',
      }),
      '歌词数独消',
    )
    assert.equal(
      resolveFirstWriteAppName({
        createPlanGoal: '未命名应用',
        taskBrief: '客厅节奏灯\n细节',
      }),
      '客厅节奏灯',
    )
    assert.equal(
      resolveFirstWriteAppName({
        userVisibleHint: '记每天花销，能加一笔、按分类看合计',
      }),
      null,
    )
  })

  it('keeps set_meta name short and does not spill a description', () => {
    assert.deepEqual(applyAgentSetMetaName({ name: '未命名应用', description: '' }, '家庭账本'), {
      name: '家庭账本',
    })
    assert.deepEqual(
      applyAgentSetMetaName(
        { name: '未命名应用', description: '' },
        '用麦克风节拍点亮客厅色块的节奏灯，打开就能跟着拍手变色',
      ),
      {
        name: '用麦克风节拍点亮客厅色块的节奏灯',
      },
    )
    assert.deepEqual(
      applyAgentSetMetaName(
        { name: '未命名应用', description: '已有说明' },
        '用麦克风节拍点亮客厅色块的节奏灯，打开就能跟着拍手变色',
      ),
      {
        name: '用麦克风节拍点亮客厅色块的节奏灯',
      },
    )
  })

  it('names and icons the workspace after the first entry write', () => {
    const ws = createWorkspace(
      {},
      {
        name: '未命名应用',
        description: '',
        entry: 'index.html',
        createPlan: {
          goal: '歌词数独消',
          name: '歌词数独',
          items: [],
          revision: 1,
          updatedAt: 1,
        },
      },
    )
    applyFirstWriteReveal(ws, 'index.html', '用整句任务说明盖掉计划名')
    assert.equal(ws.meta.name, '歌词数独')
    assert.equal(ws.meta.icon, undefined)
    applyFirstWriteReveal(ws, 'index.html')
    assert.equal(ws.meta.name, '歌词数独')
  })

  it('does not invent a note icon or overwrite a plan name from the task brief', () => {
    const ws = createWorkspace(
      {},
      {
        name: '未命名应用',
        description: '',
        entry: 'index.html',
        taskBrief: '先搭骨架再写一整句很长的名字',
        createPlan: {
          goal: '记花销',
          name: '随手账',
          items: [],
          revision: 1,
          updatedAt: 1,
        },
      },
    )
    applyFirstWriteReveal(ws, 'index.html', '先搭骨架再写一整句很长的名字')
    assert.equal(ws.meta.name, '随手账')
    assert.equal(ws.meta.icon, undefined)
  })

  it('reveals a named app with an entry file after aborted create', () => {
    const app = withNamedForLauncher({
      id: 'draft',
      name: '未命名应用',
      description: '',
      entry: 'index.html',
      files: { 'index.html': '<main>ok</main>' },
      createdAt: 1,
      updatedAt: 1,
      createPending: true,
      createPlan: {
        goal: '歌词数独消',
        items: [],
        revision: 1,
        updatedAt: 1,
      },
      messages: [],
    })
    assert.equal(app.name, '歌词数独消')
    const revealed = withRevealedOnLauncher(app, 99)
    assert.equal(shouldHideFromLauncher(revealed), false)
    assert.equal(isPlaceholderLeft(revealed.name), false)
    assert.equal(hasWorkspaceEntryFile(revealed.files, revealed.entry), true)
  })
})

function isPlaceholderLeft(name: string): boolean {
  return name === '未命名应用' || name === '新应用' || name === '新建应用'
}

describe('names across creation and reopening', () => {
  const draft = {
    name: uniqueAppName('Untitled app', new Set(['untitled app'])),
    nameIsAutomatic: true,
    entry: 'index.html', description: '',
  }
  const plan = { name: 'Packing List', goal: 'Pack for the trip', items: [], revision: 1, updatedAt: 1 }
  it('preserves explicit English titles without promoting request text or renaming old apps', () => {
    const name = 'Garden Tap Counter'
    const titlePlan = { ...plan, name }
    const ws = createWorkspace({}, { ...draft, createPlan: titlePlan })
    applyFirstWriteReveal(ws, 'index.html')
    assert.equal(ws.meta.name, name)
    assert.equal(clipPlanName(name), name)
    assert.equal(completedAppName(draft, name, undefined, undefined), name)
    assert.equal(entryAppName(`<title>${name}</title>`), name)
    assert.equal(resolveParkedRevealName({ ...draft, createPlan: titlePlan }), name)
    assert.deepEqual(applyAgentSetMetaName(draft, name), { name })
    assert.equal(completedAppName({ name: 'Garden Tap Count' }, name, name, name), 'Garden Tap Count')
    assert.equal(resolveFirstWriteAppName({ taskBrief: name }), null)
    const text = 'Track how many times I tap the garden'
    assert.equal(seedCreatePlanOnApp(draft, { text }).name, text.slice(0, 16))
    assert.equal(clipPlanName('Make a garden counter for my taps'), undefined)
  })

  it('uses the plan document limit without cutting a word in half', () => {
    const prefix = 'Garden Tap Counter for Sunny Weekend'
    for (const [title, expected] of [
      [prefix + ' Fun', prefix + ' Fun'],
      [prefix + ' Adventures', prefix],
      ['X'.repeat(42), 'X'.repeat(40)],
    ] as const) {
      assert.equal(clipPlanName(title), expected)
      assert.equal(applyAppSpecPatch(undefined, { name: title })?.name, expected)
      assert.equal(parseCreatePlanMarkdown(`---\nname: ${title}\n---\nTap`).name, expected)
      assert.equal(entryAppName(`<title>${title}</title>`), expected)
    }
  })
  it('uses explicit plan titles over eight characters even for a numbered draft', () => {
    assert.equal(draft.name, 'Untitled app 2')
    assert.equal(clipPlanName(plan.name), plan.name)
    assert.equal(clipPlanName('Make a packing list for a trip'), undefined)
    assert.equal(clipPlanName(draft.name), undefined)
    const ws = createWorkspace({}, { ...draft, createPlan: plan })
    applyFirstWriteReveal(ws, 'index.html')
    assert.equal(ws.meta.name, plan.name)
    assert.equal(resolveParkedRevealName({ ...draft, createPlan: plan }), plan.name)
    assert.equal(completedAppName(draft, draft.name, plan.name, draft.name), plan.name)
    assert.equal(uniqueAppName(plan.name, new Set(['packing list'])), 'Packing List 2')
  })
  it('uses the actual entry for a missing plan name, including disk-only results', () => {
    const html = '<html><head><title>Rest Timer</title></head><body><h1>00:00</h1></body></html>'
    const ws = createWorkspace({ 'index.html': html }, { ...draft })
    applyFirstWriteReveal(ws, 'index.html')
    assert.equal(ws.meta.name, 'Rest Timer')
    assert.equal(completedAppName(draft, undefined, draft.name, draft.name, html), 'Rest Timer')
    assert.equal(resolveParkedRevealName({ ...draft, files: ws.files }), 'Rest Timer')
    assert.equal(entryAppName('<html data-pocket-empty-starter><title>Sample</title>'), '')
    assert.equal(entryAppName('<script>let s="<title>bad</title>"</script>'), '')
    assert.equal(entryAppName('<title>Untitled app 12</title>'), '')
    assert.equal(completedAppName(draft, undefined, undefined, undefined), draft.name)
  })
  it('saves and reopens two real store rows with numbered defaults and colliding titles', async () => {
    const tree = new DurableTree(new MemoryVfs())
    const row = {
      ...draft, name: 'Untitled app', files: { 'index.html': '<title>Rest Timer</title>' },
      messages: [], createdAt: 1, updatedAt: 1,
    }
    await tree.putApp({ ...row, id: 'one' })
    const second = await tree.putApp({ ...row, id: 'two' })
    assert.equal(second.name, 'Untitled app 2')
    for (const id of ['one', 'two']) {
      const saved = await tree.getApp(id)
      assert.ok(saved)
      await tree.putApp(withNamedForLauncher(saved))
    }
    assert.equal((await tree.getApp('one'))?.name, 'Rest Timer')
    const reopened = await tree.getApp('two')
    assert.ok(reopened)
    assert.equal(reopened.name, 'Rest Timer 2')
    await tree.putApp(patchAppName(reopened, 'Untitled app 2'))
    const renamed = await tree.getApp('two')
    assert.ok(renamed)
    assert.equal(withNamedForLauncher(renamed).name, 'Untitled app 2')
  })
  it('retains a legacy name on resume, including long names and stale plans', () => {
    const legacy = { name: 'Summer holiday trip packing list' }
    assert.equal(completedAppName(legacy, 'Old plan', legacy.name, undefined), legacy.name)
    assert.equal(completedAppName(legacy, undefined, legacy.name, undefined), legacy.name)
  })
  it('preserves the provenance of numbered drafts created from shared text', async () => {
    const tree = new DurableTree(new MemoryVfs())
    const { app } = await prepareComposeFromShare({ mimeType: 'text/plain', text: 'Tea timer' })
    assert.equal(app.nameIsAutomatic, true)
    const row = { ...app, createPending: false, files: { 'index.html': '<title>Tea Timer</title>' } }
    await tree.putApp({ ...row, id: 'existing' })
    const saved = await tree.putApp(row)
    assert.equal(saved.name, app.name + ' 2')
    await tree.putApp(withNamedForLauncher(saved))
    assert.equal((await tree.getApp(app.id))?.name, 'Tea Timer')
  })
  it('keeps user names and does not infer legacy numbered names from spelling', () => {
    for (const name of ['Untitled app 2', 'My trip']) {
      const manual = { ...draft, name, nameIsAutomatic: false, createPlan: plan }
      assert.equal(seedOrRefreshUnconfirmedPlanFromIdea(manual, 'Timer').name, name)
      assert.equal(completedAppName(manual, plan.name, 'Timer', 'Timer'), name)
      assert.equal(resolveParkedRevealName(manual), name)
    }
    assert.equal(resolveParkedRevealName({name: draft.name, createPlan: plan}), draft.name)
  })
})
