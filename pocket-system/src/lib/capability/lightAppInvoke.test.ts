import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import {
  clearPendingQuickAction,
  consumePendingQuickAction,
  peekPendingQuickAction,
} from '../quickActions.ts'
import { consumePendingDelivery } from '../scene/delivery.ts'
import { getPortHostNotice, resetPortHostNoticeForTests } from '../scene/portHostNotice.ts'
import type { PortDecl } from '../scene/types.ts'
import {
  invokeLightAppCapability,
  isLightAppCapabilitySource,
  isLightAppConnectionId,
  lightAppConnectionId,
  listLightAppCapabilities,
  portRouteName,
  resetLightAppInvokeForTests,
  setLightAppGetApp,
  setLightAppListApps,
  resolveLightAppCapability,
  LIGHT_APP_CAPABILITY_TYPE,
} from './lightAppInvoke.ts'
import { LightAppInvokeError } from './lightAppInvokeError.ts'

afterEach(() => {
  clearPendingQuickAction()
  resetLightAppInvokeForTests()
  resetPortHostNoticeForTests()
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

const writeAction = { id: 'write', label: '记一笔', description: '记下一条' }
const textIn: PortDecl = {
  id: 'inbox',
  direction: 'input',
  payloadType: 'text',
  label: '接收文字',
}
const dataIn: PortDecl = {
  id: 'data',
  direction: 'input',
  payloadType: 'data',
  mimeType: 'application/json',
}
const textOut: PortDecl = {
  id: 'ready',
  direction: 'output',
  payloadType: 'text',
}

describe('listLightAppCapabilities', () => {
  it('reads library meta including apps that are not open', () => {
    const notes = app({
      id: 'notes-1',
      name: '随手记',
      packageKey: 'notes',
      quickActions: [writeAction],
    })
    const caps = listLightAppCapabilities([notes])
    assert.equal(caps.length, 1)
    assert.equal(caps[0]?.connectionId, 'pkg:notes')
    assert.equal(caps[0]?.name, 'write')
    assert.equal(caps[0]?.type, LIGHT_APP_CAPABILITY_TYPE)
    assert.equal(caps[0]?.connectionId.startsWith('app:'), false)
  })

  it('uses light:{appId} when packageKey is missing', () => {
    const notes = app({
      id: 'uuid-app',
      name: '记事',
      quickActions: [writeAction],
    })
    const caps = listLightAppCapabilities([notes])
    assert.equal(caps[0]?.connectionId, 'light:uuid-app')
    assert.equal(isLightAppConnectionId(caps[0]!.connectionId), true)
    assert.notEqual(caps[0]?.connectionId, `app:${notes.id}`)
  })

  it('omits apps without a surface, home, and archived', () => {
    const bare = app({ id: 'bare', name: '空应用' })
    const home = app({
      id: 'home-1',
      name: '首页',
      role: 'home',
      quickActions: [writeAction],
    })
    const archived = app({
      id: 'old',
      name: '归档',
      archivedAt: 9,
      quickActions: [writeAction],
    })
    const caps = listLightAppCapabilities([bare, home, archived])
    assert.equal(caps.length, 0)
    assert.equal(isLightAppCapabilitySource(bare), false)
    assert.equal(isLightAppCapabilitySource(home), false)
    assert.equal(isLightAppCapabilitySource(archived), false)
  })

  it('picks the newest instance for a shared packageKey', () => {
    const older = app({
      id: 'a',
      name: '旧',
      packageKey: 'notes',
      updatedAt: 1,
      quickActions: [{ id: 'old', label: '旧操作' }],
    })
    const newer = app({
      id: 'b',
      name: '新',
      packageKey: 'notes',
      updatedAt: 9,
      quickActions: [writeAction],
    })
    const caps = listLightAppCapabilities([older, newer])
    assert.equal(caps.length, 1)
    assert.equal(caps[0]?.name, 'write')
    assert.equal(caps[0]?.connectionLabel, '新')
  })

  it('prefixes a port when its id collides with a quickAction', () => {
    const mixed = app({
      id: 'mix',
      name: '混合',
      packageKey: 'mix',
      quickActions: [{ id: 'inbox', label: '收件' }],
      ports: [textIn],
    })
    const caps = listLightAppCapabilities([mixed])
    const names = caps.map((row) => row.name).sort()
    assert.deepEqual(names, ['inbox', 'port:inbox'])
    assert.equal(portRouteName(mixed, 'inbox'), 'port:inbox')
  })

  it('includes input ports and skips output-only apps', () => {
    const portsApp = app({
      id: 'ports',
      name: '场景端口',
      packageKey: 'scene-ports',
      ports: [textIn, textOut],
    })
    const outOnly = app({
      id: 'out',
      name: '只出',
      ports: [textOut],
    })
    const caps = listLightAppCapabilities([portsApp, outOnly])
    assert.equal(caps.length, 1)
    assert.equal(caps[0]?.name, 'inbox')
    assert.equal(caps[0]?.type, LIGHT_APP_CAPABILITY_TYPE)
  })

  it('discovers port-only apps from catalog slim rows (toListAppRow shape)', async () => {
    const { toListAppRow } = await import('../appListRow.ts')
    const full = app({
      id: 'ports',
      name: '场景端口',
      packageKey: 'scene-ports',
      ports: [textIn],
      files: { 'index.html': '<html></html>' },
    })
    const slim = toListAppRow(full)
    assert.equal(slim.ports?.[0]?.id, 'inbox')
    const caps = listLightAppCapabilities([slim])
    assert.equal(caps.length, 1)
    assert.equal(caps[0]?.connectionId, 'pkg:scene-ports')
    assert.equal(caps[0]?.name, 'inbox')
  })
})

describe('invokeLightAppCapability', () => {
  it('writes quickAction pending and offers notice without opening', async () => {
    const notes = app({
      id: 'notes-1',
      name: '随手记',
      packageKey: 'notes',
      quickActions: [writeAction],
    })
    const opened: string[] = []
    const result = await invokeLightAppCapability({
      apps: [notes],
      connectionId: 'pkg:notes',
      name: 'write',
      arguments: { text: '买牛奶' },
      openApp: (id) => {
        opened.push(id)
      },
    })
    assert.deepEqual(result, {
      ok: true,
      kind: 'opened',
      appId: 'notes-1',
      name: 'write',
    })
    assert.deepEqual(opened, [])
    assert.deepEqual(peekPendingQuickAction('notes-1'), {
      id: 'write',
      arguments: { text: '买牛奶' },
    })
    assert.equal(getPortHostNotice()?.kind, 'success')
    assert.equal(getPortHostNotice()?.targetAppId, 'notes-1')
    assert.equal(getPortHostNotice()?.appName, '随手记')
    assert.deepEqual(consumePendingQuickAction('notes-1'), {
      id: 'write',
      arguments: { text: '买牛奶' },
    })
  })

  it('unwraps capability.invoke envelope so consume() sees arguments.text', async () => {
    const notes = app({
      id: 'notes-1',
      name: '随手记',
      packageKey: 'notes',
      quickActions: [writeAction],
    })
    await invokeLightAppCapability({
      apps: [notes],
      connectionId: 'pkg:notes',
      name: 'write',
      arguments: { arguments: { text: '买牛奶' } },
      openApp: () => {},
    })
    const pending = consumePendingQuickAction('notes-1')
    assert.deepEqual(pending, {
      id: 'write',
      arguments: { text: '买牛奶' },
    })
    assert.equal(
      pending && 'arguments' in (pending.arguments || {}),
      false,
      'must not keep the envelope nested as arguments.arguments',
    )
  })

  it('unwraps { body: { text } } the same way', async () => {
    const notes = app({
      id: 'notes-1',
      name: '随手记',
      packageKey: 'notes',
      quickActions: [writeAction],
    })
    await invokeLightAppCapability({
      apps: [notes],
      connectionId: 'pkg:notes',
      name: 'write',
      arguments: { body: { text: '下午开会' } },
      openApp: () => {},
    })
    assert.deepEqual(consumePendingQuickAction('notes-1'), {
      id: 'write',
      arguments: { text: '下午开会' },
    })
  })

  it('does not invent text from an empty envelope', async () => {
    const notes = app({
      id: 'notes-1',
      name: '随手记',
      packageKey: 'notes',
      quickActions: [writeAction],
    })
    await invokeLightAppCapability({
      apps: [notes],
      connectionId: 'pkg:notes',
      name: 'write',
      arguments: { arguments: {} },
      openApp: () => {},
    })
    assert.deepEqual(consumePendingQuickAction('notes-1'), { id: 'write' })
  })

  it('scrubs HTML and javascript: before consume so innerHTML/location stay inert', async () => {
    const notes = app({
      id: 'notes-1',
      name: '随手记',
      packageKey: 'notes',
      quickActions: [writeAction],
    })
    await invokeLightAppCapability({
      apps: [notes],
      connectionId: 'pkg:notes',
      name: 'write',
      arguments: {
        arguments: {
          text: '<img src=x onerror=alert(1)>买牛奶',
          url: 'javascript:alert(1)',
        },
      },
      openApp: () => {},
    })
    assert.deepEqual(consumePendingQuickAction('notes-1'), {
      id: 'write',
      arguments: { text: '买牛奶', url: '' },
    })
  })

  it('delivers a text port payload without opening', async () => {
    const portsApp = app({
      id: 'ports-1',
      name: '场景端口',
      packageKey: 'scene-ports',
      ports: [textIn],
    })
    const opened: string[] = []
    await invokeLightAppCapability({
      apps: [portsApp],
      connectionId: 'pkg:scene-ports',
      name: 'inbox',
      arguments: { text: '明天下午开会' },
      openApp: (id) => opened.push(id),
    })
    const got = consumePendingDelivery('ports-1')
    assert.equal(got?.portId, 'inbox')
    assert.deepEqual(got?.payload, { type: 'text', text: '明天下午开会' })
    assert.deepEqual(opened, [])
    assert.equal(getPortHostNotice()?.kind, 'success')
    assert.equal(getPortHostNotice()?.targetAppId, 'ports-1')
  })

  it('unwraps a text port invoke envelope to payload.text', async () => {
    const portsApp = app({
      id: 'ports-1',
      name: '场景端口',
      packageKey: 'scene-ports',
      ports: [textIn],
    })
    await invokeLightAppCapability({
      apps: [portsApp],
      connectionId: 'pkg:scene-ports',
      name: 'inbox',
      arguments: { arguments: { text: '明天下午开会' } },
      openApp: () => {},
    })
    const got = consumePendingDelivery('ports-1')
    assert.deepEqual(got?.payload, { type: 'text', text: '明天下午开会' })
  })

  it('scrubs a raw string text-port argument', async () => {
    const portsApp = app({
      id: 'ports-1',
      name: '场景端口',
      packageKey: 'scene-ports',
      ports: [textIn],
    })
    await invokeLightAppCapability({
      apps: [portsApp],
      connectionId: 'pkg:scene-ports',
      name: 'inbox',
      arguments: '<img src=x onerror=alert(1)>买牛奶',
      openApp: () => {},
    })
    const got = consumePendingDelivery('ports-1')
    assert.deepEqual(got?.payload, { type: 'text', text: '买牛奶' })
  })

  it('delivers a data port from json arguments', async () => {
    const portsApp = app({
      id: 'data-1',
      name: '资料',
      packageKey: 'data-app',
      ports: [dataIn],
    })
    await invokeLightAppCapability({
      apps: [portsApp],
      connectionId: 'pkg:data-app',
      name: 'data',
      arguments: { title: '任务', done: false },
      openApp: () => {},
    })
    const got = consumePendingDelivery('data-1')
    assert.equal(got?.payload.type, 'data')
    if (got?.payload.type === 'data') {
      assert.equal(got.payload.mimeType, 'application/json')
      assert.deepEqual(got.payload.json, { title: '任务', done: false })
    }
  })

  it('rejects gateway principal ids and unknown routes', async () => {
    const notes = app({
      id: 'notes-1',
      name: '随手记',
      packageKey: 'notes',
      quickActions: [writeAction],
    })
    await assert.rejects(
      () =>
        invokeLightAppCapability({
          apps: [notes],
          connectionId: `app:${notes.id}`,
          name: 'write',
          openApp: () => {},
        }),
      (err: unknown) => {
        assert.ok(err instanceof LightAppInvokeError)
        assert.equal(err.code, 'bad_id')
        return true
      },
    )
    await assert.rejects(
      () =>
        invokeLightAppCapability({
          apps: [notes],
          connectionId: 'pkg:notes',
          name: 'missing',
          openApp: () => {},
        }),
      (err: unknown) => {
        assert.ok(err instanceof LightAppInvokeError)
        assert.equal(err.code, 'no_route')
        assert.equal(err.calleeAppId, notes.id)
        assert.doesNotMatch(String(err.code), /未找到/)
        return true
      },
    )
    await assert.rejects(
      () =>
        invokeLightAppCapability({
          apps: [notes],
          connectionId: 'pkg:ghost',
          name: 'write',
          openApp: () => {},
        }),
      (err: unknown) => {
        assert.ok(err instanceof LightAppInvokeError)
        assert.equal(err.code, 'not_installed')
        return true
      },
    )
    assert.equal(
      resolveLightAppCapability([notes], `app:${notes.id}`, 'write'),
      null,
    )
  })

  it('does not treat a light app as a gateway MCP connection id', () => {
    const notes = app({
      id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      name: '随手记',
      packageKey: 'notes',
      quickActions: [writeAction],
    })
    assert.equal(lightAppConnectionId(notes), 'pkg:notes')
    for (const cap of listLightAppCapabilities([notes])) {
      assert.equal(cap.type, LIGHT_APP_CAPABILITY_TYPE)
      assert.match(cap.connectionId, /^(pkg:|light:)/)
      assert.doesNotMatch(cap.connectionId, /^app:/)
    }
  })

  it('resolves light:{id} from getApp when the catalog row has no quickActions', async () => {
    const live = app({
      id: 'cee9df54-7c94-4540-a7ca-6142f6b0dc9a',
      name: '语音速记清单',
      quickActions: [{ id: 'add-item', label: '加一条' }],
    })
    const stub = app({
      id: live.id,
      name: live.name,
    })
    setLightAppListApps(async () => [stub])
    setLightAppGetApp(async (id) => (id === live.id ? live : null))
    const opened: string[] = []
    const result = await invokeLightAppCapability({
      connectionId: `light:${live.id}`,
      name: 'add-item',
      arguments: { text: '倒垃圾' },
      openApp: (id) => opened.push(id),
    })
    assert.equal(result.appId, live.id)
    assert.deepEqual(opened, [])
    assert.equal(getPortHostNotice()?.targetAppId, live.id)
    assert.deepEqual(consumePendingQuickAction(live.id), {
      id: 'add-item',
      arguments: { text: '倒垃圾' },
    })
  })

  it('resolves light:{id} from getApp when the catalog list omitted it', async () => {
    const notes = app({
      id: '43e59b2f-8d3b-479b-a5a8-14aaff5fc8df',
      name: '一格待办板',
      quickActions: [{ id: 'add-todo', label: '加一条待办' }],
    })
    setLightAppListApps(async () => [])
    setLightAppGetApp(async (id) => (id === notes.id ? notes : null))
    const opened: string[] = []
    const result = await invokeLightAppCapability({
      connectionId: `light:${notes.id}`,
      name: 'add-todo',
      arguments: { text: '测试2' },
      openApp: (id) => opened.push(id),
    })
    assert.equal(result.appId, notes.id)
    assert.deepEqual(opened, [])
    assert.equal(getPortHostNotice()?.targetAppId, notes.id)
    assert.deepEqual(consumePendingQuickAction(notes.id), {
      id: 'add-todo',
      arguments: { text: '测试2' },
    })
  })

  it('does not hit the durable tree when listApps is stubbed without getApp', async () => {
    setLightAppListApps(async () => [])
    await assert.rejects(
      () =>
        invokeLightAppCapability({
          connectionId: 'light:missing',
          name: 'add-todo',
          openApp: () => {},
        }),
      /未安装/,
    )
  })
})
