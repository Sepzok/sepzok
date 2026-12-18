import assert from 'node:assert/strict'
import { afterEach, describe, it, mock } from 'node:test'
import {
  upsertLightAppGrant,
  resetLightAppGrantsForTests,
} from '../capability/lightAppGrants.ts'
import type { PocketApp } from '../../types.ts'
import {
  buildHandlerSandboxSrcdoc,
  setRunHandlerSandboxForTests,
  resetHandlerSandboxForTests,
} from './handlerSandbox.ts'
import {
  addPortSubscription,
  registerLiveFrame,
  resetLiveFramesForTests,
} from './liveFrames.ts'
import { PORT_PAYLOAD_MAX_BYTES } from './payloads.ts'
import {
  confirmPortHostNoticeView,
  dismissPortHostNotice,
  getPortHostNotice,
  offerPortHostNotice,
  resetPortHostNoticeForTests,
} from './portHostNotice.ts'
import {
  bindPortHandle,
  handlePortRequest,
  rejectPendingLiveRequests,
  resetPortRequestForTests,
  respondPortRequest,
} from './portRequest.ts'
import {
  handlePortPublish,
  openPortRouterApp,
  setPortRouterOpenApp,
  setPortRouterTestHooks,
} from './router.ts'
import type { PocketScene, PortPayload } from './types.ts'

afterEach(() => {
  resetLightAppGrantsForTests()
  resetLiveFramesForTests()
  resetPortRequestForTests()
  resetPortHostNoticeForTests()
  resetHandlerSandboxForTests()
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

const UI_MARKER = 'UNIQUE_APP_MAIN_UI_STRING'
const handlerSource = 'function handlePort(payload) { return payload }\n'

const src = makeApp({
  id: 'src',
  name: '发',
  packageKey: 'pkg.src',
  ports: [{ id: 'out', direction: 'output', payloadType: 'text' }],
})

function dstWithHandler(extra?: Partial<PocketApp>): PocketApp {
  return makeApp({
    id: 'dst',
    name: '收',
    packageKey: 'pkg.dst',
    files: {
      'index.html': `<!doctype html><title>${UI_MARKER}</title>`,
      'main.js': `console.log(${JSON.stringify(UI_MARKER)})`,
      'ports/fromMaterial.js': handlerSource,
    },
    ports: [
      {
        id: 'in',
        direction: 'input',
        payloadType: 'text',
        handler: 'ports/fromMaterial.js',
      },
    ],
    ...extra,
  })
}

function grantSrcToDst(capabilities: string[] = ['in']) {
  upsertLightAppGrant({
    principal: 'app:src',
    connectionId: 'pkg:pkg.dst',
    capabilities,
    enabled: true,
  })
}

describe('port request handler sandbox', () => {
  it('returns handler resultPayload for text and data without openApp', async () => {
    const opened: string[] = []
    setPortRouterOpenApp((id) => opened.push(id))
    const calls: string[] = []
    setRunHandlerSandboxForTests(async ({ handlerSource: srcCode, payload }) => {
      calls.push(srcCode)
      return payload
    })
    const textDst = dstWithHandler()
    setPortRouterTestHooks({ apps: [src, textDst], scene: null })
    grantSrcToDst()
    const textPayload: PortPayload = { type: 'text', text: 'hello' }
    const textOut = await handlePortRequest('src', {
      packageKey: 'pkg.dst',
      portId: 'in',
      payload: textPayload,
    })
    assert.deepEqual(textOut, textPayload)
    assert.deepEqual(opened, [])
    assert.equal(getPortHostNotice()?.kind, 'success')
    assert.equal(getPortHostNotice()?.targetAppId, 'dst')
    assert.equal(calls.length, 1)
    assert.doesNotMatch(calls[0], new RegExp(UI_MARKER))

    const dataDst = dstWithHandler({
      ports: [
        {
          id: 'in',
          direction: 'input',
          payloadType: 'data',
          mimeType: 'application/vnd.pocket.material+json',
          handler: 'ports/fromMaterial.js',
        },
      ],
    })
    setPortRouterTestHooks({ apps: [src, dataDst], scene: null })
    const dataPayload: PortPayload = {
      type: 'data',
      mimeType: 'application/vnd.pocket.material+json',
      json: { title: 'n' },
    }
    const dataOut = await handlePortRequest('src', {
      packageKey: 'pkg.dst',
      portId: 'in',
      payload: dataPayload,
    })
    assert.deepEqual(dataOut, dataPayload)
    assert.deepEqual(opened, [])
  })

  it('srcdoc for the handler omits the app UI strings', () => {
    const srcdoc = buildHandlerSandboxSrcdoc({
      handlerSource,
      storage: { k: 'v' },
    })
    assert.match(srcdoc, /handlePort/)
    assert.doesNotMatch(srcdoc, new RegExp(UI_MARKER))
    assert.doesNotMatch(srcdoc, /<title>/)
    assert.doesNotMatch(srcdoc, /main\.js/)
    assert.doesNotMatch(srcdoc, /sepzok\.ports/)
    assert.doesNotMatch(srcdoc, /sepzok\.ai/)
  })

  it('throws 未处理 without waiting when there is no handler or live handle', async () => {
    const dst = makeApp({
      id: 'dst',
      name: '收',
      packageKey: 'pkg.dst',
      ports: [{ id: 'in', direction: 'input', payloadType: 'text' }],
    })
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    grantSrcToDst()
    const started = Date.now()
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x' },
        }),
      /未处理/,
    )
    assert.ok(Date.now() - started < 2000)
    assert.equal(getPortHostNotice()?.kind, 'error')
  })

  it('rejects oversized payload before running a handler', async () => {
    let ran = false
    setRunHandlerSandboxForTests(async ({ payload }) => {
      ran = true
      return payload
    })
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene: null })
    grantSrcToDst()
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x'.repeat(PORT_PAYLOAD_MAX_BYTES) },
        }),
      /端口载荷过大/,
    )
    assert.equal(ran, false)
    assert.equal(getPortHostNotice(), null)
  })

  it('throws without grant or wire', async () => {
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene: null })
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x' },
        }),
      /无权调用/,
    )
    assert.equal(getPortHostNotice(), null)
  })

  it('does not run the handler on a grant for another capability', async () => {
    let ran = false
    setRunHandlerSandboxForTests(async ({ payload }) => {
      ran = true
      return payload
    })
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene: null })
    grantSrcToDst(['write'])
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x' },
        }),
      /无权调用 pkg\.dst\/in/,
    )
    assert.equal(ran, false)
    assert.equal(getPortHostNotice(), null)
  })

  it('requires the port route name when it collides with a quick action', async () => {
    let ran = false
    setRunHandlerSandboxForTests(async ({ payload }) => {
      ran = true
      return payload
    })
    const dst = dstWithHandler({
      quickActions: [{ id: 'in', label: '记一笔' }],
    })
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    grantSrcToDst(['in'])
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x' },
        }),
      /无权调用/,
    )
    assert.equal(ran, false)
    resetLightAppGrantsForTests()
    grantSrcToDst(['port:in'])
    const out = await handlePortRequest('src', {
      packageKey: 'pkg.dst',
      portId: 'in',
      payload: { type: 'text', text: 'x' },
    })
    assert.equal(out.type, 'text')
    assert.equal(ran, true)
  })

  it('does not follow a scene wire that lands on another port', async () => {
    let ran = false
    setRunHandlerSandboxForTests(async ({ payload }) => {
      ran = true
      return payload
    })
    const scene: PocketScene = {
      id: 'sc-other',
      name: '台',
      description: '',
      depends: [],
      slots: [],
      wires: [
        {
          from: { packageKey: 'pkg.src', portId: 'out' },
          to: { packageKey: 'pkg.dst', portId: 'other' },
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    }
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene })
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x' },
        }),
      /无权调用/,
    )
    assert.equal(ran, false)
  })

  it('allows request on a scene wire without pkg grant', async () => {
    setRunHandlerSandboxForTests(async ({ payload }) => payload)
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
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene })
    const out = await handlePortRequest('src', {
      packageKey: 'pkg.dst',
      portId: 'in',
      payload: { type: 'text', text: 'wired' },
    })
    assert.equal(out.type, 'text')
  })

  it('skips the view notice when the target is the fullscreen app', async () => {
    setRunHandlerSandboxForTests(async ({ payload }) => payload)
    registerLiveFrame({
      appId: 'dst',
      packageKey: 'pkg.dst',
      fullscreen: true,
      postEvent: () => {},
    })
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene: null })
    grantSrcToDst()
    await handlePortRequest('src', {
      packageKey: 'pkg.dst',
      portId: 'in',
      payload: { type: 'text', text: 'x' },
    })
    assert.equal(getPortHostNotice(), null)
  })

  it('skips success notice when hostNotice is none', async () => {
    setRunHandlerSandboxForTests(async ({ payload }) => payload)
    const dst = dstWithHandler({
      ports: [
        {
          id: 'in',
          direction: 'input',
          payloadType: 'text',
          handler: 'ports/fromMaterial.js',
          hostNotice: 'none',
        },
      ],
    })
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    grantSrcToDst()
    await handlePortRequest('src', {
      packageKey: 'pkg.dst',
      portId: 'in',
      payload: { type: 'text', text: 'x' },
    })
    assert.equal(getPortHostNotice(), null)
  })

  it('still offers an error notice when hostNotice is none', async () => {
    setRunHandlerSandboxForTests(async () => {
      throw new Error('boom')
    })
    const dst = dstWithHandler({
      ports: [
        {
          id: 'in',
          direction: 'input',
          payloadType: 'text',
          handler: 'ports/fromMaterial.js',
          hostNotice: 'none',
        },
      ],
    })
    setPortRouterTestHooks({ apps: [src, dst], scene: null })
    grantSrcToDst()
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x' },
        }),
      /boom/,
    )
    assert.equal(getPortHostNotice()?.kind, 'error')
    assert.equal(getPortHostNotice()?.targetAppId, 'dst')
  })
})

describe('port request live handle', () => {
  it('returns the live handle result without the sandbox', async () => {
    let ranSandbox = false
    setRunHandlerSandboxForTests(async ({ payload }) => {
      ranSandbox = true
      return payload
    })
    const events: unknown[] = []
    registerLiveFrame({
      appId: 'dst',
      packageKey: 'pkg.dst',
      fullscreen: false,
      postEvent: (payload) => {
        events.push(payload)
        const row = payload as { correlationId?: string }
        if (row.correlationId) {
          respondPortRequest('dst', row.correlationId, {
            type: 'text',
            text: 'from-live',
          })
        }
      },
    })
    bindPortHandle('dst', 'in')
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene: null })
    grantSrcToDst()
    const out = await handlePortRequest('src', {
      packageKey: 'pkg.dst',
      portId: 'in',
      payload: { type: 'text', text: 'x' },
    })
    assert.equal(out.type, 'text')
    if (out.type === 'text') assert.equal(out.text, 'from-live')
    assert.equal(ranSandbox, false)
    assert.equal(events.length, 1)
    assert.equal(getPortHostNotice(), null)
  })

  it('rejects a live handle answer of the wrong payload type', async () => {
    registerLiveFrame({
      appId: 'dst',
      packageKey: 'pkg.dst',
      fullscreen: false,
      postEvent: (payload) => {
        const row = payload as { correlationId?: string }
        if (row.correlationId) {
          respondPortRequest('dst', row.correlationId, {
            type: 'data',
            mimeType: 'application/json',
            json: { n: 1 },
          })
        }
      },
    })
    bindPortHandle('dst', 'in')
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene: null })
    grantSrcToDst()
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x' },
        }),
      /需要类型 text/,
    )
    assert.equal(getPortHostNotice()?.kind, 'error')
  })

  it('times out and ignores a late respond', async () => {
    mock.timers.enable({ apis: ['setTimeout'] })
    try {
      let correlationId = ''
      registerLiveFrame({
        appId: 'dst',
        packageKey: 'pkg.dst',
        fullscreen: false,
        postEvent: (payload) => {
          const row = payload as { correlationId?: string }
          if (row.correlationId) correlationId = row.correlationId
        },
      })
      bindPortHandle('dst', 'in')
      setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene: null })
      grantSrcToDst()
      const pending = handlePortRequest('src', {
        packageKey: 'pkg.dst',
        portId: 'in',
        payload: { type: 'text', text: 'x' },
        timeoutMs: 100,
      })
      await new Promise<void>((resolve) => queueMicrotask(resolve))
      mock.timers.tick(100)
      await assert.rejects(pending, /处理超时/)
      assert.ok(correlationId)
      assert.equal(
        respondPortRequest('dst', correlationId, {
          type: 'text',
          text: 'late',
        }).ok,
        false,
      )
      assert.equal(getPortHostNotice()?.kind, 'error')
    } finally {
      mock.timers.reset()
    }
  })

  it('rejects in-flight live requests when the callee frame unloads', async () => {
    registerLiveFrame({
      appId: 'dst',
      packageKey: 'pkg.dst',
      fullscreen: false,
      postEvent: () => {
        rejectPendingLiveRequests('dst', '未处理的请求')
      },
    })
    bindPortHandle('dst', 'in')
    setPortRouterTestHooks({ apps: [src, dstWithHandler()], scene: null })
    grantSrcToDst()
    await assert.rejects(
      () =>
        handlePortRequest('src', {
          packageKey: 'pkg.dst',
          portId: 'in',
          payload: { type: 'text', text: 'x' },
          timeoutMs: 30_000,
        }),
      /未处理的请求/,
    )
    assert.equal(getPortHostNotice()?.kind, 'error')
  })
})

describe('port subscribe fanout', () => {
  it('pushes publish to a live subscriber without pull', async () => {
    const received: unknown[] = []
    registerLiveFrame({
      appId: 'src',
      packageKey: 'pkg.src',
      fullscreen: true,
      postEvent: (payload) => received.push(payload),
    })
    addPortSubscription({
      appId: 'src',
      packageKey: 'pkg.dst',
      portId: 'ready',
    })
    const publisher = makeApp({
      id: 'dst',
      name: '收',
      packageKey: 'pkg.dst',
      ports: [{ id: 'ready', direction: 'output', payloadType: 'text' }],
    })
    setPortRouterTestHooks({ apps: [src, publisher], scene: null })
    await handlePortPublish('dst', 'ready', { type: 'text', text: 'now' })
    assert.equal(received.length, 1)
    const ev = received[0] as { event?: string; payload?: PortPayload }
    assert.equal(ev.event, 'port-update')
    assert.equal(ev.payload?.type, 'text')
  })
})

describe('port host notice view', () => {
  it('opens the target app only after the view action', () => {
    const opened: string[] = []
    setPortRouterOpenApp((id) => opened.push(id))
    offerPortHostNotice({
      kind: 'success',
      targetAppId: 'dst',
      appName: '收',
    })
    assert.equal(getPortHostNotice()?.targetAppId, 'dst')
    assert.deepEqual(opened, [])
    const id = confirmPortHostNoticeView()
    assert.equal(id, 'dst')
    assert.equal(getPortHostNotice(), null)
    openPortRouterApp(id)
    assert.deepEqual(opened, ['dst'])
  })

  it('auto-dismiss leaves the current app closed', () => {
    const opened: string[] = []
    setPortRouterOpenApp((id) => opened.push(id))
    offerPortHostNotice({
      kind: 'success',
      targetAppId: 'dst',
      appName: '收',
    })
    dismissPortHostNotice()
    assert.equal(getPortHostNotice(), null)
    assert.deepEqual(opened, [])
  })

  it('keeps success notice until view or dismiss (no 5s auto-dismiss)', async () => {
    resetPortHostNoticeForTests()
    offerPortHostNotice({
      kind: 'success',
      targetAppId: 'dst',
      appName: '收',
    })
    assert.equal(getPortHostNotice()?.targetAppId, 'dst')
    await new Promise((r) => setTimeout(r, 5200))
    assert.equal(getPortHostNotice()?.targetAppId, 'dst')
    dismissPortHostNotice()
  })

  it('auto-dismisses error notices', async () => {
    resetPortHostNoticeForTests()
    offerPortHostNotice({
      kind: 'error',
      targetAppId: 'dst',
      appName: '收',
    })
    assert.equal(getPortHostNotice()?.kind, 'error')
    await new Promise((r) => setTimeout(r, 5200))
    assert.equal(getPortHostNotice(), null)
  })
})
