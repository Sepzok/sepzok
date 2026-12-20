import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  abortMessageForHostGrantSync,
  areRequestedCapabilitiesGranted,
  capabilityInvokeAllowedUnpaired,
  capabilityLane,
  grantableCapabilityRequests,
  isLightAppOnlyCapabilityRequests,
  resolveGrantTargets,
} from './grantsCovered.ts'
import type { GatewayConnectionInfo, GatewayGrant } from './types.ts'
import {
  resetLightAppGrantsForTests,
  upsertLightAppGrant,
} from '../capability/lightAppGrants.ts'

const acmeA: GatewayConnectionInfo = {
  id: 'acme-a',
  type: 'http',
  provider: 'acme',
  enabled: true,
  label: 'A',
  routes: [],
}
const acmeB: GatewayConnectionInfo = {
  id: 'acme-b',
  type: 'http',
  provider: 'acme',
  enabled: true,
  label: 'B',
  routes: [],
}
const llm: GatewayConnectionInfo = {
  id: 'sepzok-llm',
  type: 'http',
  provider: 'openai_compat',
  enabled: true,
  label: 'LLM',
  routes: [],
}

describe('capabilityInvokeAllowedUnpaired', () => {
  it('admits only web chat requests to first-use pairing', (t) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'location')
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, 'location', previous)
      else Reflect.deleteProperty(globalThis, 'location')
    })
    const location = { hostname: 'localhost' }
    Object.defineProperty(globalThis, 'location', { value: location, configurable: true })
    const chat = { connectionId: 'sepzok-llm', name: 'chat_completions' }
    for (const method of ['invoke', 'invokeStream']) {
      assert.equal(capabilityInvokeAllowedUnpaired({ ...chat, method }), true)
      assert.equal(capabilityInvokeAllowedUnpaired({ ...chat, method, name: 'other' }), false)
      assert.equal(capabilityInvokeAllowedUnpaired({ ...chat, method, connectionId: 'acme-a' }), false)
    }
    assert.equal(capabilityInvokeAllowedUnpaired({ ...chat, method: 'other' }), false)
    for (const hostname of ['appassets.androidplatform.net', 'appassets.sepzok.runtime', 'appassets.sepzok.desktop']) {
      location.hostname = hostname
      assert.equal(capabilityInvokeAllowedUnpaired({ ...chat, method: 'invoke' }), false)
    }
  })

  it('allows listCapabilities, light-app, and host-local without gateway', () => {
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'listCapabilities',
        connectionId: '',
      }),
      true,
    )
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'invoke',
        connectionId: 'pkg:demo-notes',
      }),
      true,
    )
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'invoke',
        connectionId: 'sepzok-decision',
      }),
      true,
    )
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'invoke',
        connectionId: 'sepzok-ocr',
      }),
      true,
    )
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'invoke',
        connectionId: 'sepzok-llm',
      }),
      false,
    )
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'invoke',
        connectionId: 'sepzok-web',
        name: 'web_search',
        webSearchEngine: 'local-engine',
      }),
      true,
    )
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'invoke',
        connectionId: 'sepzok-web',
        name: 'news_headlines',
        webSearchEngine: 'local-engine',
      }),
      false,
    )
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'invoke',
        connectionId: 'sepzok-web',
        name: 'web_search',
        webSearchEngine: 'wsa',
      }),
      false,
    )
    assert.equal(
      capabilityInvokeAllowedUnpaired({
        method: 'invoke',
        connectionId: '',
      }),
      false,
    )
  })
})

describe('resolveGrantTargets', () => {
  it('returns connectionId when set', () => {
    assert.deepEqual(
      resolveGrantTargets(
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
        [llm, acmeA],
      ),
      ['sepzok-llm'],
    )
  })

  it('rewrites pocket-* official ids to sepzap-*', () => {
    assert.deepEqual(
      resolveGrantTargets(
        { connectionId: 'pocket-speech', capabilities: ['speech_recognize'] },
        [llm],
      ),
      ['sepzok-speech'],
    )
    assert.deepEqual(
      resolveGrantTargets(
        { connectionId: 'pocket-llm', capabilities: ['chat_completions'] },
        [llm],
      ),
      ['sepzok-llm'],
    )
  })

  it('matches enabled provider connections', () => {
    assert.deepEqual(
      resolveGrantTargets({ provider: 'acme', capabilities: ['read'] }, [
        llm,
        acmeA,
        { ...acmeB, enabled: false },
      ]),
      ['acme-a'],
    )
  })
})

describe('capabilityLane', () => {
  it('splits light-app, host-device, and outbound', () => {
    assert.equal(capabilityLane('pkg:notes'), 'light-app')
    assert.equal(capabilityLane('light:box'), 'light-app')
    assert.equal(capabilityLane('sepzok-camera'), 'host-device')
    assert.equal(capabilityLane('sepzok-speech'), 'outbound')
    assert.equal(capabilityLane('sepzok-llm'), 'outbound')
    assert.equal(capabilityLane(''), 'outbound')
  })
})

describe('grantableCapabilityRequests', () => {
  it('keeps mixed speech + light when paired', () => {
    const rows = grantableCapabilityRequests(
      [
        {
          connectionId: 'light:box',
          capabilities: ['add-todo'],
        },
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_recognize'],
        },
      ],
      true,
    )
    assert.deepEqual(
      rows.map((row) => row.connectionId),
      ['light:box', 'sepzok-speech'],
    )
  })

  it('drops gateway rows when unpaired so a light request can still grant', () => {
    const rows = grantableCapabilityRequests(
      [
        {
          connectionId: 'light:box',
          capabilities: ['add-todo'],
        },
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_recognize'],
        },
      ],
      false,
    )
    assert.deepEqual(rows, [
      { connectionId: 'light:box', capabilities: ['add-todo'] },
    ])
  })

  it('detects light-app-only grantable rows that must not wait on gateway config', () => {
    assert.equal(
      isLightAppOnlyCapabilityRequests([
        { connectionId: 'light:box', capabilities: ['add-todo'] },
        { connectionId: 'pkg:notes', capabilities: ['save'] },
      ]),
      true,
    )
    assert.equal(
      isLightAppOnlyCapabilityRequests([
        { connectionId: 'light:box', capabilities: ['add-todo'] },
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_recognize'],
        },
      ]),
      false,
    )
    assert.equal(isLightAppOnlyCapabilityRequests([]), false)
    assert.equal(isLightAppOnlyCapabilityRequests(undefined), false)
  })

  it('is empty when unpaired and only speech is requested', () => {
    assert.deepEqual(
      grantableCapabilityRequests(
        [
          {
            connectionId: 'sepzok-speech',
            capabilities: ['speech_recognize'],
          },
        ],
        false,
      ),
      [],
    )
  })
})

describe('areRequestedCapabilitiesGranted', () => {
  it('is true when empty requests', () => {
    assert.equal(
      areRequestedCapabilitiesGranted('x', [], { connections: [], grants: [] }),
      true,
    )
  })

  it('treats host-local light-app grants as covering pkg:/light: requests', () => {
    resetLightAppGrantsForTests()
    assert.equal(
      areRequestedCapabilitiesGranted(
        'caller',
        [{ connectionId: 'pkg:notes', capabilities: ['write'] }],
        { connections: [], grants: [] },
      ),
      false,
    )
    upsertLightAppGrant({
      principal: 'app:caller',
      connectionId: 'pkg:notes',
      capabilities: ['write'],
      enabled: true,
    })
    assert.equal(
      areRequestedCapabilitiesGranted(
        'caller',
        [{ connectionId: 'pkg:notes', capabilities: ['write'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
    resetLightAppGrantsForTests()
  })

  it('treats a pocket-* request as granted on the sepzap-* connection', () => {
    const speech: GatewayConnectionInfo = {
      id: 'sepzok-speech',
      type: 'http',
      provider: 'ondevice_speech',
      enabled: true,
      label: 'Speech',
      routes: [],
    }
    const grants: GatewayGrant[] = [
      {
        principal: 'app:demo',
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize', 'speech_synthesis'],
        enabled: true,
      },
    ]
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [
          {
            connectionId: 'pocket-speech',
            capabilities: ['speech_recognize', 'speech_synthesis'],
          },
        ],
        { connections: [speech], grants },
      ),
      true,
    )
  })

  it('treats a legacy pocket-* grant as covering the sepzap-* request', () => {
    const speech: GatewayConnectionInfo = {
      id: 'sepzok-speech',
      type: 'http',
      provider: 'ondevice_speech',
      enabled: true,
      label: 'Speech',
      routes: [],
    }
    const grants: GatewayGrant[] = [
      {
        principal: 'app:demo',
        connectionId: 'pocket-speech',
        capabilities: ['speech_recognize'],
        enabled: true,
      },
    ]
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] }],
        { connections: [speech], grants },
      ),
      true,
    )
  })

  it('is true when all caps granted on targets', () => {
    const grants: GatewayGrant[] = [
      {
        principal: 'app:demo',
        connectionId: 'sepzok-llm',
        capabilities: ['chat_completions'],
        enabled: true,
      },
    ]
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [
          {
            connectionId: 'sepzok-llm',
            capabilities: ['chat_completions'],
          },
        ],
        { connections: [llm], grants },
      ),
      true,
    )
  })

  it('is false when grant missing', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [
          {
            connectionId: 'sepzok-llm',
            capabilities: ['chat_completions'],
          },
        ],
        { connections: [llm], grants: [] },
      ),
      false,
    )
  })

  it('is false when sepzok-speech exists but is not granted', () => {
    const speech: GatewayConnectionInfo = {
      id: 'sepzok-speech',
      type: 'http',
      provider: 'zaoget_speech',
      enabled: true,
      label: 'Speech',
      routes: [],
    }
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
        ],
        {
          connections: [llm, speech],
          grants: [
            {
              principal: 'app:demo',
              connectionId: 'sepzok-llm',
              capabilities: ['chat_completions'],
              enabled: true,
            },
          ],
        },
      ),
      false,
    )
  })

  it('ignores disabled sepzok-speech the same as missing', () => {
    const speechOff: GatewayConnectionInfo = {
      id: 'sepzok-speech',
      type: 'http',
      provider: 'zaoget_speech',
      enabled: false,
      label: 'Speech',
      routes: [],
    }
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
        ],
        {
          connections: [llm, speechOff],
          grants: [
            {
              principal: 'app:demo',
              connectionId: 'sepzok-llm',
              capabilities: ['chat_completions'],
              enabled: true,
            },
          ],
        },
      ),
      true,
    )
  })

  it('treats sepzok-image as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-image', capabilities: ['image_generation'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-translate as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-translate', capabilities: ['translate'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-camera as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-camera', capabilities: ['camera_preview'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-detect as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-detect', capabilities: ['detect', 'watch'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-media as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-media', capabilities: ['media_pick'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-files as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-files', capabilities: ['files_save'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-store as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [
          {
            connectionId: 'sepzok-store',
            capabilities: ['store_read', 'store_write'],
          },
        ],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-activity as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-activity', capabilities: ['activity_steps'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-motion as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-motion', capabilities: ['motion'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('treats sepzok-shake as host-local and never requires a grant', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-shake', capabilities: ['shake'] }],
        { connections: [], grants: [] },
      ),
      true,
    )
  })

  it('still requires sepzok-llm when it is the only host connection', () => {
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }],
        { connections: [], grants: [] },
      ),
      false,
    )
  })

  it('ignores missing sepzok-llm until that connection exists', () => {
    const speech: GatewayConnectionInfo = {
      id: 'sepzok-speech',
      type: 'http',
      provider: 'ondevice_speech',
      enabled: true,
      label: 'Speech',
      routes: [],
    }
    const grants: GatewayGrant[] = [
      {
        principal: 'app:demo',
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize'],
        enabled: true,
      },
    ]
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
        ],
        { connections: [speech], grants },
      ),
      true,
    )
  })

  it('ignores missing sepzok-speech until that connection exists', () => {
    const grants: GatewayGrant[] = [
      {
        principal: 'app:demo',
        connectionId: 'sepzok-llm',
        capabilities: ['chat_completions'],
        enabled: true,
      },
    ]
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
        ],
        { connections: [llm], grants },
      ),
      true,
    )
  })

  it('does not abort grant when LLM sync fails but speech is ready', () => {
    const speech: GatewayConnectionInfo = {
      id: 'sepzok-speech',
      type: 'http',
      provider: 'ondevice_speech',
      enabled: true,
      label: 'Speech',
      routes: [],
    }
    assert.equal(
      abortMessageForHostGrantSync({
        requests: [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
        ],
        connections: [speech],
        llm: { status: 'error', message: '无法连接 Sepzok LLM 代理' },
      }),
      null,
    )
  })

  it('aborts grant when only LLM was requested and it is not ready', () => {
    assert.equal(
      abortMessageForHostGrantSync({
        requests: [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
        ],
        connections: [],
        llm: { status: 'skipped', message: '还没登录线上服务' },
      }),
      '还没登录线上服务',
    )
  })

  it('is false when only one of two provider targets granted', () => {
    const grants: GatewayGrant[] = [
      {
        principal: 'app:demo',
        connectionId: 'acme-a',
        capabilities: ['read'],
        enabled: true,
      },
    ]
    assert.equal(
      areRequestedCapabilitiesGranted(
        'demo',
        [{ provider: 'acme', capabilities: ['read'] }],
        { connections: [acmeA, acmeB], grants },
      ),
      false,
    )
  })
})
