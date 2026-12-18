import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage, PocketApp } from '../types'
import {
  appendMessageToApp,
  clearAppMessages,
  enqueuePersistChain,
  markMessageActionTaken,
  patchAppIcon,
  patchAppName,
  patchAppStudioHarness,
  resolvePersistedAppIcon,
  adoptDiskBodiesOntoUnhydrated,
  adoptStudioAppSnapshot,
  adoptStudioHydrateSnapshot,
  diskBodiesOverUnhydratedRow,
  resolveStudioRunBase,
  setLiveStudioAppId,
  isLiveStudioApp,
  shouldAdoptAppSnapshot,
  preferLiveStudioSnapshot,
  preferMergedRunFiles,
  shouldSkipNameSave,
} from './studioPersist.ts'

function msg(
  role: ChatMessage['role'],
  content: string,
  kind?: ChatMessage['kind'],
): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content,
    createdAt: Date.now(),
    ...(kind ? { kind } : {}),
  }
}

function app(partial: Partial<PocketApp> & Pick<PocketApp, 'messages'>): PocketApp {
  return {
    id: 'a1',
    name: 't',
    description: '',
    files: { 'index.html': '<!doctype html>' },
    entry: 'index.html',
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('appendMessageToApp', () => {
  it('keeps earlier messages across sequential appends', () => {
    const user = msg('user', '做个记账', 'chat')
    const status = msg('system', '第 1 轮', 'status')
    const tool = msg('assistant', '正在写文件', 'tool')

    const withUser = appendMessageToApp(
      app({ messages: [] }),
      user,
    )
    const withStatus = appendMessageToApp(withUser, status)
    const withTool = appendMessageToApp(withStatus, tool)

    assert.equal(withTool.messages.length, 3)
    assert.equal(withTool.messages[0]?.content, '做个记账')
    assert.equal(withTool.messages[1]?.content, '第 1 轮')
    assert.equal(withTool.messages[2]?.content, '正在写文件')
    assert.ok(withTool.updatedAt >= withUser.updatedAt)
  })

  it('bumps updatedAt so equal-stamp props cannot clobber', () => {
    const base = app({ messages: [], updatedAt: 50 })
    const next = appendMessageToApp(base, msg('assistant', '占位', 'idea'))
    assert.ok(next.updatedAt > base.updatedAt)
    assert.equal(
      shouldAdoptAppSnapshot(next, app({ messages: [], updatedAt: base.updatedAt })),
      false,
    )
  })
})

describe('markMessageActionTaken', () => {
  it('stores actionTaken on the matching prompt and skips no-ops', () => {
    const prompt = msg('assistant', '做好了。', 'prompt')
    const base = app({ messages: [prompt] })
    const next = markMessageActionTaken(base, prompt.id, 'got_it')
    assert.equal(next.messages[0]?.actionTaken, 'got_it')
    assert.equal(markMessageActionTaken(next, prompt.id, 'got_it'), next)
    assert.equal(markMessageActionTaken(base, 'missing', 'got_it'), base)
  })
})

describe('clearAppMessages', () => {
  it('clears transcript, task brief, sessionUsage, and harnessSession; keeps files', () => {
    const base = app({
      messages: [msg('user', 'hi', 'chat'), msg('assistant', 'ok', 'chat')],
      files: { 'main.js': 'console.log(1)' },
      name: 'demo',
      taskBrief: '计划 A',
      sessionUsage: {
        promptTokens: 10,
        completionTokens: 5,
        totalTokens: 15,
        costCny: 0.01,
      },
      sessionModel: 'deepseek-v4-flash',
      sessionModels: ['deepseek-v4-flash'],
      sessionProviderId: 'byok',
      harnessSession: { id: 'hs1', analyzedThrough: 2 },
      pendingAsk: { question: '先这样？', askedAt: 1 },
      pendingContinue: {
        reason: 'aborted',
        lastUserPrompt: '做一个本地待办',
        stoppedAt: 1,
      },
    })
    const next = clearAppMessages(base)
    assert.equal(next.messages.length, 0)
    assert.equal(next.taskBrief, null)
    assert.equal(next.sessionUsage, undefined)
    assert.equal(next.sessionModel, undefined)
    assert.equal(next.sessionModels, undefined)
    assert.equal(next.sessionProviderId, undefined)
    assert.equal(next.harnessSession, undefined)
    assert.equal(next.pendingAsk, null)
    assert.equal(next.pendingContinue, null)
    assert.equal(next.sessionDiagnostics, null)
    assert.equal(next.files['main.js'], 'console.log(1)')
    assert.equal(next.name, 'demo')
    assert.notEqual(next, base)
  })

  it('returns same reference when already empty and no brief/usage', () => {
    const base = app({ messages: [] })
    assert.equal(clearAppMessages(base), base)
  })

  it('clears a harness-only session snapshot', () => {
    const base = app({
      messages: [],
      sessionDiagnostics: {
        errors: [],
        harness: {
          surface: 'voxel',
          reason: 'voxel-intent',
          harnessId: 'official.voxel',
          workspace: 'voxel',
          domain: 'voxel',
          studioMode: 'app',
          requirePreview: true,
          requireTests: 'never',
          previewHost: 'voxel',
          tools: [],
          pinned: false,
          resolveOk: true,
          trail: [],
        },
      },
    })
    const next = clearAppMessages(base)
    assert.equal(next.sessionDiagnostics, null)
    assert.notEqual(next, base)
  })

  it('clears createPending and createDraft', () => {
    const base = app({
      messages: [],
      createPending: true,
      createDraft: {
        categoryId: 'finance',
        topicId: null,
        answers: {},
        customs: {},
      },
    })
    const next = clearAppMessages(base)
    assert.equal(next.createPending, undefined)
    assert.equal(next.createDraft, undefined)
  })
})

describe('preferLiveStudioSnapshot', () => {
  it('keeps a newer transcript and app files over a stale persist snapshot', () => {
    const live = app({
      messages: [msg('user', '记花销，能加一笔和看合计', 'chat')],
      files: {
        'index.html': '<h1>记花销</h1>',
        'main.js': 'pocket.expense.v1',
      },
      name: '记花销',
      updatedAt: 200,
    })
    const stale = app({
      messages: [],
      files: { 'index.html': '<html data-pocket-empty-starter></html>' },
      name: '未命名应用',
      updatedAt: 100,
    })
    const kept = preferLiveStudioSnapshot(live, stale)
    assert.equal(kept.messages[0]?.content, '记花销，能加一笔和看合计')
    assert.equal(kept.files['main.js'], 'pocket.expense.v1')
    assert.equal(kept.name, '记花销')
  })

  it('uses the snapshot when it is the newer write', () => {
    const live = app({ messages: [msg('user', '旧', 'chat')], updatedAt: 100 })
    const next = app({ messages: [msg('user', '新', 'chat')], updatedAt: 200 })
    assert.equal(preferLiveStudioSnapshot(live, next).messages[0]?.content, '新')
  })

  it('does not let a newer blank starter cover a page merged from disk', () => {
    const live = app({
      messages: [msg('user', '记花销，能加一笔和看合计', 'chat')],
      files: {
        'index.html':
          '<main id="app" data-pocket-empty-starter="1"><h1>未命名</h1><p>hint</p></main>',
        'main.js': "console.log('Sepzok app ready')",
      },
      name: '未命名应用',
      updatedAt: 300,
    })
    const next = app({
      messages: [msg('user', '记花销，能加一笔和看合计', 'chat')],
      files: {
        'index.html': '<h1>记花销</h1>',
        'main.js': 'pocket.expense.v1',
      },
      name: '记花销',
      updatedAt: 100,
    })
    const kept = preferLiveStudioSnapshot(live, next)
    assert.equal(kept.files['main.js'], 'pocket.expense.v1')
    assert.equal(kept.files['index.html'], '<h1>记花销</h1>')
    assert.equal(kept.messages[0]?.content, '记花销，能加一笔和看合计')
  })

  it('prefers merged run files when live updatedAt is newer', () => {
    const live = app({
      messages: [msg('user', '加功能', 'chat')],
      files: {
        'index.html': '<h1>旧页面</h1>',
        'main.js': 'old',
      },
      updatedAt: 500,
    })
    const merged = app({
      messages: [msg('user', '加功能', 'chat')],
      files: {
        'index.html': '<h1>新页面</h1>',
        'main.js': 'new',
      },
      updatedAt: 100,
    })
    const kept = preferMergedRunFiles(live, merged)
    assert.equal(kept.files['index.html'], '<h1>新页面</h1>')
    assert.equal(kept.files['main.js'], 'new')
    assert.ok(kept.updatedAt > live.updatedAt)
  })

  it('keeps a typed user chat a newer continuation missed', () => {
    const brief = msg('user', '记花销，能加一笔和看合计', 'chat')
    const plan = msg('assistant', '已经写好计划', 'chat')
    const live = app({ messages: [brief, plan], updatedAt: 100 })
    const next = app({ messages: [plan], updatedAt: 200 })
    const kept = preferLiveStudioSnapshot(live, next)
    assert.equal(kept.messages[0]?.content, '记花销，能加一笔和看合计')
    assert.equal(kept.messages[1]?.content, '已经写好计划')
  })
})

describe('shouldAdoptAppSnapshot', () => {
  it('rejects older updatedAt on same id (stale props)', () => {
    const current = app({ messages: [msg('user', 'hi', 'chat')], updatedAt: 100 })
    const stale = app({ messages: [], updatedAt: 50 })
    assert.equal(shouldAdoptAppSnapshot(current, stale), false)
  })

  it('adopts only strictly newer updatedAt', () => {
    const current = app({ messages: [], updatedAt: 100 })
    assert.equal(
      shouldAdoptAppSnapshot(current, app({ messages: [], updatedAt: 100 })),
      false,
    )
    assert.equal(
      shouldAdoptAppSnapshot(current, app({ messages: [], updatedAt: 101 })),
      true,
    )
  })

  it('keeps in-flight messages when props share the same updatedAt', () => {
    const current = app({
      messages: [msg('assistant', '点子占位', 'idea')],
      updatedAt: 100,
    })
    const staleSameStamp = app({
      messages: [msg('user', '用途财经', 'choice')],
      updatedAt: 100,
    })
    const adopted = adoptStudioAppSnapshot(current, staleSameStamp)
    assert.equal(adopted.messages.length, 1)
    assert.equal(adopted.messages[0]?.content, '点子占位')
  })

  it('folds a usable createPlan from older props when the ref lost it', () => {
    const plan = {
      goal: '',
      items: [
        { id: 'i1', label: '加一笔', status: 'todo' as const },
        { id: 'i2', label: '看合计', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 50,
      name: '记花销',
    }
    const current = app({
      messages: [msg('assistant', '在做', 'chat')],
      updatedAt: 200,
      createPlan: undefined,
    })
    const staleWithPlan = app({
      messages: [],
      updatedAt: 50,
      createPlan: plan,
    })
    const adopted = adoptStudioAppSnapshot(current, staleWithPlan)
    assert.equal(adopted.messages[0]?.content, '在做')
    assert.equal(adopted.createPlan?.items?.length, 2)
    assert.equal(adopted.createPlan?.items?.[0]?.label, '加一笔')
  })

  it('adopts a built disk app over a newer blank-starter stamp', () => {
    const starter = app({
      name: '未命名应用',
      files: {
        'index.html': '<html data-pocket-empty-starter><main id="app"><h1>未命名应用</h1><p>hint</p></main></html>',
        'main.js': "console.log('Sepzok app ready')",
        'styles.css': ':root{}',
      },
      messages: [msg('user', '记花销，能加一笔和看合计', 'chat')],
      updatedAt: 500,
    })
    const built = app({
      name: '记花销',
      files: { 'index.html': '<html><main id="sum">12</main></html>', 'main.js': 'pocket.expense.v1' },
      messages: [msg('user', '记花销，能加一笔和看合计', 'chat')],
      updatedAt: 100,
    })
    assert.equal(shouldAdoptAppSnapshot(starter, built), true)
    const adopted = adoptStudioAppSnapshot(starter, built)
    assert.equal(adopted.name, '记花销')
    assert.match(adopted.files['index.html'] || '', /sum/)
  })

  it('adopts disk bodies when a catalog peel shares updatedAt', () => {
    const peel = app({
      name: '家附近快递点',
      files: {},
      messages: [],
      updatedAt: 100,
    })
    const disk = app({
      name: '家附近快递点',
      files: { 'index.html': '<h1>快递</h1>', 'main.js': 'ok' },
      messages: [msg('user', '附近有哪些点', 'chat')],
      updatedAt: 100,
    })
    assert.equal(diskBodiesOverUnhydratedRow(peel, disk), true)
    assert.equal(shouldAdoptAppSnapshot(peel, disk), true)
    const adopted = adoptStudioAppSnapshot(peel, disk)
    assert.equal(adopted.files['index.html'], '<h1>快递</h1>')
    assert.equal(adopted.messages[0]?.content, '附近有哪些点')
  })

  it('does not let an older full snapshot cover a newer empty tree', () => {
    const wiped = app({
      files: {},
      messages: [msg('user', '删掉页面', 'chat')],
      updatedAt: 300,
    })
    const stale = app({
      files: { 'index.html': '<h1>旧</h1>' },
      messages: [],
      updatedAt: 100,
    })
    assert.equal(diskBodiesOverUnhydratedRow(wiped, stale), false)
    assert.equal(shouldAdoptAppSnapshot(wiped, stale), false)
  })

  it('keeps a turn typed before hydrate and still takes disk bodies', () => {
    const typed = app({
      name: '记账',
      files: {},
      messages: [msg('user', '能翻看上周和上月', 'chat')],
      updatedAt: 400,
    })
    const disk = app({
      name: '记账',
      files: { 'index.html': '<h1>随手记</h1>' },
      messages: [msg('user', '做个记账', 'chat')],
      updatedAt: 100,
    })
    const adopted = adoptDiskBodiesOntoUnhydrated(typed, disk)
    assert.equal(adopted.files['index.html'], '<h1>随手记</h1>')
    assert.ok(adopted.messages.some((row) => row.content === '做个记账'))
    assert.ok(adopted.messages.some((row) => row.content === '能翻看上周和上月'))
    const viaHydrate = adoptStudioHydrateSnapshot(typed, disk)
    assert.equal(viaHydrate.files['index.html'], adopted.files['index.html'])
  })

  it('adopts different app id', () => {
    const current = app({ id: 'a', messages: [], updatedAt: 200 })
    const other = app({ id: 'b', messages: [], updatedAt: 1 })
    assert.equal(shouldAdoptAppSnapshot(current, other), true)
  })
})

describe('shouldSkipNameSave', () => {
  it('skips empty or whitespace-only drafts', () => {
    assert.equal(shouldSkipNameSave('新应用', ''), true)
    assert.equal(shouldSkipNameSave('新应用', '   '), true)
  })

  it('skips when trimmed draft matches current name', () => {
    assert.equal(shouldSkipNameSave('记账本', '记账本'), true)
    assert.equal(shouldSkipNameSave('记账本', '  记账本  '), true)
  })

  it('does not skip when name actually changes', () => {
    assert.equal(shouldSkipNameSave('新应用', '记账本'), false)
  })
})

describe('patchAppName', () => {
  it('returns same reference when unchanged or empty', () => {
    const base = app({
      name: '新应用',
      messages: [msg('user', 'hi', 'chat')],
    })
    assert.equal(patchAppName(base, ''), base)
    assert.equal(patchAppName(base, '  '), base)
    assert.equal(patchAppName(base, '新应用'), base)
  })

  it('patches name and keeps messages/files', () => {
    const user = msg('user', '做个记账', 'chat')
    const base = app({
      name: '新应用',
      messages: [user],
      files: { 'index.html': '<html></html>', 'app.js': '1' },
    })
    const next = patchAppName(base, '  记账本  ')
    assert.notEqual(next, base)
    assert.equal(next.name, '记账本')
    assert.equal(next.messages.length, 1)
    assert.equal(next.messages[0], user)
    assert.equal(next.files['app.js'], '1')
  })
})

describe('patchAppIcon / resolvePersistedAppIcon', () => {
  it('sets, clears, and prefers live over fallback', () => {
    const base = app({ messages: [] })
    const plus = {
      kind: 'catalog' as const,
      id: 'plus',
      color: '#ffffff',
      background: '#3b6ef6',
    }
    const next = patchAppIcon(base, plus)
    assert.notEqual(next, base)
    assert.deepEqual(next.icon, plus)
    assert.equal(patchAppIcon(next, plus), next)
    const cleared = patchAppIcon(next, null)
    assert.equal(cleared.icon, undefined)
    assert.equal(patchAppIcon(cleared, null), cleared)

    assert.deepEqual(resolvePersistedAppIcon(plus, base.icon), plus)
    assert.equal(resolvePersistedAppIcon(null, plus), undefined)
    assert.deepEqual(resolvePersistedAppIcon(undefined, plus), plus)
    assert.equal(resolvePersistedAppIcon(undefined, undefined), undefined)
  })
})

describe('patchAppStudioHarness', () => {
  it('pins and clears without touching other fields', () => {
    const base = app({
      name: '记账',
      messages: [],
    })
    const pinned = patchAppStudioHarness(base, 'community.mini')
    assert.equal(pinned.studioHarnessId, 'community.mini')
    assert.equal(pinned.name, '记账')
    const cleared = patchAppStudioHarness(pinned, undefined)
    assert.equal(cleared.studioHarnessId, undefined)
    assert.equal(patchAppStudioHarness(pinned, 'community.mini'), pinned)
  })
})

describe('enqueuePersistChain', () => {
  it('still runs work after the previous link rejected', async () => {
    const rejected = Promise.reject(new Error('putApp failed'))
    rejected.catch(() => {})
    let ran = false
    await enqueuePersistChain(rejected, async () => {
      ran = true
    })
    assert.equal(ran, true)
  })
})

describe('resolveStudioRunBase', () => {
  it('prefers the live ref when it is newer on the same id', () => {
    const snapshot = app({ messages: [], updatedAt: 10, files: { a: '1' } })
    const live = app({
      messages: [msg('user', 'hi', 'chat')],
      updatedAt: 20,
      files: { a: '2' },
    })
    assert.equal(resolveStudioRunBase(snapshot, live), live)
  })

  it('keeps the send snapshot when live is older or a different app', () => {
    const snapshot = app({ messages: [], updatedAt: 20 })
    const stale = app({ messages: [], updatedAt: 5 })
    assert.equal(resolveStudioRunBase(snapshot, stale), snapshot)
    const other = app({ id: 'other', messages: [], updatedAt: 99 })
    assert.equal(resolveStudioRunBase(snapshot, other), snapshot)
  })

  it('keeps execute when a newer persist dropped it', () => {
    const snapshot = app({
      messages: [],
      updatedAt: 10,
      createPlan: {
        goal: '',
        items: [],
        revision: 1,
        updatedAt: 1,
        executeRequestedAt: 9,
      },
    })
    const live = app({
      messages: [msg('user', '记花销', 'chat')],
      updatedAt: 20,
      createPlan: { goal: '', items: [], revision: 1, updatedAt: 1 },
    })
    const next = resolveStudioRunBase(snapshot, live)
    assert.equal(next.messages.length, 1)
    assert.equal(next.createPlan?.executeRequestedAt, 9)
    const adopted = adoptStudioAppSnapshot(snapshot, live)
    assert.equal(adopted.createPlan?.executeRequestedAt, 9)
  })
})

describe('setLiveStudioAppId', () => {
  it('tracks the mounted Studio app and clears on leave', () => {
    setLiveStudioAppId('app_a')
    assert.equal(isLiveStudioApp('app_a'), true)
    assert.equal(isLiveStudioApp('app_b'), false)
    setLiveStudioAppId(null)
    assert.equal(isLiveStudioApp('app_a'), false)
  })
})
