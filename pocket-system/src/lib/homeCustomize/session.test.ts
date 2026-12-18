import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../capability/context.ts'
import { registerAgentCompanionPlugins } from '../../../plugins/agent-companion/web/registerAgentCompanion.ts'
import { resetAgentCompanionStateForTests } from '../../../plugins/agent-companion/web/state.ts'
import { agentCompanionApi, quickCommandsApi } from '../studio/agentCompanion.ts'
import { resetCommandChromeForTests } from '../studio/commandChrome.tsx'
import { resetCompanionPageBodiesForTests } from '../studio/companionPageBodies.ts'
import { resetCompanionPageFootsForTests } from '../studio/companionPageFoots.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { activateHomeCustomize } from '../../home-customize/activate.tsx'
import {
  HOME_CUSTOMIZE_COMMAND_IDS,
  HOME_CUSTOMIZE_OWNER,
  HOME_CUSTOMIZE_PAGE,
} from './ids.ts'
import {
  enterHomeManage,
  exitHomeManage,
  readHomeManage,
} from '../library/homeManage.ts'
import { openHomeCustomizeConversation } from './open.ts'
import {
  bindHomeCustomizeHost,
  closeHomeCustomize,
  endHomeCustomize,
  getHomeCustomizeState,
  mountHomeCustomizeSurface,
  requestHomeCustomize,
  resetHomeCustomizeForTests,
} from './session.ts'

const PLAN = {
  mutations: [{ op: 'archive' as const, id: 'a1' }],
  rationale: '整理',
}

function bindHost(hasKey = true): void {
  bindHomeCustomizeHost({
    hasKey,
    apps: [],
    onApplied: async () => {},
    onGoSettings: () => {},
  })
}

describe('home customization package on the companion seats', () => {
  let deactivate: (() => void) | null = null

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    resetHostPluginRuntimeForTests()
    resetAgentCompanionStateForTests()
    resetCommandChromeForTests()
    resetCompanionPageBodiesForTests()
    resetCompanionPageFootsForTests()
    resetHomeCustomizeForTests()
    registerAgentCompanionPlugins()
    applyHostPlugin('companion-page')
    applyHostPlugin('quick-commands')
    applyHostPlugin('agent-companion')
  })

  afterEach(() => {
    deactivate?.()
    deactivate = null
    resetHomeCustomizeForTests()
    resetHostPluginRuntimeForTests()
    resetAgentCompanionStateForTests()
  })

  function open(req: Parameters<typeof requestHomeCustomize>[0], hasKey = true) {
    requestHomeCustomize(req)
    bindHost(hasKey)
    deactivate = activateHomeCustomize()
  }

  it('opens on the chat face with no face keys until there is a plan', () => {
    open({ surface: 'home' })
    assert.equal(agentCompanionApi.getActiveStageId(), HOME_CUSTOMIZE_PAGE.chat)
    assert.deepEqual(quickCommandsApi.listVisible(), [])
    assert.equal(agentCompanionApi.getStage(HOME_CUSTOMIZE_PAGE.chat)?.face, 'peer')
  })

  it('a request that carries a plan opens on the plan face with both keys', () => {
    open({ surface: 'home', plan: PLAN })
    assert.equal(agentCompanionApi.getActiveStageId(), HOME_CUSTOMIZE_PAGE.plan)
    assert.deepEqual(
      quickCommandsApi.listVisible().map((c) => c.id),
      [...HOME_CUSTOMIZE_COMMAND_IDS],
    )
    assert.equal(getHomeCustomizeState().face, 'plan')
  })

  it('without a key there is no plan face and no keys', () => {
    open({ surface: 'home' }, false)
    assert.equal(agentCompanionApi.getActiveStageId(), HOME_CUSTOMIZE_PAGE.chat)
    assert.deepEqual(quickCommandsApi.listVisible(), [])
  })

  it('a plan can be flipped away from and back with the face keys', () => {
    open({ surface: 'home', plan: PLAN })
    agentCompanionApi.enter(HOME_CUSTOMIZE_PAGE.chat)
    assert.equal(agentCompanionApi.getActiveStageId(), HOME_CUSTOMIZE_PAGE.chat)
    assert.equal(getHomeCustomizeState().face, 'chat')
    agentCompanionApi.enter(HOME_CUSTOMIZE_PAGE.plan)
    assert.equal(agentCompanionApi.getActiveStageId(), HOME_CUSTOMIZE_PAGE.plan)
  })

  it('closing the sheet leaves the seats clean for the next package', () => {
    open({ surface: 'home', plan: PLAN })
    closeHomeCustomize()
    deactivate?.()
    deactivate = null
    assert.equal(agentCompanionApi.getActiveStageId(), null)
    assert.deepEqual(quickCommandsApi.listVisible(), [])
    assert.equal(agentCompanionApi.getStage(HOME_CUSTOMIZE_PAGE.chat), null)
    assert.equal(
      quickCommandsApi.listVisible().some((c) => c.id.startsWith(HOME_CUSTOMIZE_OWNER)),
      false,
    )
  })

  it('another package taking the seat steps the sheet down', () => {
    open({ surface: 'home' })
    agentCompanionApi.registerStage({
      id: 'other-stage',
      pageId: 'other-stage',
      commandIds: [],
      face: 'peer',
    })
    agentCompanionApi.enter('other-stage')
    assert.equal(getHomeCustomizeState().open, false)
  })

  it('ending one surface leaves the other surface alone and forgets the talk', () => {
    requestHomeCustomize({ surface: 'library' })
    endHomeCustomize('home')
    assert.equal(getHomeCustomizeState().open, true)
    endHomeCustomize('library')
    assert.equal(getHomeCustomizeState().open, false)
    assert.equal(getHomeCustomizeState().surface, null)
  })

  it('a request opens the sheet on exactly one surface', () => {
    requestHomeCustomize({ surface: 'library', ask: '  把工具放一起 ' })
    const s = getHomeCustomizeState()
    assert.equal(s.surface, 'library')
    assert.equal(s.pendingAsk, '把工具放一起')
  })

  it('the home entry opens the conversation and manage mode together', () => {
    openHomeCustomizeConversation({ ask: '帮我整理首页的应用', plan: PLAN })
    const s = getHomeCustomizeState()
    assert.equal(s.open, true)
    assert.equal(s.surface, 'home')
    assert.equal(s.pendingAsk, '帮我整理首页的应用')
    assert.equal(s.face, 'plan')
    assert.equal(readHomeManage(), true)
    exitHomeManage()
  })

  it('closing the home conversation exits home manage mode', () => {
    openHomeCustomizeConversation({ ask: '帮我整理首页的应用', plan: PLAN })
    assert.equal(readHomeManage(), true)
    closeHomeCustomize()
    assert.equal(getHomeCustomizeState().open, false)
    assert.equal(readHomeManage(), false)
  })

  it('closing the library conversation does not exit home manage mode', () => {
    enterHomeManage()
    requestHomeCustomize({ surface: 'library' })
    closeHomeCustomize()
    assert.equal(getHomeCustomizeState().open, false)
    assert.equal(readHomeManage(), true)
    exitHomeManage()
  })

  it('the home entry fails visibly where the conversation does not exist', () => {
    resetHostPluginRuntimeForTests()
    assert.throws(() => openHomeCustomizeConversation({ ask: 'x' }), /没有首页定制对话/)
    assert.equal(getHomeCustomizeState().open, false)
    assert.equal(readHomeManage(), false)
  })

  it('a dev double mount (activate, clean up, activate) keeps the plan face', () => {
    requestHomeCustomize({ surface: 'home', plan: PLAN })
    bindHost()
    activateHomeCustomize()()
    deactivate = activateHomeCustomize()
    assert.equal(agentCompanionApi.getActiveStageId(), HOME_CUSTOMIZE_PAGE.plan)
  })

  it('a new plan while on the chat face brings the sheet back to the plan', () => {
    open({ surface: 'home', plan: PLAN })
    agentCompanionApi.enter(HOME_CUSTOMIZE_PAGE.chat)
    requestHomeCustomize({
      surface: 'home',
      plan: { mutations: [{ op: 'archive', id: 'a2' }] },
    })
    assert.equal(agentCompanionApi.getActiveStageId(), HOME_CUSTOMIZE_PAGE.plan)
  })

  it('the conversation ends when the last sheet for a surface goes away, not on a remount', async () => {
    requestHomeCustomize({ surface: 'home' })
    const first = mountHomeCustomizeSurface('home')
    first()
    const second = mountHomeCustomizeSurface('home')
    await Promise.resolve()
    assert.equal(getHomeCustomizeState().open, true)
    second()
    await Promise.resolve()
    assert.equal(getHomeCustomizeState().open, false)
  })
})
