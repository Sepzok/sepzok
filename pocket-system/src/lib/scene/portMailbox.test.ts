import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  upsertLightAppGrant,
  resetLightAppGrantsForTests,
} from '../capability/lightAppGrants.ts'
import type { PocketApp } from '../../types.ts'
import {
  INBOX_QUEUE_CAP,
  INBOX_TTL_MS,
  ackPendingDelivery,
  consumePendingDelivery,
  peekPendingDelivery,
  resetPortMailboxForTests,
  setMailboxNowForTests,
  setPendingDelivery,
} from './delivery.ts'
import { PORT_PAYLOAD_MAX_BYTES } from './payloads.ts'
import { handlePortBridgeRequest } from './portBridge.ts'
import {
  handlePortEmit,
  handlePortPublish,
  handlePortPull,
  handlePortUnpublish,
  setPortRouterOpenApp,
  setPortRouterTestHooks,
} from './router.ts'
import {
  getPortHostNotice,
  resetPortHostNoticeForTests,
} from './portHostNotice.ts'
import { resetLiveFramesForTests } from './liveFrames.ts'
import type { PocketScene, PortPayload } from './types.ts'

afterEach(() => {
  resetPortMailboxForTests()
  resetLightAppGrantsForTests()
  resetPortHostNoticeForTests()
  resetLiveFramesForTests()
  setPortRouterOpenApp(null)
  setPortRouterTestHooks(null)
})

function makeApp(
  partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name' | 'packageKey'>,
): PocketApp {
  return {
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    packageVersion: '1.0.0',
    ...partial,
  }
}

const textOut = {
  id: 'out',
  direction: 'output' as const,
  payloadType: 'text' as const,
}
const textIn = {
  id: 'in',
  direction: 'input' as const,
  payloadType: 'text' as const,
}
const payload: PortPayload = { type: 'text', text: 'hello' }

describe('port inbox queue', () => {
  it('keeps FIFO up to 8 and drops the oldest', () => {
    for (let i = 0; i < INBOX_QUEUE_CAP + 1; i += 1) {
      setPendingDelivery({
        targetAppId: 'dst',
        packageKey: 'pkg.dst',
        portId: 'in',
        payload: { type: 'text', text: `n${i}` },
      })
    }
    const first = peekPendingDelivery('dst')
    assert.equal(first?.payload.type, 'text')
    if (first?.payload.type === 'text') assert.equal(first.payload.text, 'n1')
    const consumed = consumePendingDelivery('dst')
    if (consumed?.payload.type === 'text') assert.equal(consumed.payload.text, 'n1')
    ackPendingDelivery('dst', peekPendingDelivery('dst')!.id)
    assert.equal(peekPendingDelivery('dst')?.payload.type, 'text')
  })

  it('expires rows after 24h', () => {
    let now = 1_000_000
    setMailboxNowForTests(() => now)
    setPendingDelivery({
      targetAppId: 'dst',
      packageKey: 'pkg.dst',
      portId: 'in',
      payload,
    })
    now += INBOX_TTL_MS + 1
    assert.equal(peekPendingDelivery('dst'), null)
  })
})

describe('port emit open / silent', () => {
  const src = makeApp({
    id: 'src',
    name: '发',
    packageKey: 'pkg.src',
    ports: [textOut],
  })
  const dst = makeApp({
    id: 'dst',
    name: '收',
    packageKey: 'pkg.dst',
    ports: [textIn],
  })

  it('defaults to a host view notice without opening', async () => {
    const opened: string[] = []
    setPortRouterOpenApp((id) => opened.push(id))
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    const r = await handlePortEmit('src', 'out', payload)
    assert.equal(r.kind, 'delivered')
    assert.deepEqual(opened, [])
    assert.equal(getPortHostNotice()?.kind, 'success')
    assert.equal(getPortHostNotice()?.targetAppId, 'dst')
    assert.equal(peekPendingDelivery('dst')?.payload.type, 'text')
  })

  it('open:false offers a host view notice without opening', async () => {
    const opened: string[] = []
    setPortRouterOpenApp((id) => opened.push(id))
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    const r = await handlePortEmit('src', 'out', payload, { open: false })
    assert.equal(r.kind, 'delivered')
    assert.deepEqual(opened, [])
    assert.equal(getPortHostNotice()?.kind, 'success')
    assert.equal(getPortHostNotice()?.targetAppId, 'dst')
    assert.equal(peekPendingDelivery('dst')?.payload.type, 'text')
  })

  it('open:true opens the peer without a view notice', async () => {
    const opened: string[] = []
    setPortRouterOpenApp((id) => opened.push(id))
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    const r = await handlePortEmit('src', 'out', payload, { open: true })
    assert.equal(r.kind, 'delivered')
    assert.deepEqual(opened, ['dst'])
    assert.equal(getPortHostNotice(), null)
    assert.equal(peekPendingDelivery('dst')?.payload.type, 'text')
  })

  it('preferredPackageKey that matches nobody throws', async () => {
    const dst2 = makeApp({
      id: 'dst2',
      name: '收2',
      packageKey: 'pkg.dst2',
      ports: [textIn],
    })
    setPortRouterOpenApp(null)
    setPortRouterTestHooks({ apps: [src, dst, dst2], scene: null })
    await assert.rejects(
      () =>
        handlePortEmit('src', 'out', payload, {
          open: false,
          preferredPackageKey: 'pkg.missing',
        }),
      /没有匹配 pkg.missing/,
    )
    assert.equal(peekPendingDelivery('dst'), null)
    assert.equal(peekPendingDelivery('dst2'), null)
  })

  it('open:false with multiple receivers requires preferredPackageKey', async () => {
    const dst2 = makeApp({
      id: 'dst2',
      name: '收2',
      packageKey: 'pkg.dst2',
      ports: [textIn],
    })
    setPortRouterOpenApp(() => {
      throw new Error('should not open')
    })
    setPortRouterTestHooks({ apps: [src, dst, dst2], scene: null })
    await assert.rejects(
      () => handlePortEmit('src', 'out', payload, { open: false }),
      /preferredPackageKey/,
    )
    assert.equal(peekPendingDelivery('dst'), null)
  })

  it('does not require openAppFn when silent', async () => {
    setPortRouterOpenApp(null)
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    const r = await handlePortEmit('src', 'out', payload, { open: false })
    assert.equal(r.kind, 'delivered')
  })

  it('iframe emit without open stays and offers a view notice', async () => {
    const opened: string[] = []
    setPortRouterOpenApp((id) => opened.push(id))
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    const r = await handlePortBridgeRequest('src', {
      source: 'sepzap-ports',
      type: 'request',
      id: 1,
      method: 'emit',
      params: { portId: 'out', payload },
    })
    assert.equal((r as { kind?: string }).kind, 'delivered')
    assert.deepEqual(opened, [])
    assert.equal(getPortHostNotice()?.kind, 'success')
    assert.equal(getPortHostNotice()?.targetAppId, 'dst')
  })

  it('rejects payload over 64KB', async () => {
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    const huge: PortPayload = {
      type: 'text',
      text: 'x'.repeat(PORT_PAYLOAD_MAX_BYTES),
    }
    await assert.rejects(
      () => handlePortEmit('src', 'out', huge, { open: false }),
      /端口载荷过大/,
    )
  })
})

describe('port publish / pull', () => {
  const src = makeApp({
    id: 'src',
    name: '发',
    packageKey: 'pkg.src',
    ports: [textOut],
  })
  const dst = makeApp({
    id: 'dst',
    name: '收',
    packageKey: 'pkg.dst',
    ports: [textIn],
  })

  it('grant allows pull; unpublished returns null; no grant throws', async () => {
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    await assert.rejects(
      () => handlePortPull('dst', 'pkg.src', 'out'),
      /无权读取 pkg.src\/out/,
    )
    upsertLightAppGrant({
      principal: 'app:dst',
      connectionId: 'pkg:pkg.src',
      capabilities: ['write'],
      enabled: true,
    })
    assert.equal(await handlePortPull('dst', 'pkg.src', 'out'), null)
    await handlePortPublish('src', 'out', payload)
    const snap = await handlePortPull('dst', 'pkg.src', 'out')
    assert.equal(snap?.payload.type, 'text')
    if (snap?.payload.type === 'text') assert.equal(snap.payload.text, 'hello')
    await handlePortUnpublish('src', 'out')
    assert.equal(await handlePortPull('dst', 'pkg.src', 'out'), null)
  })

  it('scene wire allows pull without grant', async () => {
    const scene: PocketScene = {
      id: 'sc1',
      name: '台',
      description: '',
      depends: [],
      slots: [],
      wires: [
        {
          from: { packageKey: 'pkg.src', portId: 'out' },
          to: { packageKey: 'pkg.dst', portId: 'in' },
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    }
    setPortRouterTestHooks({ apps: [src, dst], scene })
    await handlePortPublish('src', 'out', payload)
    const snap = await handlePortPull('dst', 'pkg.src', 'out')
    assert.equal(snap?.packageKey, 'pkg.src')
  })

  it('throws when package is not installed and unpublished', async () => {
    setPortRouterTestHooks({ apps: [dst], scene: null })
    upsertLightAppGrant({
      principal: 'app:dst',
      connectionId: 'pkg:missing.pack',
      capabilities: ['write'],
      enabled: true,
    })
    await assert.rejects(
      () => handlePortPull('dst', 'missing.pack', 'out'),
      /未安装 missing.pack/,
    )
  })
})
