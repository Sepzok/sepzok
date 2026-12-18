import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import {
  CREATE_PREFS_MARKER,
  CREATE_PREFS_MARKER_EN,
  classifyCreateSituation,
  formatCreatePrefsForAgent,
  inferCreatePrefHint,
  listCreatePrefsToAsk,
  matchCreatePrefAnswer,
  loadCreatePref,
  rememberCreatePref,
  saveCreatePref,
  prefsForStandaloneHtml,
  withCreatePrefsBlock,
} from './createPrefs.ts'

const memory = new Map<string, string>()

before(() => {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
  if (typeof globalThis.window === 'undefined') {
    Object.defineProperty(globalThis, 'window', {
      value: {
        dispatchEvent() {
          return true
        },
        addEventListener() {},
        removeEventListener() {},
      },
      configurable: true,
    })
  }
})

afterEach(() => memory.clear())

describe('createPrefs', () => {
  it('classifies game / chat / media / utility', () => {
    assert.equal(classifyCreateSituation('做个塔防游戏'), 'game')
    assert.equal(classifyCreateSituation('写一个聊天助手'), 'chat')
    assert.equal(classifyCreateSituation('相册里挑图看看'), 'media')
    assert.equal(classifyCreateSituation('记一下每天花销'), 'utility')
  })

  it('asks situation prefs until remembered', () => {
    assert.deepEqual(listCreatePrefsToAsk('utility'), [
      'form',
      'density',
    ])
    rememberCreatePref('density', 'simple')
    assert.equal(loadCreatePref('density').ask, false)
    assert.deepEqual(listCreatePrefsToAsk('utility'), ['form'])
    saveCreatePref('form', { ask: false })
    assert.deepEqual(listCreatePrefsToAsk('utility'), [])
  })

  it('never asks light vs dark, even if settings stored ask', () => {
    rememberCreatePref('surface', 'system')
    saveCreatePref('surface', { ask: true })
    assert.equal(loadCreatePref('surface').value, 'system')
    assert.equal(loadCreatePref('surface').ask, false)
    assert.equal(listCreatePrefsToAsk('utility').includes('surface'), false)
  })

  it('turns ask back on from settings without losing the value', () => {
    rememberCreatePref('form', 'game')
    saveCreatePref('form', { ask: true })
    assert.equal(loadCreatePref('form').value, 'game')
    assert.equal(loadCreatePref('form').ask, true)
    assert.ok(listCreatePrefsToAsk('utility').includes('form'))
  })

  it('infers chip hints from the brief', () => {
    assert.equal(inferCreatePrefHint('projection', '做个 Three.js 小游戏'), '3d')
    assert.equal(inferCreatePrefHint('orientation', '横屏赛车'), 'landscape')
    assert.equal(inferCreatePrefHint('input', '用语音记笔记'), 'voice')
  })

  it('strips game and 3D dims for standalone HTML prefs', () => {
    const coerced = prefsForStandaloneHtml('game', {
      form: 'game',
      projection: '3d',
      orientation: 'landscape',
    })
    assert.equal(coerced.situation, 'utility')
    assert.equal(coerced.overrides?.form, 'app')
    assert.equal(coerced.overrides?.projection, undefined)
    assert.equal(coerced.overrides?.orientation, undefined)
    const block = formatCreatePrefsForAgent(
      coerced.situation,
      '做一场活动介绍',
      coerced.overrides,
    )
    assert.doesNotMatch(block, /游戏画面|游戏方向|立体/)
    const official = formatCreatePrefsForAgent('utility', '记花销')
    assert.match(official, /配色/)
    const emptyGame = prefsForStandaloneHtml('game')
    assert.equal(emptyGame.overrides?.form, 'app')
    const emptyBlock = formatCreatePrefsForAgent(
      emptyGame.situation,
      '做一场活动介绍',
      emptyGame.overrides,
    )
    assert.doesNotMatch(emptyBlock, /游戏画面|游戏方向|形态：游戏/)
  })

  it('injects prefs on the user turn, not as a bare prefix', () => {
    rememberCreatePref('surface', 'light')
    const block = formatCreatePrefsForAgent('utility', '记花销')
    assert.match(block, new RegExp(CREATE_PREFS_MARKER))
    assert.match(block, /配色：浅色/)
    assert.doesNotMatch(block, /app-theme-switch/)
    assert.doesNotMatch(block, /应用内切换/)
    const wrapped = withCreatePrefsBlock('记花销', 'utility')
    assert.ok(wrapped.startsWith('记花销'))
    assert.ok(wrapped.includes(CREATE_PREFS_MARKER))
  })

  it('writes the English prefs block when locale is en', () => {
    rememberCreatePref('surface', 'light')
    const block = formatCreatePrefsForAgent(
      'utility',
      'Log expenses',
      undefined,
      undefined,
      undefined,
      'en',
    )
    assert.match(block, new RegExp(CREATE_PREFS_MARKER_EN.replace(/[[\]]/g, '\\$&')))
    assert.match(block, /colors: light/)
    assert.doesNotMatch(block, /app-theme-switch/)
    assert.doesNotMatch(block, /in-app switch/)
    assert.doesNotMatch(block, /按这些偏好/)
    assert.doesNotMatch(block, /配色：浅色/)
  })

  it('matches chip labels and ids', () => {
    const labelOf = (id: string) =>
      id === 'light' ? '浅色' : id === 'dark' ? '深色' : '跟随系统'
    assert.equal(matchCreatePrefAnswer('surface', '浅色', labelOf), 'light')
    assert.equal(matchCreatePrefAnswer('surface', 'system', labelOf), 'system')
    assert.equal(matchCreatePrefAnswer('surface', '深色', labelOf), 'dark')
    assert.equal(
      matchCreatePrefAnswer('surface', '再加一个倒计时功能', labelOf),
      null,
    )
  })

  it('asks game prefs for projection and orientation', () => {
    const ids = listCreatePrefsToAsk('game')
    assert.ok(ids.includes('form'))
    assert.ok(ids.includes('projection'))
    assert.ok(ids.includes('orientation'))
    assert.ok(!ids.includes('surface'))
    assert.ok(!ids.includes('density'))
  })

  it('keeps custom text through save, load, resolve, and format', () => {
    saveCreatePref('form', { value: 'custom', custom: '通知条', ask: false })
    const loaded = loadCreatePref('form')
    assert.equal(loaded.value, 'custom')
    assert.equal(loaded.custom, '通知条')
    const block = formatCreatePrefsForAgent(
      'utility',
      '做一张通知',
      { form: 'custom' },
      { form: '通知条' },
    )
    assert.match(block, /形态：通知条/)
    assert.doesNotMatch(block, /形态：轻应用/)
  })

  it('does not drop unknown stored text back to the default id', () => {
    saveCreatePref('projection', { value: 'custom', custom: '俯视', ask: false })
    assert.equal(loadCreatePref('projection').custom, '俯视')
    saveCreatePref('projection', { value: '俯视长卷' })
    assert.equal(loadCreatePref('projection').value, 'custom')
    assert.equal(loadCreatePref('projection').custom, '俯视长卷')
  })

  it('maps store domains to situations', () => {
    assert.equal(classifyCreateSituation('', { domain: 'games' }), 'game')
    assert.equal(classifyCreateSituation('', { domain: 'game:动作' }), 'game')
    assert.equal(classifyCreateSituation('', { domain: 'social' }), 'chat')
    assert.equal(classifyCreateSituation('', { domain: 'app:社交' }), 'chat')
    assert.equal(
      classifyCreateSituation('', { domain: 'entertainment' }),
      'media',
    )
    assert.equal(classifyCreateSituation('', { domain: 'office' }), 'utility')
  })

  it('writes the store classification onto the agent prefs block', () => {
    const block = formatCreatePrefsForAgent(
      'utility',
      '记花销',
      { form: 'app' },
      undefined,
      { category: '财经', topic: '收支' },
    )
    assert.match(block, /分类：财经 \/ 收支/)
    const custom = formatCreatePrefsForAgent(
      'utility',
      '露营清单',
      { form: 'app' },
      undefined,
      { category: '露营装备', topic: '物资清单' },
    )
    assert.match(custom, /分类：露营装备 \/ 物资清单/)
  })

  it('skips density for game form and remaps stored page to app', () => {
    const page = formatCreatePrefsForAgent('utility', '做张海报', {
      form: 'page',
    })
    assert.match(page, /形态：轻应用/)
    assert.doesNotMatch(page, /形态：单页/)
    const game = formatCreatePrefsForAgent('game', '做个塔防', {
      form: 'game',
    })
    assert.match(game, /形态：游戏/)
    assert.doesNotMatch(game, /界面信息量/)
  })
})
