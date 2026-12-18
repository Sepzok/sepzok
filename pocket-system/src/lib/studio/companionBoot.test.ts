import assert from 'node:assert/strict'
import { afterEach, beforeEach, it } from 'node:test'
import { registerAgentCompanionPlugins } from '../../../plugins/agent-companion/web/registerAgentCompanion.ts'
import {
  applyHostPlugin,
  emitHostPluginChange,
  resetHostPluginRuntimeForTests,
} from '../capability/context.ts'
import {
  markInitialHostReconcileComplete,
  resetHostBootstrapForTests,
} from '../capability/hostBootstrap.ts'
import { quickCommandsApi } from './agentCompanion.ts'
import { afterCompanionBoot, isCompanionBootPending } from './companionBoot.ts'

const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
beforeEach(() => {
  resetHostPluginRuntimeForTests()
  resetHostBootstrapForTests()
  registerAgentCompanionPlugins()
  Object.defineProperty(globalThis, 'window', { value: new EventTarget(), configurable: true })
})
afterEach(() => {
  if (previous) Object.defineProperty(globalThis, 'window', previous)
  else Reflect.deleteProperty(globalThis, 'window')
  resetHostPluginRuntimeForTests()
  resetHostBootstrapForTests()
})

it('waits for all three companion spaces, activates once and ignores parked sessions', () => {
  const activated: string[] = []
  const parked = afterCompanionBoot(() => { activated.push('parked') })
  assert.ok(parked)
  parked()
  applyHostPlugin('companion-page')
  assert.equal(isCompanionBootPending(), true)
  afterCompanionBoot(() => { activated.push('foreground') })
  applyHostPlugin('quick-commands')
  emitHostPluginChange()
  assert.equal(isCompanionBootPending(), true)
  assert.deepEqual(activated, [])
  applyHostPlugin('agent-companion')
  emitHostPluginChange()
  markInitialHostReconcileComplete()
  emitHostPluginChange()
  assert.equal(isCompanionBootPending(), false)
  assert.deepEqual(activated, ['foreground'])
  afterCompanionBoot(() => { activated.push('next') })
  assert.deepEqual(activated, ['foreground', 'next'])
})

it('does not mask missing providers after initial reconciliation', () => {
  applyHostPlugin('companion-page')
  markInitialHostReconcileComplete()
  assert.equal(isCompanionBootPending(), false)
  assert.throws(() => quickCommandsApi.listVisible(), /快捷指令未装配/)
})
