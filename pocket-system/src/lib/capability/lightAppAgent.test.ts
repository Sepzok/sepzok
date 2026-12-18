import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import {
  agentCallCapability,
  agentListCapabilities,
  runtimeInvokeCapability,
  runtimeListCapabilities,
  setOfficialHostInvokeTestHooks,
} from '../gateway/agent.ts'
import {
  clearPendingQuickAction,
  peekPendingQuickAction,
} from '../quickActions.ts'
import {
  openInstalledLightApp,
  resetLightAppInvokeForTests,
  setLightAppListApps,
  setLightAppOpenApp,
} from './lightAppInvoke.ts'
import {
  resetLightAppGrantsForTests,
  upsertLightAppGrant,
  revokeLightAppGrantsForPrincipal,
} from './lightAppGrants.ts'
import { APP_ACCESS_DENIED } from '../appAccess/types.ts'

afterEach(() => {
  clearPendingQuickAction()
  resetLightAppInvokeForTests()
  resetLightAppGrantsForTests()
  setOfficialHostInvokeTestHooks(null)
})

function app(partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>): PocketApp {
  return {
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

const notes = app({
  id: 'notes-1',
  name: '随手记',
  packageKey: 'notes',
  quickActions: [{ id: 'write', label: '记一笔' }],
})

describe('agent light-app capabilities', () => {
  it('lists type light-app even when the gateway is unpaired', async () => {
    setLightAppListApps(async () => [notes])
    setOfficialHostInvokeTestHooks({
      listGateway: async () => {
        throw new Error('gateway unpaired')
      },
    })
    const text = await agentListCapabilities()
    assert.notEqual(text.includes('没有'), true)
    const parsed = JSON.parse(text) as Array<{
      connectionId: string
      type: string
      name: string
    }>
    assert.ok(parsed.some((row) => row.type === 'light-app' && row.connectionId === 'pkg:notes'))
    assert.ok(parsed.some((row) => row.name === 'write'))
  })

  it('omits apps without a surface', async () => {
    setLightAppListApps(async () => [app({ id: 'bare', name: '空应用' })])
    setOfficialHostInvokeTestHooks({
      listGateway: async () => [],
    })
    const text = await agentListCapabilities()
    assert.match(
      text,
      /本机互联|On-device connection|no authorized external capabilities|没有/,
    )
    assert.doesNotMatch(text, /"type": "light-app"/)
  })

  it('call_capability on pkg: never hits the gateway and queues the action after grant', async () => {
    const opened: string[] = []
    let gatewayCalls = 0
    setLightAppListApps(async () => [notes])
    setLightAppOpenApp((id) => opened.push(id))
    setOfficialHostInvokeTestHooks({
      hasInvokeGrant: async () => true,
      invokeGateway: async () => {
        gatewayCalls += 1
        throw new Error('invokeGatewayCapability should not run')
      },
    })
    const text = await agentCallCapability(
      'pkg:notes',
      'write',
      JSON.stringify({ text: '买牛奶' }),
    )
    const parsed = JSON.parse(text) as { ok: boolean; kind: string; appId: string }
    assert.equal(parsed.ok, true)
    assert.equal(parsed.kind, 'opened')
    assert.equal(parsed.appId, 'notes-1')
    assert.equal(gatewayCalls, 0)
    assert.deepEqual(opened, [])
    assert.deepEqual(peekPendingQuickAction('notes-1'), {
      id: 'write',
      arguments: { text: '买牛奶' },
    })
  })

  it('returns app_access_denied before writing pending', async () => {
    const opened: string[] = []
    setLightAppListApps(async () => [notes])
    setLightAppOpenApp((id) => opened.push(id))
    setOfficialHostInvokeTestHooks({
      hasInvokeGrant: async () => false,
      invokeGateway: async () => {
        throw new Error('invokeGatewayCapability should not run')
      },
    })
    const text = await agentCallCapability(
      'pkg:notes',
      'write',
      JSON.stringify({ text: '买牛奶' }),
    )
    const parsed = JSON.parse(text) as {
      error: string
      scope: string
      targetAppId: string
    }
    assert.equal(parsed.error, APP_ACCESS_DENIED)
    assert.equal(parsed.scope, 'invoke')
    assert.equal(parsed.targetAppId, 'notes-1')
    assert.equal(peekPendingQuickAction('notes-1'), null)
    assert.deepEqual(opened, [])
  })

  it('runtime invoke of pkg:/light: needs a grant then opens', async () => {
    setLightAppListApps(async () => [notes])
    setLightAppOpenApp(() => {})
    await assert.rejects(
      () => runtimeInvokeCapability('caller', 'pkg:notes', 'write', {}),
      /未授权/,
    )
    upsertLightAppGrant({
      principal: 'app:caller',
      connectionId: 'pkg:notes',
      capabilities: ['write'],
      enabled: true,
    })
    const result = await runtimeInvokeCapability('caller', 'pkg:notes', 'write', {
      text: '买牛奶',
    })
    assert.ok(result)
  })

  it('runtime list includes granted pkg:/light: routes', async () => {
    setLightAppListApps(async () => [notes])
    upsertLightAppGrant({
      principal: 'app:caller',
      connectionId: 'pkg:notes',
      capabilities: ['write'],
      enabled: true,
    })
    setOfficialHostInvokeTestHooks({
      isPaired: () => true,
      listGateway: async () => [
        {
          connectionId: 'http-conn',
          connectionLabel: '搜索',
          name: 'search',
          type: 'http',
          readOnly: true,
          confirmRequired: false,
          description: '搜',
          inputSchema: { type: 'object' },
        },
      ],
    })
    const listed = await runtimeListCapabilities('caller')
    assert.ok(
      listed.some((row) => {
        const id =
          row && typeof row === 'object' && 'connectionId' in row
            ? String((row as { connectionId: string }).connectionId)
            : ''
        return id === 'pkg:notes'
      }),
    )
    assert.ok(
      listed.some((row) => {
        const id =
          row && typeof row === 'object' && 'connectionId' in row
            ? String((row as { connectionId: string }).connectionId)
            : ''
        return id === 'http-conn'
      }),
    )
  })

  it('runtime list skips the gateway when unpaired', async () => {
    setLightAppListApps(async () => [notes])
    upsertLightAppGrant({
      principal: 'app:caller',
      connectionId: 'pkg:notes',
      capabilities: ['write'],
      enabled: true,
    })
    let listed = 0
    setOfficialHostInvokeTestHooks({
      isPaired: () => false,
      listGateway: async () => {
        listed += 1
        return [
          {
            connectionId: 'http-conn',
            connectionLabel: '搜索',
            name: 'search',
            type: 'http',
            readOnly: true,
            confirmRequired: false,
            description: '搜',
            inputSchema: { type: 'object' },
          },
        ]
      },
    })
    const rows = await runtimeListCapabilities('caller')
    assert.equal(listed, 0)
    assert.equal(
      rows.some((row) => {
        const id =
          row && typeof row === 'object' && 'connectionId' in row
            ? String((row as { connectionId: string }).connectionId)
            : ''
        return id === 'pkg:notes'
      }),
      true,
    )
    assert.equal(
      rows.some((row) => {
        const id =
          row && typeof row === 'object' && 'connectionId' in row
            ? String((row as { connectionId: string }).connectionId)
            : ''
        return id === 'http-conn'
      }),
      false,
    )
  })

  it('revokeLightAppGrantsForPrincipal drops the grant so invoke is denied again', async () => {
    setLightAppListApps(async () => [notes])
    setLightAppOpenApp(() => {})
    upsertLightAppGrant({
      principal: 'app:caller',
      connectionId: 'pkg:notes',
      capabilities: ['write'],
      enabled: true,
    })
    await runtimeInvokeCapability('caller', 'pkg:notes', 'write', {})
    revokeLightAppGrantsForPrincipal('app:caller')
    await assert.rejects(
      () => runtimeInvokeCapability('caller', 'pkg:notes', 'write', {}),
      /未授权/,
    )
  })
})

describe('openInstalledLightApp', () => {
  it('opens through the bound host sink', () => {
    const opened: string[] = []
    setLightAppOpenApp((id) => opened.push(id))
    openInstalledLightApp('demo-reply-chat')
    assert.deepEqual(opened, ['demo-reply-chat'])
  })

  it('throws when the host has not registered a sink', () => {
    assert.throws(() => openInstalledLightApp('demo-reply-chat'), /未注册/)
  })
})
