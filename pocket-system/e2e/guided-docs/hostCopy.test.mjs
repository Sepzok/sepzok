import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  hostCopy,
  assertKeyInBothLocales,
  listHelpArticleIds,
} = require('./hostCopy.js')
const { listFlowIds } = require('./scenarios/registry.js')

describe('hostCopy', () => {
  it('reads the same i18n key in both locales', () => {
    assert.equal(hostCopy('zh-CN', 'chrome.createGuide.brief.start'), '开始制作')
    assert.equal(hostCopy('en', 'chrome.createGuide.brief.start'), 'Start making')
    assertKeyInBothLocales('studio.ask.acceptLayout')
    assertKeyInBothLocales('studio.ask.accept')
  })

  it('reads node text from the plugin bundles', () => {
    assert.equal(hostCopy('zh-CN', 'settings.mineDevices.title'), '我的设备')
    assertKeyInBothLocales('settings.mineDevices.confirmBody')
    assertKeyInBothLocales('display.cast.title')
  })

  it('throws when a key is missing instead of copying another locale', () => {
    assert.throws(() => hostCopy('en', 'not.a.real.key'), /missing i18n key/)
  })

  it('lists every help article id from catalog.ts', () => {
    const ids = listHelpArticleIds()
    assert.ok(ids.includes('start-tabs'))
    assert.ok(ids.includes('make-preview'))
    assert.ok(ids.includes('account-login'))
    assert.equal(new Set(ids).size, ids.length)
  })

  it('registers guest-home next to account-login', () => {
    const flows = listFlowIds()
    assert.ok(flows.includes('account-login'))
    assert.ok(flows.includes('account-settings-login'))
    assert.ok(flows.includes('account-session'))
    assert.ok(flows.includes('guest-home'))
    assert.ok(flows.includes('parked-overlay-continues'))
    assert.ok(flows.includes('create-remix'))
    assert.ok(flows.includes('create-voxel'))
    assert.ok(flows.includes('create-idea-fork'))
    assert.ok(flows.includes('create-idea-again'))
    assert.ok(flows.includes('create-idea-pick-prior'))
    assert.ok(flows.includes('create-layout-iterate'))
    assert.ok(flows.includes('create-fill-iterate'))
    assert.ok(flows.includes('create-auto-make'))
    assert.ok(flows.includes('create-work-chrome'))
    assert.ok(flows.includes('dock-voice-hold'))
    assert.ok(flows.includes('chat-timeline'))
    assert.ok(flows.includes('menu-chat-history'))
    assert.ok(flows.includes('voxel-open'))
  })
})
