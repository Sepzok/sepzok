import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { confirmMineJoin, ensureLocalMineDevice, proposeMineJoin } from '../../../src/lib/mineBridge.ts'
import '../../../src/lib/replicaBridge.install.test.ts'
import { setHostCapabilityMeshTestHooks } from '../../node-mesh/web/hostCapabilityMesh.ts'
import {
  bindMineSensorConsent,
  completeMineSensorConsent,
  currentMeshBridge,
} from '../../../src/lib/meshBridge.ts'
import { hostRegistration as meshHostRegistration } from '../../node-mesh/web/host-units/node-mesh.ts'
import { hostRegistration as meshSensorHostRegistration } from '../../node-mesh-sensor/web/host-units/node-mesh-sensor.ts'
import { hostRegistration as meshActionsHostRegistration } from '../web/host-units/node-mesh-actions.ts'
import {
  fulfillFirstMaterialTodo,
  materialTodoCount,
  refreshMaterialTodoBadges,
  resetMaterialTodos,
  setMaterialCaptureForTests,
} from './materialTodos.ts'
import '../../../src/lib/mineBridge.install.test.ts'

if (!currentMeshBridge()) meshHostRegistration.install()
meshSensorHostRegistration.install?.()
meshActionsHostRegistration.install?.()

const ORIGIN = 'http://192.168.1.9:8765'
const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  const g = globalThis as unknown as { localStorage?: Storage }
  g.localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, String(v))
    },
    removeItem: (k: string) => {
      mem.delete(k)
    },
    clear: () => mem.clear(),
    key: () => null,
    get length() {
      return mem.size
    },
  } as Storage
  resetMaterialTodos()
  ensureLocalMineDevice('手机')
  proposeMineJoin({
    deviceId: 'desk_1',
    suggestedName: '电脑',
    origin: ORIGIN,
  })
  confirmMineJoin('desk_1', '书房电脑')
})

afterEach(() => {
  setHostCapabilityMeshTestHooks(null)
  bindMineSensorConsent(null)
  resetMaterialTodos()
})

describe('material todos', () => {
  it('does not call an offline peer', async () => {
    let calls = 0
    setHostCapabilityMeshTestHooks({
      hostRpc: () => {
        calls += 1
        return { ok: true, status: 200, body: { pendings: [] } }
      },
    })
    await refreshMaterialTodoBadges([
      { origin: ORIGIN, online: false, name: '书房电脑' },
    ])
    assert.equal(calls, 0)
    assert.equal(materialTodoCount(ORIGIN), 0)
  })

  it('posts captured bytes only after the person finishes the gesture', async () => {
    const posted: Record<string, unknown>[] = []
    setHostCapabilityMeshTestHooks({
      hostRpc: (opts) => {
        if (opts.method === 'pending') {
          return {
            ok: true,
            status: 200,
            body: {
              pendings: [
                {
                  kind: 'material',
                  requestId: 'req-1',
                  turnId: 'turn-1',
                  purpose: '拍照',
                },
              ],
            },
          }
        }
        posted.push(opts.body)
        return { ok: true, status: 200, body: { ok: true } }
      },
    })
    await refreshMaterialTodoBadges([
      { origin: ORIGIN, online: true, name: '书房电脑' },
    ])
    assert.equal(materialTodoCount(ORIGIN), 1)
    bindMineSensorConsent(() => completeMineSensorConsent(false))
    const denied = await fulfillFirstMaterialTodo(ORIGIN)
    assert.equal(denied.ok, false)
    assert.equal(posted.length, 0)
    bindMineSensorConsent(() => completeMineSensorConsent(true))
    setMaterialCaptureForTests(async () => ({
      base64: 'aGVsbG8=',
      contentType: 'image/jpeg',
      pathname: 'material/shot.jpg',
    }))
    const sent = await fulfillFirstMaterialTodo(ORIGIN)
    assert.equal(sent.ok, true)
    assert.equal(posted.length, 1)
    assert.equal(posted[0]?.pathname, undefined)
    assert.equal(posted[0]?.base64, 'aGVsbG8=')
    assert.equal(posted[0]?.requestId, 'req-1')
  })

  it('posts the recording from the consent page and reports a failed take', async () => {
    const posted: Record<string, unknown>[] = []
    setHostCapabilityMeshTestHooks({
      hostRpc: (opts) => {
        if (opts.method === 'pending') {
          return {
            ok: true,
            status: 200,
            body: {
              pendings: [
                {
                  kind: 'material',
                  requestId: 'req-mic',
                  turnId: 'turn-mic',
                  purpose: '录音',
                },
              ],
            },
          }
        }
        posted.push(opts.body)
        return { ok: true, status: 200, body: { ok: true } }
      },
    })
    await refreshMaterialTodoBadges([
      { origin: ORIGIN, online: true, name: '书房电脑' },
    ])
    bindMineSensorConsent(() => completeMineSensorConsent(true, null))
    const failed = await fulfillFirstMaterialTodo(ORIGIN)
    assert.equal(failed.ok, false)
    assert.equal(failed.error, 'record_failed')
    assert.equal(posted.length, 0)
    bindMineSensorConsent(() =>
      completeMineSensorConsent(true, {
        base64: 'UklGRg==',
        contentType: 'audio/wav',
        pathname: 'material/clip.wav',
      }),
    )
    const sent = await fulfillFirstMaterialTodo(ORIGIN)
    assert.equal(sent.ok, true)
    assert.equal(posted[0]?.base64, 'UklGRg==')
    assert.equal(posted[0]?.contentType, 'audio/wav')
  })
})
