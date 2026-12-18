import assert from 'node:assert/strict'
import { it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { aiGuidance, offersOfficialLogin, resolveAiGuidance } from './aiGuidance.ts'

const guest = { signedIn: false, local: false, login: true, byok: true }

it('prioritizes sign-in for guests, without overriding an explicit local model', () => {
  assert.equal(resolveAiGuidance(guest).page, 'online-account')
  assert.equal(resolveAiGuidance({ ...guest, byok: false }).page, 'online-account')
  assert.equal(resolveAiGuidance({ ...guest, signedIn: true }).page, 'ai')
  assert.equal(resolveAiGuidance({ ...guest, pinnedLocal: true, local: true }).page, 'ai-ondevice')
})

it('open builds offer the available AI settings and never an account page', () => {
  assert.equal(resolveAiGuidance({ ...guest, login: false, byok: false, local: true }).page, 'ai-ondevice')
  assert.equal(resolveAiGuidance({ ...guest, login: false, byok: false }).page, 'ai')
  const flags = globalThis as { __POCKET_CLOUD_BUILD__?: boolean }
  try {
    flags.__POCKET_CLOUD_BUILD__ = false
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    assert.equal(offersOfficialLogin(), false)
    assert.deepEqual(aiGuidance(), {
      page: 'ai', body: 'chrome.channelGuide.byokHelp', action: 'chrome.channelGuide.byokAction',
    })
  } finally {
    installChannelSlot(null)
    delete flags.__POCKET_CLOUD_BUILD__
  }
})
