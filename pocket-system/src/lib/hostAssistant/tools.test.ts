import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../capability/context.ts'
import { registerAgentCompanionPlugins } from '../../../plugins/agent-companion/web/registerAgentCompanion.ts'
import { resetAgentCompanionStateForTests } from '../../../plugins/agent-companion/web/state.ts'
import { putApp, resetRestorePointPeelForTests } from '../db.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from '../durableStore/runtime.ts'
import { setLocaleForTests, t } from '../i18n/runtime.ts'
import type { PocketApp } from '../../types.ts'
import {
  clearHostAssistantActions,
  registerHostAssistantActions,
  resetHostAssistantActionsForTests,
} from './actions.ts'
import { executeHostAssistantTool, hostAssistantTools } from './tools.ts'

function installCompanionPlugins(): void {
  registerAgentCompanionPlugins()
  applyHostPlugin('companion-page')
  applyHostPlugin('quick-commands')
  applyHostPlugin('agent-companion')
}

function diskApp(id: string, name: string, extra: Partial<PocketApp> = {}): PocketApp {
  return {
    id,
    name,
    description: '',
    files: { 'index.html': '<p>x</p>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    role: 'app',
    ...extra,
  }
}

describe('hostAssistant tools', () => {
  beforeEach(async () => {
    resetHostPluginRuntimeForTests()
    resetAgentCompanionStateForTests()
    installCompanionPlugins()
    await bootMemoryTreeForTests()
  })

  afterEach(() => {
    resetHostAssistantActionsForTests()
    resetHostPluginRuntimeForTests()
    resetAgentCompanionStateForTests()
    resetRestorePointPeelForTests()
    installDurableTestVfs(null)
    resetDurableRuntime()
  })

  it('customization tools are offered and run only where the conversation exists', async () => {
    const names = () => hostAssistantTools().map((d) => d.function.name)
    assert.ok(names().includes('organize_apps'))
    assert.ok(names().includes('propose_app_mutations'))

    const calls: string[] = []
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {},
      organizeApps: (ask) => calls.push(`organize:${ask}`),
      navigate: () => {},
      listApps: () => [{ id: 'a1', name: '记账', description: '' }],
      proposeAppMutations: () => calls.push('propose'),
    })
    resetHostPluginRuntimeForTests()
    resetAgentCompanionStateForTests()
    assert.ok(!names().includes('organize_apps'))
    assert.ok(!names().includes('propose_app_mutations'))
    assert.ok(names().includes('edit_app'))
    const organize = await executeHostAssistantTool('organize_apps', '{}')
    const propose = await executeHostAssistantTool(
      'propose_app_mutations',
      JSON.stringify({ mutations: [{ op: 'archive', id: 'a1' }] }),
    )
    assert.equal(organize.error, true)
    assert.equal(propose.error, true)
    assert.deepEqual(calls, [])
  })

  it('unknown tool names the closest offered tool', async () => {
    setLocaleForTests('zh-CN')
    const r = await executeHostAssistantTool('list_app', '{}')
    assert.equal(r.error, true)
    assert.equal(r.content, '未知工具：list_app。最接近的工具是 list_apps，请改用它。')
    const none = await executeHostAssistantTool('curl', '{}')
    assert.equal(none.content, '未知工具：curl')
    setLocaleForTests('en')
    const en = await executeHostAssistantTool('list_app', '{}')
    assert.equal(en.content, 'Unknown tool: list_app. The closest tool is list_apps; use it instead.')
  })

  it('suggest_next_steps is always offered, cleans steps, and executes nothing', async () => {
    assert.ok(hostAssistantTools().some((d) => d.function.name === 'suggest_next_steps'))
    const r = await executeHostAssistantTool(
      'suggest_next_steps',
      JSON.stringify({
        steps: ['把首页换成深色', '把首页换成深色', '', '再加一个提醒', '看看有哪些应用', '多余的第四条'],
      }),
    )
    assert.equal(r.error, undefined)
    assert.equal(r.executed, undefined)
    assert.deepEqual(r.nextSteps, ['把首页换成深色', '再加一个提醒', '看看有哪些应用'])
    const none = await executeHostAssistantTool('suggest_next_steps', JSON.stringify({ steps: [] }))
    assert.equal(none.error, undefined)
    assert.ok(!none.nextSteps?.length)
  })

  it('navigate_host and open_app call registered actions', async () => {
    const calls: string[] = []
    registerHostAssistantActions({
      openApp: (id) => calls.push(`open:${id}`),
      editApp: (id) => calls.push(`edit:${id}`),
      organizeApps: (ask) => calls.push(`organize:${ask}`),
      navigate: (t) => calls.push(`nav:${t.kind}`),
      listApps: () => [
        { id: 'a1', name: '记账', description: '日常记账' },
        { id: 'a2', name: '待办', description: '' },
      ],
      proposeAppMutations: () => calls.push('propose'),
    })

    const list = await executeHostAssistantTool('list_apps', '{}')
    assert.equal(list.error, undefined)
    assert.equal(list.executed?.tool, 'list_apps')

    const nav = await executeHostAssistantTool(
      'navigate_host',
      JSON.stringify({ destination: 'manage_apps' }),
    )
    assert.equal(nav.error, undefined)
    assert.deepEqual(calls, ['nav:manageApps'])

    calls.length = 0
    const open = await executeHostAssistantTool(
      'open_app',
      JSON.stringify({ name: '记账' }),
    )
    assert.equal(open.error, undefined)
    assert.deepEqual(calls, ['open:a1'])

    const create = await executeHostAssistantTool(
      'navigate_host',
      JSON.stringify({ destination: 'create', seedDraft: '做一个番茄钟' }),
    )
    assert.equal(JSON.parse(create.content).ok, true)
    assert.equal(calls.at(-1), 'nav:create')
  })

  it('idea handoff is only set when navigate_host asks for ideas', async () => {
    const targets: { kind: string; ideaHandoff?: boolean }[] = []
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {},
      organizeApps: () => {},
      navigate: (target) => {
        targets.push(
          target.kind === 'create'
            ? { kind: target.kind, ideaHandoff: target.ideaHandoff }
            : { kind: target.kind },
        )
      },
      listApps: () => [],
      proposeAppMutations: () => {},
    })
    await executeHostAssistantTool(
      'navigate_host',
      JSON.stringify({
        destination: 'create',
        seedDraft: '还没想好做什么',
        ideaHandoff: true,
      }),
    )
    await executeHostAssistantTool(
      'navigate_host',
      JSON.stringify({ destination: 'create', seedDraft: '做一个番茄钟' }),
    )
    assert.equal(targets[0]?.ideaHandoff, true)
    assert.equal(targets[1]?.ideaHandoff, undefined)
  })

  it('edit_app goes to the edit action and open_app stays on use', async () => {
    const calls: string[] = []
    registerHostAssistantActions({
      openApp: (id) => calls.push(`open:${id}`),
      editApp: (id, seed) => calls.push(seed ? `edit:${id}:${seed}` : `edit:${id}`),
      organizeApps: () => {},
      navigate: () => {},
      listApps: () => [{ id: 'a1', name: '记账', description: '' }],
      proposeAppMutations: () => {},
    })
    const edit = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ name: '记账' }),
    )
    assert.equal(edit.error, undefined)
    assert.equal(edit.executed?.tool, 'edit_app')
    assert.deepEqual(calls, ['edit:a1'])
    const byId = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1', seedDraft: '  把分类改成按月  ' }),
    )
    assert.equal(byId.error, undefined)
    assert.deepEqual(calls, ['edit:a1', 'edit:a1:把分类改成按月'])
    const miss = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'nope' }),
    )
    assert.equal(miss.error, true)
    const none = await executeHostAssistantTool('edit_app', '{}')
    assert.equal(none.error, true)
    assert.match(none.content, /edit_app/)
    assert.deepEqual(calls, ['edit:a1', 'edit:a1:把分类改成按月'])
  })

  it('edit_app blocks standalone new-app requests from attaching to an unrelated existing app', async () => {
    const calls: string[] = []
    registerHostAssistantActions({
      openApp: () => {},
      editApp: (id, seed) => calls.push(seed ? `edit:${id}:${seed}` : `edit:${id}`),
      organizeApps: () => {},
      navigate: () => {},
      listApps: () => [{ id: 'a1', name: '冰箱清库存', description: '' }],
      proposeAppMutations: () => {},
    })

    const blockedZh = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1', seedDraft: '做一个你好页面' }),
      { latestUserText: '做一个你好页面' },
    )
    assert.equal(blockedZh.error, true)
    assert.match(blockedZh.content, /冰箱清库存/)
    assert.match(blockedZh.content, /navigate_host/)
    assert.deepEqual(calls, [])

    const blockedEn = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1', seedDraft: 'make a hello page' }),
      { latestUserText: 'make a hello page' },
    )
    assert.equal(blockedEn.error, true)
    assert.deepEqual(calls, [])

    const namedTarget = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1', seedDraft: '给冰箱清库存做一个你好页面' }),
      { latestUserText: '给冰箱清库存做一个你好页面' },
    )
    assert.equal(namedTarget.error, undefined)

    const anaphoricEdit = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1', seedDraft: '给它做一个统计页面' }),
      { latestUserText: '给它做一个统计页面' },
    )
    assert.equal(anaphoricEdit.error, undefined)

    const directEdit = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1', seedDraft: '把字体调大' }),
      { latestUserText: '把字体调大' },
    )
    assert.equal(directEdit.error, undefined)

    const genericPropEdit = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1', seedDraft: '改一下颜色' }),
      { latestUserText: '改一下颜色' },
    )
    assert.equal(genericPropEdit.error, undefined)

    const mismatchedNamedEdit = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1', seedDraft: '修改简单时钟' }),
      { latestUserText: '修改简单时钟' },
    )
    assert.equal(mismatchedNamedEdit.error, true)
    assert.match(mismatchedNamedEdit.content, /ask_user/)
    assert.match(mismatchedNamedEdit.content, /简单时钟/)
    assert.equal(calls.length, 4)
  })

  it('ask_user returns structured choices without executing any host action', async () => {
    assert.ok(hostAssistantTools().some((d) => d.function.name === 'ask_user'))
    const ok = await executeHostAssistantTool(
      'ask_user',
      JSON.stringify({
        question: '要修改「组间休息」，还是新建一个简单时钟？',
        options: ['修改「组间休息」', '新建一个简单时钟', '修改「组间休息」'],
      }),
    )
    assert.equal(ok.error, undefined)
    assert.equal(ok.executed, undefined)
    assert.deepEqual(ok.ask, {
      question: '要修改「组间休息」，还是新建一个简单时钟？',
      options: ['修改「组间休息」', '新建一个简单时钟'],
    })
    const tooFew = await executeHostAssistantTool(
      'ask_user',
      JSON.stringify({ question: '确认？', options: ['只有一个'] }),
    )
    assert.equal(tooFew.error, true)
  })

  it('edit_app reports a thrown open instead of rejecting', async () => {
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {
        throw new Error('editApp: app missing')
      },
      organizeApps: () => {},
      navigate: () => {},
      listApps: () => [{ id: 'a1', name: '记账', description: '' }],
      proposeAppMutations: () => {},
    })
    const out = await executeHostAssistantTool(
      'edit_app',
      JSON.stringify({ appId: 'a1' }),
    )
    assert.equal(out.error, true)
    assert.match(out.content, /editApp: app missing/)
  })

  it('settings opens the root when no page is named, and rejects an unknown page', async () => {
    const pages: string[] = []
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {},
      organizeApps: () => {},
      navigate: (target) => {
        if (target.kind === 'settings') pages.push(target.settingsPage ?? '')
      },
      listApps: () => [],
      proposeAppMutations: () => {},
    })
    const root = await executeHostAssistantTool(
      'navigate_host',
      JSON.stringify({ destination: 'settings' }),
    )
    assert.equal(root.error, undefined)
    const named = await executeHostAssistantTool(
      'navigate_host',
      JSON.stringify({ destination: 'settings', settingsPage: 'points-manage' }),
    )
    assert.equal(named.error, undefined)
    const bad = await executeHostAssistantTool(
      'navigate_host',
      JSON.stringify({ destination: 'settings', settingsPage: 'not-a-page' }),
    )
    assert.equal(bad.error, true)
    assert.match(bad.content, /未知设置页/)
    assert.deepEqual(pages, ['root', 'points-manage'])
  })

  it('organize_apps opens the organize conversation with the user ask', async () => {
    setLocaleForTests('zh-CN')
    const asks: string[] = []
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {},
      organizeApps: (ask) => asks.push(ask),
      navigate: () => {},
      listApps: () => [],
      proposeAppMutations: () => {},
    })
    const out = await executeHostAssistantTool(
      'organize_apps',
      JSON.stringify({ request: '把工具类放一起' }),
    )
    assert.equal(out.error, undefined)
    assert.equal(out.executed?.tool, 'organize_apps')
    await executeHostAssistantTool('organize_apps', '{}')
    assert.deepEqual(asks, ['把工具类放一起', '帮我整理首页的应用'])
    clearHostAssistantActions()
    const down = await executeHostAssistantTool('organize_apps', '{}')
    assert.equal(down.error, true)
  })

  it('open_app rejects ambiguous names', async () => {
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {},
      organizeApps: () => {},
      navigate: () => {},
      listApps: () => [
        { id: 'x1', name: '笔记', description: '' },
        { id: 'x2', name: '笔记', description: '' },
      ],
      proposeAppMutations: () => {},
    })
    const out = await executeHostAssistantTool(
      'open_app',
      JSON.stringify({ name: '笔记' }),
    )
    assert.equal(out.error, true)
    assert.match(out.content, /多个应用/)
  })

  it('fails when host actions are not registered', async () => {
    clearHostAssistantActions()
    const out = await executeHostAssistantTool(
      'navigate_host',
      JSON.stringify({ destination: 'home' }),
    )
    assert.equal(out.error, true)
    assert.match(out.content, /未就绪/)
  })

  it('propose_app_mutations queues confirm without applying archive', async () => {
    await putApp(diskApp('a1', '记账'))
    const proposed: unknown[] = []
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {},
      organizeApps: () => {},
      navigate: () => {},
      listApps: () => [{ id: 'a1', name: '记账', description: '' }],
      proposeAppMutations: (plan) => proposed.push(plan),
    })
    const out = await executeHostAssistantTool(
      'propose_app_mutations',
      JSON.stringify({
        mutations: [{ op: 'archive', id: 'a1' }],
        rationale: '整理',
      }),
    )
    assert.equal(out.error, undefined)
    assert.equal(proposed.length, 1)
    const body = JSON.parse(out.content) as { awaitingConfirm: boolean }
    assert.equal(body.awaitingConfirm, true)
  })

  it('propose_app_mutations resolves unique name and rejects unknown refs', async () => {
    await putApp(diskApp('a1', '记花销'))
    const proposed: Array<{ mutations: { id: string }[] }> = []
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {},
      organizeApps: () => {},
      navigate: () => {},
      listApps: () => [
        { id: 'a1', name: '记花销', description: '' },
        { id: 'host-only', name: '未落盘', description: '' },
      ],
      proposeAppMutations: (plan) => proposed.push(plan),
    })
    const byName = await executeHostAssistantTool(
      'propose_app_mutations',
      JSON.stringify({
        mutations: [{ op: 'archive', id: '记花销' }],
      }),
    )
    assert.equal(byName.error, undefined)
    assert.equal(proposed.length, 1)
    assert.equal(proposed[0]!.mutations[0]!.id, 'a1')

    const missing = await executeHostAssistantTool(
      'propose_app_mutations',
      JSON.stringify({
        mutations: [{ op: 'archive', id: 'promo-s3-ledger' }],
      }),
    )
    assert.equal(missing.error, true)
    assert.match(missing.content, /未找到应用/)
    assert.equal(proposed.length, 1)

    // A row only the host list knows (e.g. an uncommitted create) is not on disk.
    const hostOnly = await executeHostAssistantTool(
      'propose_app_mutations',
      JSON.stringify({ mutations: [{ op: 'archive', id: 'host-only' }] }),
    )
    assert.equal(hostOnly.error, true)
    assert.equal(proposed.length, 1)
  })

  it('get_account_quota does not invent balances', async () => {
    setLocaleForTests('zh-CN')
    const out = await executeHostAssistantTool('get_account_quota', '{}')
    const body = JSON.parse(out.content) as {
      state?: string
      remainingDisplay: string | null
      lastSpendDisplay: string | null
      unitZh?: string
      suggestedSettingsPage: string | null
      hint?: string
    }
    assert.equal(
      Object.prototype.hasOwnProperty.call(body, 'remaining'),
      false,
    )
    assert.equal(
      Object.prototype.hasOwnProperty.call(body, 'lastSpend'),
      false,
    )
    assert.equal(body.unitZh, '点')
    if (body.state === 'loggedOut') {
      assert.equal(body.remainingDisplay, null)
      assert.equal(body.suggestedSettingsPage, 'points-manage')
      assert.match(body.hint ?? '', /登录/)
      assert.doesNotMatch(body.hint ?? '', /积分/)
    } else if (body.remainingDisplay == null) {
      assert.equal(body.suggestedSettingsPage, 'points-manage')
      const pointsNav = t('settings.nav.pointsManage')
      assert.match(body.hint ?? '', new RegExp(pointsNav.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      assert.doesNotMatch(body.hint ?? '', /积分管理/)
    } else {
      assert.equal(typeof body.remainingDisplay, 'string')
      assert.match(body.hint ?? '', /remainingDisplay/)
      assert.doesNotMatch(body.hint ?? '', /万|K\/M/)
    }
  })

  it('get_account_quota source never puts stored remaining in tool JSON', () => {
    const text = readFileSync(
      new URL('./tools.ts', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(text, /remaining:\s*gate\.remaining/)
    assert.doesNotMatch(text, /lastSpend:\s*gate\.lastSpend/)
    assert.match(text, /remainingDisplay/)
    assert.match(text, /formatPointCount\(gate\.remaining\)/)
  })
})