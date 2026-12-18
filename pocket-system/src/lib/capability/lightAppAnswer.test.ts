import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { consumePendingDelivery } from '../scene/delivery.ts'
import {
  resetHandlerSandboxForTests,
  setRunHandlerSandboxForTests,
} from '../scene/handlerSandbox.ts'
import {
  registerLiveFrame,
  resetLiveFramesForTests,
} from '../scene/liveFrames.ts'
import {
  getPortHostNotice,
  resetPortHostNoticeForTests,
} from '../scene/portHostNotice.ts'
import {
  bindPortHandle,
  handlePortRequest,
  resetPortRequestForTests,
  respondPortRequest,
} from '../scene/portRequest.ts'
import {
  resetLightAppGrantsForTests,
  upsertLightAppGrant,
} from './lightAppGrants.ts'
import { setPortRouterTestHooks } from '../scene/router.ts'
import type { PortDecl, PortPayload } from '../scene/types.ts'
import {
  invokeLightAppCapability,
  listLightAppCapabilities,
  resetLightAppInvokeForTests,
  setLightAppListApps,
} from './lightAppInvoke.ts'
import { LightAppInvokeError } from './lightAppInvokeError.ts'

afterEach(() => {
  resetLightAppInvokeForTests()
  resetLightAppGrantsForTests()
  resetHandlerSandboxForTests()
  resetLiveFramesForTests()
  resetPortRequestForTests()
  resetPortHostNoticeForTests()
  setPortRouterTestHooks(null)
})

const HANDLER = 'ports/weekTotal.js'
const answerPort: PortDecl = {
  id: 'week-total',
  direction: 'input',
  payloadType: 'data',
  mimeType: 'application/json',
  label: '本周已记',
  handler: HANDLER,
}

function ledger(extra?: Partial<PocketApp>): PocketApp {
  return {
    id: 'ledger-1',
    name: '记花销',
    description: '',
    files: {
      'index.html': '<!doctype html>',
      [HANDLER]: 'function handlePort() { return null }\n',
    },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ports: [answerPort],
    ...extra,
  }
}

function useLibrary(apps: PocketApp[]): void {
  setLightAppListApps(async () => apps)
  setPortRouterTestHooks({ apps, scene: null })
}

const answer: PortPayload = {
  type: 'data',
  mimeType: 'application/json',
  json: { total: 128, count: 5 },
}

describe('capability.invoke on an answering port', () => {
  it('marks only handler ports as returning a result', () => {
    const plainPort: PortDecl = {
      id: 'inbox',
      direction: 'input',
      payloadType: 'text',
    }
    const caps = listLightAppCapabilities([
      ledger({ ports: [answerPort, plainPort] }),
    ])
    const byName = new Map(caps.map((row) => [row.name, row]))
    assert.equal(byName.get('week-total')?.returnsResult, true)
    assert.equal(byName.get('inbox')?.returnsResult, undefined)
  })

  it('runs the handler and returns its payload, by light:{appId} with no packageKey', async () => {
    const app = ledger()
    useLibrary([app])
    const seen: { source: string; payload: PortPayload }[] = []
    setRunHandlerSandboxForTests(async ({ handlerSource, payload }) => {
      seen.push({ source: handlerSource, payload })
      return answer
    })
    const opened: string[] = []
    const out = await invokeLightAppCapability({
      connectionId: 'light:ledger-1',
      name: 'week-total',
      arguments: { arguments: { since: 'monday' } },
      openApp: (id) => opened.push(id),
    })
    assert.equal(out.ok, true)
    assert.equal(out.kind, 'result')
    if (out.kind !== 'result') return
    assert.deepEqual(out.result, answer)
    assert.equal(out.appId, 'ledger-1')
    assert.equal(seen.length, 1)
    assert.match(seen[0].source, /handlePort/)
    assert.deepEqual(seen[0].payload, {
      type: 'data',
      mimeType: 'application/json',
      json: { since: 'monday' },
    })
    // A question does not queue a delivery, open the callee, or raise "view" chrome.
    assert.equal(consumePendingDelivery('ledger-1'), null)
    assert.deepEqual(opened, [])
    assert.equal(getPortHostNotice(), null)
  })

  it('returns the same payload from ports.request and capability.invoke', async () => {
    const callee = ledger({
      packageKey: 'ledger.spend',
      packageVersion: '1.0.0',
    })
    useLibrary([
      {
        id: 'caller-1',
        name: '购物清单',
        packageKey: 'list.shop',
        packageVersion: '1.0.0',
        description: '',
        files: {},
        entry: 'index.html',
        messages: [],
        createdAt: 1,
        updatedAt: 1,
        ports: [
          {
            id: 'out',
            direction: 'output',
            payloadType: 'data',
            mimeType: 'application/json',
          },
        ],
      },
      callee,
    ])
    upsertLightAppGrant({
      principal: 'app:caller-1',
      connectionId: 'pkg:ledger.spend',
      capabilities: ['week-total'],
      enabled: true,
    })
    setRunHandlerSandboxForTests(async ({ payload }) => {
      assert.equal(payload.type, 'data')
      if (payload.type !== 'data') throw new Error('expected data payload')
      assert.deepEqual(payload.json, { since: 'monday' })
      return answer
    })
    const reqPayload: PortPayload = {
      type: 'data',
      mimeType: 'application/json',
      json: { since: 'monday' },
    }
    const fromPorts = await handlePortRequest('caller-1', {
      packageKey: 'ledger.spend',
      portId: 'week-total',
      payload: reqPayload,
    })
    const fromInvoke = await invokeLightAppCapability({
      connectionId: 'pkg:ledger.spend',
      name: 'week-total',
      arguments: { arguments: { since: 'monday' } },
    })
    assert.deepEqual(fromPorts, answer)
    assert.equal(fromInvoke.kind, 'result')
    if (fromInvoke.kind === 'result') assert.deepEqual(fromInvoke.result, fromPorts)
  })

  it('answers through the open app when it bound the port', async () => {
    const app = ledger()
    useLibrary([app])
    const events: Record<string, unknown>[] = []
    registerLiveFrame({
      appId: 'ledger-1',
      fullscreen: true,
      postEvent: (event) => {
        events.push(event)
        queueMicrotask(() =>
          respondPortRequest('ledger-1', String(event.correlationId), answer),
        )
      },
    })
    bindPortHandle('ledger-1', 'week-total')
    setRunHandlerSandboxForTests(async () => {
      throw new Error('sandbox must not run while the app is open and bound')
    })
    const out = await invokeLightAppCapability({
      connectionId: 'light:ledger-1',
      name: 'week-total',
      arguments: {},
    })
    assert.equal(out.kind, 'result')
    assert.equal(events.length, 1)
    assert.equal(events[0]?.event, 'port-request')
  })

  it('fails with no_answer when a live handle returns the wrong payload type', async () => {
    useLibrary([ledger()])
    registerLiveFrame({
      appId: 'ledger-1',
      fullscreen: true,
      postEvent: (event) => {
        queueMicrotask(() =>
          respondPortRequest(
            'ledger-1',
            String(event.correlationId),
            { type: 'text', text: '128' },
          ),
        )
      },
    })
    bindPortHandle('ledger-1', 'week-total')
    await assert.rejects(
      invokeLightAppCapability({
        connectionId: 'light:ledger-1',
        name: 'week-total',
        arguments: {},
      }),
      (err: unknown) =>
        err instanceof LightAppInvokeError &&
        err.code === 'no_answer' &&
        /需要类型 data/.test(err.message),
    )
    assert.equal(getPortHostNotice()?.kind, 'error')
  })

  it('fails with no_answer and a visible error notice when the handler throws', async () => {
    useLibrary([ledger()])
    setRunHandlerSandboxForTests(async () => {
      throw new Error('处理超时')
    })
    await assert.rejects(
      invokeLightAppCapability({
        connectionId: 'light:ledger-1',
        name: 'week-total',
        arguments: {},
      }),
      (err: unknown) => {
        assert.ok(err instanceof LightAppInvokeError)
        assert.equal(err.code, 'no_answer')
        assert.equal(err.calleeAppId, 'ledger-1')
        assert.match(err.message, /处理超时/)
        return true
      },
    )
    assert.equal(getPortHostNotice()?.kind, 'error')
  })

  it('fails with no_answer when the handler script is missing', async () => {
    useLibrary([ledger({ files: { 'index.html': '<!doctype html>' } })])
    await assert.rejects(
      invokeLightAppCapability({
        connectionId: 'light:ledger-1',
        name: 'week-total',
        arguments: {},
      }),
      (err: unknown) =>
        err instanceof LightAppInvokeError && err.code === 'no_answer',
    )
  })

  it('rejects an answer of the wrong payload type instead of passing it on', async () => {
    useLibrary([ledger()])
    setRunHandlerSandboxForTests(async () => ({ type: 'text', text: '128' }))
    await assert.rejects(
      invokeLightAppCapability({
        connectionId: 'light:ledger-1',
        name: 'week-total',
        arguments: {},
      }),
      (err: unknown) =>
        err instanceof LightAppInvokeError && err.code === 'no_answer',
    )
  })

  it('keeps ports without a handler as a one-way delivery', async () => {
    const plain = ledger({
      ports: [{ ...answerPort, handler: undefined }],
    })
    useLibrary([plain])
    const out = await invokeLightAppCapability({
      connectionId: 'light:ledger-1',
      name: 'week-total',
      arguments: { arguments: { since: 'monday' } },
    })
    assert.equal(out.kind, 'opened')
    assert.ok(consumePendingDelivery('ledger-1'))
  })
})
