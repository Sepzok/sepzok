import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import type { PocketApp } from '../types.ts'
import {
  classifyHostScan,
  homeHostScanAvailable,
  matchAcceptScanApp,
  normalizeAcceptScan,
  normalizeAcceptScanArg,
  resolveHostScanAction,
  setPendingScan,
  consumePendingScan,
  clearPendingScan,
} from './hostScan.ts'
import { currentCastBridge } from './castBridge.ts'
import { currentMineBridge } from './mineBridge.ts'
import { currentTransferBridge, nearbyTransferShipped, registerTransferBridge } from './transferBridge.ts'

function app(partial: Partial<PocketApp> & Pick<PocketApp, 'id'>): PocketApp {
  return {
    name: partial.name || partial.id,
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: partial.updatedAt ?? 1,
    ...partial,
  }
}

describe('classifyHostScan', () => {
  it('leaves a display-shaped code as app text until cast is installed', () => {
    assert.equal(classifyHostScan('D:abcd1234').kind, 'app')
  })

  it('recognizes transfer, lan, and mine connect', () => {
    assert.equal(
      classifyHostScan('sepzok-transfer:v1:abc').kind,
      'transfer',
    )
    assert.equal(classifyHostScan('sepzap-lan:v1:xyz').kind, 'lan')
    assert.equal(
      classifyHostScan(
        'sepzok-device:v1:{"sepzokDevice":"v1","deviceId":"desk_a","name":"Desk"}',
      ).kind,
      'app',
    )
    const mine = classifyHostScan(
      'sepzok-mine:v1:' +
        JSON.stringify({
          sepzokMine: 'v1',
          apiBase: 'https://mine.example.com',
        }),
    )
    assert.equal(mine.kind, 'unknown')
    assert.equal(
      classifyHostScan('https://cloud.test/v1/weixin-chat/g/Ab12Cd').kind,
      'app',
    )
    assert.equal(
      classifyHostScan(
        'https://example.com/pocket-api/v1/openclaw-weixin/q/loginKey99',
      ).kind,
      'app',
    )
    assert.equal(
      classifyHostScan(JSON.stringify({ qrcode: 'loginKey99' })).kind,
      'app',
    )
  })

  it('does not treat a raw key or random URL as a host product code', () => {
    assert.equal(classifyHostScan('plainKeyValue99').kind, 'app')
    assert.equal(classifyHostScan('https://example.test/login').kind, 'app')
  })
})

describe('acceptScan', () => {
  it('normalizes prefixes and matches the longest', () => {
    const got = normalizeAcceptScanArg({
      prefixes: ['note:', 'note:task:', 'note:'],
    })
    assert.deepEqual(got.prefixes, ['note:', 'note:task:'])
    const hit = matchAcceptScanApp(
      [
        app({
          id: 'a',
          updatedAt: 1,
          acceptScan: { prefixes: ['note:'] },
        }),
        app({
          id: 'b',
          updatedAt: 2,
          acceptScan: { prefixes: ['note:task:'] },
        }),
      ],
      'note:task:buy-milk',
    )
    assert.equal(hit?.id, 'b')
  })

  it('rejects empty or catch-all-looking empty prefixes', () => {
    assert.throws(() => normalizeAcceptScanArg({ prefixes: [] }), /prefixes/)
    assert.equal(normalizeAcceptScan({ prefixes: [''] }), undefined)
  })
})

describe('homeHostScanAvailable', () => {
  it('follows cast / transfer / mine bridges (no hard-coded region)', () => {
    assert.equal(
      homeHostScanAvailable(),
      currentCastBridge() != null ||
        (nearbyTransferShipped() && currentTransferBridge() != null) ||
        currentMineBridge() != null,
    )
    const swipe = readFileSync(
      new URL('../app/HostSwipePage.tsx', import.meta.url),
      'utf8',
    )
    assert.match(swipe, /homeHostScanAvailable\(\) \? handleHostScan : undefined/)
    assert.doesNotMatch(swipe, /onHostScan=\{handleHostScan\}/)
  })
})

describe('resolveHostScanAction mineDevice', () => {
  it('leaves a device pair unknown until the mine plugin is installed', () => {
    const raw =
      'sepzok-device:v1:{"sepzokDevice":"v1","deviceId":"d1","name":"Desk","origin":"http://1.2.3.4:9"}'
    assert.deepEqual(resolveHostScanAction(raw, []), { kind: 'unknown' })
  })
})

describe('resolveHostScanAction transfer', () => {
  it('routes transfers only when both the channel and the bridge support them', () => {
    const raw = 'sepzok-transfer:v1:abc'
    const globals = globalThis as Record<string, unknown>
    const previous = Object.getOwnPropertyDescriptor(globals, '__CHANNEL_CAPABILITIES__')
    const unregister = registerTransferBridge({
      NearbyTransferPanel: () => null,
      setNearbyReceiveIntent: () => {},
      cancelNearbyTransfer: async () => {},
    })
    try {
      for (const state of ['off', 'stub', 'on']) {
        globals.__CHANNEL_CAPABILITIES__ = { 'nearby.transfer': state }
        const enabled = state === 'on'
        assert.equal(homeHostScanAvailable(), enabled || !!currentCastBridge() || !!currentMineBridge())
        assert.deepEqual(
          resolveHostScanAction(raw, []),
          enabled ? { kind: 'transfer', joinText: raw } : { kind: 'unknown' },
        )
      }
      unregister()
      assert.deepEqual(resolveHostScanAction(raw, []), { kind: 'unknown' })
    } finally {
      unregister()
      if (previous) Object.defineProperty(globals, '__CHANNEL_CAPABILITIES__', previous)
      else delete globals.__CHANNEL_CAPABILITIES__
    }
  })

  it('leaves transfer unknown until the nearby-transfer plugin is installed', () => {
    if (currentTransferBridge()) return
    assert.deepEqual(
      resolveHostScanAction('sepzok-transfer:v1:abc', []),
      { kind: 'unknown' },
    )
  })
})

describe('resolveHostScanAction', () => {
  it('opens an installed app when acceptScan prefixes match invite or pairing URLs', () => {
    const chat = app({
      id: 'wx1',
      acceptScan: {
        prefixes: ['/v1/weixin-chat/g/', '/v1/openclaw-weixin/q/'],
      },
    })
    const desk = app({
      id: 'oc1',
      acceptScan: { prefixes: ['/v1/openclaw-weixin/q/'] },
    })
    assert.deepEqual(
      resolveHostScanAction('https://x.test/v1/weixin-chat/g/hello1', [chat]),
      {
        kind: 'openApp',
        appId: 'wx1',
        rawValue: 'https://x.test/v1/weixin-chat/g/hello1',
        scanKind: 'app',
      },
    )
    assert.deepEqual(
      resolveHostScanAction(
        'https://example.com/pocket-api/v1/openclaw-weixin/q/loginKey99',
        [desk],
      ),
      {
        kind: 'openApp',
        appId: 'oc1',
        rawValue:
          'https://example.com/pocket-api/v1/openclaw-weixin/q/loginKey99',
        scanKind: 'app',
      },
    )
  })

  it('returns unknown when no installed app declared a matching prefix', () => {
    const chat = app({
      id: 'wx1',
      origin: {
        type: 'official-copy',
        templateId: 'weixin-chat',
        templateVersion: '1.3.1',
        copiedAt: 1,
      },
    })
    assert.deepEqual(
      resolveHostScanAction('https://x.test/v1/weixin-chat/g/hello1', [chat]),
      { kind: 'unknown' },
    )
    assert.deepEqual(
      resolveHostScanAction(
        'https://example.com/pocket-api/v1/openclaw-weixin/q/loginKey99',
        [],
      ),
      { kind: 'unknown' },
    )
  })

  it('routes declared prefixes to that app', () => {
    const note = app({
      id: 'note1',
      acceptScan: { prefixes: ['mynote:'] },
    })
    assert.deepEqual(resolveHostScanAction('mynote:abc', [note]), {
      kind: 'openApp',
      appId: 'note1',
      rawValue: 'mynote:abc',
      scanKind: 'app',
    })
    assert.deepEqual(resolveHostScanAction('https://example.test/x', [note]), {
      kind: 'unknown',
    })
  })
})

describe('pending scan', () => {
  it('consumes once for the matching app', () => {
    clearPendingScan()
    setPendingScan('app-1', { rawValue: 'mynote:1', kind: 'app' })
    assert.equal(consumePendingScan('other'), null)
    assert.deepEqual(consumePendingScan('app-1'), {
      rawValue: 'mynote:1',
      kind: 'app',
    })
    assert.equal(consumePendingScan('app-1'), null)
  })
})
