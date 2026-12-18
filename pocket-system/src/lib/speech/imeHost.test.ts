import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  __resetIssueJournalMemoryForTests,
  listIssues,
} from '../diagnostics/issueJournal.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { installAndroidOssXSlot } from '../capability/androidOssXSlot.ts'
import {
  applySpeechImeProfile,
  canUseSpeechImeHost,
  handleImeBridgeRequest,
  openSpeechImeSettings,
  readSpeechImeStatus,
  setCurrentSpeechImeKeyboard,
  showSpeechImePicker,
  syncSpeechImePrefs,
  unclaimSpeechImeKeyboard,
} from '../../../plugins/composition-input/web/imeHost.ts'

function mockLocalStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

describe('speech IME host bridge', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
  })

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('canUseSpeechImeHost is false without pluginCall', () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: {},
    }
    assert.equal(canUseSpeechImeHost(), false)
  })

  it('does not call the IME plugin when the channel slot is absent', () => {
    const bridge = {
      pluginCall() {
        throw new Error('channel off must not call the IME plugin')
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.throws(
      () => syncSpeechImePrefs({ asrPackId: 'speech-asr' }),
      /当前安装包没有输入法/,
    )
  })

  it('reads status via imeRpc on the bridge object', () => {
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'composition-input') throw new Error(pluginId)
        if (method === 'status') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              enabled: true,
              current: false,
              engineInstalled: true,
              asrPackId: 'speech-asr-ondevice-zh',
              asrReady: true,
              micGranted: true,
              presenceLevel: 40,
            },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    const snap = readSpeechImeStatus()
    assert.equal(snap.available, true)
    assert.equal(snap.enabled, true)
    assert.equal(snap.current, false)
    assert.equal(snap.asrPackId, 'speech-asr-ondevice-zh')
    assert.equal(snap.presenceLevel, 40)
  })

  it('strips cloud ASR ids when syncing prefs', () => {
    const calls: { method: string; body: string }[] = []
    const bridge = {
      pluginCall(
        this: unknown,
        _token: string,
        pluginId: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'composition-input') throw new Error(pluginId)
        calls.push({ method, body: bodyJson })
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { enabled: false, asrReady: false, asrPackId: '' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    syncSpeechImePrefs({ asrPackId: 'speech-asr' })
    assert.equal(calls[0]?.method, 'syncPrefs')
    assert.match(calls[0]?.body || '', /"asrPackId":""/)
    syncSpeechImePrefs({ secretPad: false, keySound: true, keyHaptics: false })
    assert.equal(calls[1]?.method, 'syncPrefs')
    assert.match(calls[1]?.body || '', /"secretPad":false/)
    assert.match(calls[1]?.body || '', /"keySound":true/)
    assert.match(calls[1]?.body || '', /"keyHaptics":false/)
    openSpeechImeSettings()
    showSpeechImePicker()
    assert.deepEqual(
      calls.slice(2).map((c) => c.method),
      ['openSettings', 'showPicker'],
    )
  })

  it('strips cloud ASR ids when applying a Studio profile', () => {
    const calls: { method: string; body: string }[] = []
    const bridge = {
      pluginCall(
        this: unknown,
        _token: string,
        pluginId: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'composition-input') throw new Error(pluginId)
        calls.push({ method, body: bodyJson })
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { enabled: true, title: '店员听写', asrPackId: '' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    const snap = applySpeechImeProfile({
      title: '店员听写',
      asrPackId: 'speech-asr',
    })
    assert.equal(calls[0]?.method, 'applyProfile')
    assert.match(calls[0]?.body || '', /"asrPackId":""/)
    assert.equal(snap.title, '店员听写')
  })

  it('status on the iframe bridge is honest when native IME is missing', async () => {
    ;(globalThis as { window: unknown }).window = {}
    const snap = await handleImeBridgeRequest({
      source: 'sepzap-ime',
      type: 'request',
      id: 1,
      method: 'status',
    })
    assert.deepEqual(snap, {
      available: false,
      enabled: false,
      current: false,
      engineInstalled: false,
      asrPackId: '',
      asrReady: false,
      micGranted: false,
      presenceLevel: 50,
      title: '',
      holdLabel: '',
      readyHint: '',
      claimedAppId: '',
      hasKeyboard: false,
      inputViewActive: false,
      secret: false,
      inputType: 0,
      keyboardHeightPx: 280,
      currentKeyboardAppId: '',
      keyboardApps: [],
      secretPad: true,
      keySound: true,
      keyHaptics: true,
      surface: 'none',
    })
  })

  it('routes composing and key methods through imeRpc', async () => {
    const calls: { method: string; body: string }[] = []
    const bridge = {
      pluginCall(
        this: unknown,
        _token: string,
        pluginId: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'composition-input') throw new Error(pluginId)
        calls.push({ method, body: bodyJson })
        if (method === 'surrounding') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { before: '你好', after: '', selected: '' },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: { ok: true } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    const around = await handleImeBridgeRequest({
      source: 'sepzap-ime',
      type: 'request',
      id: 10,
      method: 'surrounding',
      params: { before: 8, after: 4 },
    })
    assert.deepEqual(around, { before: '你好', after: '', selected: '' })
    await handleImeBridgeRequest({
      source: 'sepzap-ime',
      type: 'request',
      id: 11,
      method: 'setComposing',
      params: { text: 'ni', cursor: 1 },
    })
    await handleImeBridgeRequest({
      source: 'sepzap-ime',
      type: 'request',
      id: 12,
      method: 'finishComposing',
    })
    await handleImeBridgeRequest({
      source: 'sepzap-ime',
      type: 'request',
      id: 13,
      method: 'sendKey',
      params: { code: 'DEL' },
    })
    await handleImeBridgeRequest({
      source: 'sepzap-ime',
      type: 'request',
      id: 14,
      method: 'pinyinType',
      params: { letter: 'n' },
    })
    await handleImeBridgeRequest({
      source: 'sepzap-ime',
      type: 'request',
      id: 15,
      method: 'pinyinPick',
      params: { index: 0 },
    })
    assert.deepEqual(
      calls.map((c) => c.method),
      [
        'surrounding',
        'setComposing',
        'finishComposing',
        'sendKey',
        'pinyinType',
        'pinyinPick',
      ],
    )
    assert.match(calls[0]?.body || '', /"before":8/)
    assert.match(calls[3]?.body || '', /"code":"DEL"/)
  })

  it('claim without an opened app fails honestly', async () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: {
        pluginCall() {
          return JSON.stringify({ ok: true, status: 200, body: {} })
        },
      },
    }
    installAndroidOssXSlot()
    await assert.rejects(
      () =>
        handleImeBridgeRequest({
          source: 'sepzap-ime',
          type: 'request',
          id: 2,
          method: 'claim',
        }),
      /claim 须在已打开的轻应用里调用/,
    )
  })

  it('routes keyboard-app management through imeRpc', () => {
    const calls: { method: string; body: string }[] = []
    const bridge = {
      pluginCall(
        this: unknown,
        _token: string,
        pluginId: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'composition-input') throw new Error(pluginId)
        calls.push({ method, body: bodyJson })
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            enabled: false,
            claimedAppId: 'pocket-kb-b',
            currentKeyboardAppId: 'pocket-kb-b',
            keyboardApps: [
              { appId: 'pocket-kb-a', title: 'Keyboard A' },
              { appId: 'pocket-kb-b', title: '' },
            ],
          },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    const snap = setCurrentSpeechImeKeyboard('pocket-kb-b')
    assert.equal(calls[0]?.method, 'setCurrent')
    assert.match(calls[0]?.body || '', /"appId":"pocket-kb-b"/)
    assert.equal(snap.currentKeyboardAppId, 'pocket-kb-b')
    assert.equal(snap.keyboardApps.length, 2)
    assert.equal(snap.keyboardApps[0]?.title, 'Keyboard A')
    unclaimSpeechImeKeyboard('pocket-kb-a')
    assert.equal(calls[1]?.method, 'unclaim')
    assert.match(calls[1]?.body || '', /"appId":"pocket-kb-a"/)
    setCurrentSpeechImeKeyboard('')
    assert.equal(calls[2]?.method, 'setCurrent')
    assert.match(calls[2]?.body || '', /"appId":""/)
    setCurrentSpeechImeKeyboard('__qwerty__')
    assert.equal(calls[3]?.method, 'setCurrent')
    assert.match(calls[3]?.body || '', /"appId":"__qwerty__"/)
  })

  it('records failed setCurrent in the activity journal', () => {
    const prevStorage = globalThis.localStorage
    mockLocalStorage()
    __resetIssueJournalMemoryForTests()
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'composition-input') throw new Error(pluginId)
        assert.equal(method, 'setCurrent')
        return JSON.stringify({
          ok: false,
          status: 500,
          body: {
            error: '输入法设置失败，请再试',
            code: 'ime_internal_error',
            detail: 'StackOverflowError',
          },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    try {
      assert.throws(
        () => setCurrentSpeechImeKeyboard('__qwerty__'),
        /输入法设置失败，请再试/,
      )
      const rows = listIssues({ kind: 'host' })
      assert.equal(rows.some((row) => row.tags.includes('ime')), true)
      assert.equal(
        rows.some((row) => /StackOverflowError/.test(row.message)),
        true,
      )
    } finally {
      __resetIssueJournalMemoryForTests()
      if (prevStorage) {
        Object.defineProperty(globalThis, 'localStorage', {
          configurable: true,
          value: prevStorage,
        })
      } else {
        delete (globalThis as { localStorage?: Storage }).localStorage
      }
    }
  })

  it('journals expected 400 IME errors', () => {
    const prevStorage = globalThis.localStorage
    mockLocalStorage()
    __resetIssueJournalMemoryForTests()
    const bridge = {
      pluginCall(this: unknown) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({
          ok: false,
          status: 400,
          body: { error: '没有这个键盘应用', code: 'ime_no_such_app' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    try {
      assert.throws(() => setCurrentSpeechImeKeyboard('gone'), /没有这个键盘应用/)
      const issues = listIssues({ kind: 'host' })
      assert.equal(issues.length, 1)
      assert.match(issues[0]!.message, /ime\.setCurrent/)
      assert.match(issues[0]!.message, /没有这个键盘应用/)
    } finally {
      __resetIssueJournalMemoryForTests()
      if (prevStorage) {
        Object.defineProperty(globalThis, 'localStorage', {
          configurable: true,
          value: prevStorage,
        })
      } else {
        delete (globalThis as { localStorage?: Storage }).localStorage
      }
    }
  })

  it('keeps the IME error when the journal helper has no detail', () => {
    const prevStorage = globalThis.localStorage
    mockLocalStorage()
    __resetIssueJournalMemoryForTests()
    const bridge = {
      pluginCall() {
        return 'not-json'
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    try {
      assert.throws(() => readSpeechImeStatus(), /输入法接口返回的数据解析失败/)
    } finally {
      __resetIssueJournalMemoryForTests()
      if (prevStorage) {
        Object.defineProperty(globalThis, 'localStorage', {
          configurable: true,
          value: prevStorage,
        })
      } else {
        delete (globalThis as { localStorage?: Storage }).localStorage
      }
    }
  })

  it('uses SepzokIos.imeRpc on the installed iOS app', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      imeRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) throw new Error('must call on bridge')
        if (method === 'status') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { enabled: true, current: false, engineInstalled: true },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
    assert.equal(canUseSpeechImeHost(), true)
    assert.equal(readSpeechImeStatus().available, true)
  })

  it('status with available false stays unavailable', () => {
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) throw new Error('must call on bridge')
        if (pluginId !== 'composition-input') throw new Error(pluginId)
        if (method !== 'status') throw new Error(method)
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { available: false, enabled: false, current: false },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    const snap = readSpeechImeStatus()
    assert.equal(snap.available, false)
    assert.equal(snap.surface, 'none')
  })
})
