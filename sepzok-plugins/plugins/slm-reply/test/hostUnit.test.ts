import assert from 'node:assert/strict'
import test from 'node:test'
import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import { hostPlugin, hostRegistration } from '../web/host-units/slm-chat-facade.ts'

test('slm-reply exposes the slm-chat-facade host unit', () => {
  assert.equal(hostPlugin.id, 'slm-chat-facade')
  assert.equal(hostPlugin.kind, 'llm-provider')
  assert.equal(hostRegistration.settingsVisible, false)
  assert.equal(hostRegistration.skipGeneric, true)
  const contributions = (hostRegistration.contributions ?? []) as HostContribution[]
  assert.equal(contributions.length, 1)
  assert.equal(contributions[0]?.point, 'ai.generation')
  assert.equal(contributions[0]?.aiGeneration?.purposeId, 'slm')
  assert.equal(contributions[0]?.aiGeneration?.hubGroup, 'dialogue')
})