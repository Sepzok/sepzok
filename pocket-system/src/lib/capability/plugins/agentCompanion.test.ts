import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  agentCompanionApi,
  companionPageApi,
  quickCommandsApi,
  resetAgentCompanionStateForTests,
} from '../../../../plugins/agent-companion/web/state.ts'

describe('agent companion plugins', () => {
  afterEach(() => {
    resetAgentCompanionStateForTests()
  })

  it('shows commands with no page open', () => {
    quickCommandsApi.register({
      id: 'run',
      label: '跑命令',
      prompt: 'run ls',
    })
    quickCommandsApi.setVisible(['run'])
    assert.equal(companionPageApi.getOpen(), null)
    assert.equal(quickCommandsApi.listVisible().length, 1)
    assert.equal(quickCommandsApi.listVisible()[0]!.id, 'run')
  })

  it('opens a page with no commands visible', () => {
    companionPageApi.register({ id: 'preview', title: '预览' })
    companionPageApi.open('preview')
    assert.equal(companionPageApi.getOpen()?.id, 'preview')
    assert.deepEqual(quickCommandsApi.listVisible(), [])
  })

  it('modal presentation is reported by isModalOpen', () => {
    companionPageApi.register({
      id: 'idea',
      title: '灵感',
      presentation: 'modal',
    })
    companionPageApi.open('idea')
    assert.equal(companionPageApi.isModalOpen(), true)
    companionPageApi.register({
      id: 'side',
      title: '侧栏',
      presentation: 'inline',
    })
    companionPageApi.open('side')
    assert.equal(companionPageApi.isModalOpen(), false)
  })

  it('enter(stage) opens page and only that stage commands', () => {
    companionPageApi.register({ id: 'plan', title: '计划' })
    companionPageApi.register({ id: 'preview', title: '预览' })
    quickCommandsApi.register({
      id: 'write-plan',
      label: '写计划',
      prompt: 'update plan',
    })
    quickCommandsApi.register({
      id: 'run-tests',
      label: '跑测试',
      prompt: 'run tests',
    })
    agentCompanionApi.registerStage({
      id: 'plan',
      pageId: 'plan',
      commandIds: ['write-plan'],
      ownerId: 'suite',
    })
    agentCompanionApi.registerStage({
      id: 'preview',
      pageId: 'preview',
      commandIds: ['run-tests'],
      ownerId: 'suite',
    })
    agentCompanionApi.enter('plan')
    assert.equal(companionPageApi.getOpen()?.id, 'plan')
    assert.deepEqual(
      quickCommandsApi.listVisible().map((c) => c.id),
      ['write-plan'],
    )
    agentCompanionApi.enter('preview')
    assert.equal(companionPageApi.getOpen()?.id, 'preview')
    assert.deepEqual(
      quickCommandsApi.listVisible().map((c) => c.id),
      ['run-tests'],
    )
    quickCommandsApi.contribute('other', ['write-plan'])
    agentCompanionApi.leave()
    assert.equal(companionPageApi.getOpen(), null)
    assert.equal(agentCompanionApi.getActiveStageId(), null)
    assert.deepEqual(
      quickCommandsApi.listVisible().map((c) => c.id),
      ['run-tests', 'write-plan'],
    )
  })

  it('primitives remain after companion leave; stage clears', () => {
    companionPageApi.register({ id: 'solo', title: '单独页' })
    quickCommandsApi.register({
      id: 'solo-cmd',
      label: '单独指令',
      prompt: 'solo',
    })
    agentCompanionApi.registerStage({
      id: 'solo',
      pageId: 'solo',
      commandIds: ['solo-cmd'],
    })
    agentCompanionApi.enter('solo')
    agentCompanionApi.leave()
    companionPageApi.open('solo')
    quickCommandsApi.setVisible(['solo-cmd'])
    assert.equal(companionPageApi.getOpen()?.id, 'solo')
    assert.equal(quickCommandsApi.listVisible()[0]?.id, 'solo-cmd')
  })

  it('leave clears stage before close so page listeners see idle stage', () => {
    companionPageApi.register({ id: 'solo', title: '单独页' })
    quickCommandsApi.register({
      id: 'solo-cmd',
      label: '单独指令',
      prompt: 'solo',
    })
    agentCompanionApi.registerStage({
      id: 'solo',
      pageId: 'solo',
      commandIds: ['solo-cmd'],
    })
    agentCompanionApi.enter('solo')
    let stageOnPageClose: string | null | undefined = 'unset'
    const stop = companionPageApi.subscribe(() => {
      if (!companionPageApi.getOpen()) {
        stageOnPageClose = agentCompanionApi.getActiveStageId()
      }
    })
    agentCompanionApi.leave()
    stop()
    assert.equal(stageOnPageClose, null)
  })

  it('a peer-face stage is shown by its host sheet: enter opens no page and closes a stray one', () => {
    companionPageApi.register({ id: 'face', title: '面' })
    companionPageApi.register({ id: 'modal', title: '弹层' })
    agentCompanionApi.registerStage({
      id: 'face',
      pageId: 'face',
      commandIds: [],
      face: 'peer',
    })
    agentCompanionApi.registerStage({
      id: 'modal',
      pageId: 'modal',
      commandIds: [],
    })
    agentCompanionApi.enter('face')
    assert.equal(agentCompanionApi.getActiveStageId(), 'face')
    assert.equal(companionPageApi.getOpen(), null)
    agentCompanionApi.enter('modal')
    assert.equal(companionPageApi.getOpen()?.id, 'modal')
    agentCompanionApi.enter('face')
    assert.equal(companionPageApi.getOpen(), null)
  })
})
