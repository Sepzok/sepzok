import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  RETIRE_LEGACY_CHROME_KEY,
  isRetiredComposeSceneKey,
  isRetiredLegacyChromeApp,
  purgeRetiredLegacyChrome,
} from './retireLegacyChrome.ts'

describe('retireLegacyChrome', () => {
  it('flags iframe homes and scene-domain apps', () => {
    assert.equal(isRetiredLegacyChromeApp({ id: 'pocket-home-v3' }), true)
    assert.equal(isRetiredLegacyChromeApp({ id: 'x', presetId: 'home-v1' }), true)
    assert.equal(
      isRetiredLegacyChromeApp({ id: 'x', packageKey: 'pocket.students' }),
      true,
    )
    assert.equal(
      isRetiredLegacyChromeApp({ id: 'x', packageKey: 'pocket.reader' }),
      true,
    )
    assert.equal(isRetiredLegacyChromeApp({ id: 'today-workbench' }), false)
    assert.equal(isRetiredLegacyChromeApp({ id: 'pocket-ledger' }), false)
  })

  it('flags retired compose scene keys', () => {
    assert.equal(isRetiredComposeSceneKey('pocket.scene.life-rhythm'), true)
    assert.equal(isRetiredComposeSceneKey('pocket.scene.delivery-desk'), true)
    assert.equal(isRetiredComposeSceneKey('pocket.scene.teacher-workday'), true)
    assert.equal(isRetiredComposeSceneKey('pocket.scene.home.home-v1'), false)
  })

  it('flags factory copies without presetId (phone personal apps)', () => {
    assert.equal(
      isRetiredLegacyChromeApp({
        id: 'app-copied',
        name: '阅读书房的副本',
      }),
      true,
    )
    assert.equal(
      isRetiredLegacyChromeApp({
        id: 'app-origin',
        name: '自定义名',
        origin: { templateId: 'pocket-reader' },
      }),
      true,
    )
    assert.equal(
      isRetiredLegacyChromeApp({
        id: 'app-files',
        name: '摘录本',
        files: {
          'main.js': '/* pocket domain: pocket.reader */\nvar STORAGE_KEY = "pocket-domain-reader";',
        },
      }),
      true,
    )
    assert.equal(
      isRetiredLegacyChromeApp({ id: 'app-ok', name: '记账' }),
      false,
    )
    assert.equal(
      isRetiredLegacyChromeApp({ id: 'app-task', name: '任务' }),
      false,
    )
  })

  it('skips the device scan after the one-time flag', async () => {
    const original = globalThis.localStorage
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem(key: string) {
          return key === RETIRE_LEGACY_CHROME_KEY ? '1' : null
        },
        setItem() {},
        removeItem() {},
      },
    })
    try {
      assert.deepEqual(await purgeRetiredLegacyChrome(), [])
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: original,
      })
    }
  })
})
