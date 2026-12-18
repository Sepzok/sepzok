import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { confirmMineJoin, ensureLocalMineDevice, proposeMineJoin } from '../../../src/lib/mineBridge.ts'
import '../../../src/lib/replicaBridge.install.test.ts'
import { MINE_DEVICES_KEY } from '../../../src/lib/mineBridge.ts'
import {
  callLlmRpc,
} from '../../../src/lib/llm/ondevice/infer.ts'
import {
  resolveHostCapabilitySlotNoPick,
  setHostCapabilityMeshTestHooks,
} from './hostCapabilityMesh.ts'
import { HOST_SLOT_CATALOG } from './hostSlotCatalog.ts'
import { callHostCapability } from './capabilityPick.ts'
import { openMinePeerSensorSession } from '../../../src/lib/meshBridge.ts'
import { requestSwitchMineDevice } from './invokeMineSlot.ts'
import {
  clearPreferredMineOrigin,
  savePreferredMineOrigin,
} from './mineDevicePick.ts'
import { onDeviceRecognizeWav } from '../../ondevice-engine-sherpa/web/ondevice/infer.ts'
import '../../../src/lib/mineBridge.install.test.ts'
import { currentMeshBridge } from '../../../src/lib/meshBridge.ts'
import { hostRegistration as meshHostRegistration } from './host-units/node-mesh.ts'
import { hostRegistration as meshSensorHostRegistration } from '../../node-mesh-sensor/web/host-units/node-mesh-sensor.ts'

if (!currentMeshBridge()) meshHostRegistration.install()
meshSensorHostRegistration.install?.()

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
})

afterEach(() => {
  setHostCapabilityMeshTestHooks(null)
  try {
    localStorage.removeItem(MINE_DEVICES_KEY)
  } catch {
    /* node */
  }
})

describe('hostSlotCatalog', () => {
  it('marks session.data includeLocalInPick and sensors as session transport', async () => {
    assert.equal(HOST_SLOT_CATALOG['session.data'].strategy, 'includeLocalInPick')
    assert.equal(HOST_SLOT_CATALOG['speech.mic'].transport, 'session')
    assert.equal(HOST_SLOT_CATALOG['speech.mic'].strategy, 'localDefaultSwitchable')
    assert.equal(HOST_SLOT_CATALOG['device.camera'].transport, 'session')
    assert.equal(HOST_SLOT_CATALOG['device.camera'].strategy, 'localDefaultSwitchable')
    assert.equal(HOST_SLOT_CATALOG['chat.reply'].strategy, 'localFirst')
    assert.equal(HOST_SLOT_CATALOG['speech.asr'].titleKey, 'settings.mineDevices.pickTitle.asr')
  })
})

describe('invokeMineSlot admin vs product', () => {
  it('keeps llm download on local when engine not ready (no peer rpc)', async () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', 'Desk')
    let peerCalls = 0
    setHostCapabilityMeshTestHooks({
      localReady: { 'chat.reply': false },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'chat.reply', ready: true }],
      },
      hostRpc: () => {
        peerCalls += 1
        return { ok: true, status: 200, body: { text: 'peer' } }
      },
      forceReplica: true,
    })
    const env = callLlmRpc('downloadAndReady', { modelId: 'x' })
    assert.equal(peerCalls, 0)
    assert.equal(env.ok, false)
  })

  it('product chat may peer when local not ready', async () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', 'Desk')
    setHostCapabilityMeshTestHooks({
      localReady: { 'chat.reply': false },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'chat.reply', ready: true }],
      },
      hostRpc: ({ method }) => {
        assert.equal(method, 'chat')
        return { ok: true, status: 200, body: { text: 'hi' } }
      },
      forceReplica: true,
    })
    const env = await callHostCapability({
      id: 'chat.reply',
      method: 'chat',
      body: {},
    })
    assert.equal(env.ok, true)
    assert.equal(env.body.text, 'hi')
    assert.ok(typeof env.deviceName === 'string' && env.deviceName.length > 0)
  })
})

describe('requestSwitchMineDevice', () => {
  it('clears sticky so resolve returns pick again', async () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'a',
      suggestedName: 'A',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('a', 'A')
    proposeMineJoin({
      deviceId: 'b',
      suggestedName: 'B',
      origin: 'http://192.168.1.11:8765',
    })
    confirmMineJoin('b', 'B')
    setHostCapabilityMeshTestHooks({
      localReady: { 'speech.asr': false },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'speech.asr', ready: true }],
        'http://192.168.1.11:8765': [{ slot: 'speech.asr', ready: true }],
      },
      forceReplica: true,
    })
    savePreferredMineOrigin('speech.asr', 'http://192.168.1.11:8765')
    const sticky = await resolveHostCapabilitySlotNoPick('speech.asr')
    assert.equal(sticky.kind, 'peer')
    if (sticky.kind === 'peer') {
      assert.equal(sticky.origin, 'http://192.168.1.11:8765')
    }
    clearPreferredMineOrigin('speech.asr')
    const after = await resolveHostCapabilitySlotNoPick('speech.asr')
    assert.equal(after.kind, 'pick')
    // switch opens force pick; without UI listener resolves null
    const switched = await requestSwitchMineDevice('speech.asr')
    assert.equal(switched, null)
  })
})

describe('onDeviceRecognizeWav methods', () => {
  it('source keeps local recognizeAsync and peer recognize', async () => {
    const { readFileSync } = await import('node:fs')
    const { fileURLToPath } = await import('node:url')
    const path = await import('node:path')
    const src = readFileSync(
      path.join(
        path.dirname(fileURLToPath(import.meta.url)),
        '../../ondevice-engine-sherpa/web/ondevice/infer.ts',
      ),
      'utf8',
    )
    assert.match(src, /target\.kind === 'local'[\s\S]*recognizeAsync/)
    assert.match(
      src,
      /method: 'recognize'[\s\S]*target: target\.origin/,
    )
    assert.match(src, /registerLocalHostSlotProbe\('speech\.asr'/)
  })

  it('uses peer oneshot recognize (not recognizeAsync)', async () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '书房电脑',
      origin: 'http://192.168.9.9:8765',
    })
    confirmMineJoin('desk', '书房电脑')
    const methods: string[] = []
    setHostCapabilityMeshTestHooks({
      localReady: { 'speech.asr': false },
      peerAdverts: {
        'http://192.168.9.9:8765': [{ slot: 'speech.asr', ready: true }],
      },
      hostRpc: ({ method }) => {
        methods.push(method)
        return { ok: true, status: 200, body: { text: 'mesh-asr-ok' } }
      },
      forceReplica: true,
    })
    const out = await onDeviceRecognizeWav({ audioBase64: 'QQ==' })
    assert.equal(out.text, 'mesh-asr-ok')
    assert.deepEqual(methods, ['recognize'])
    assert.ok(out.deviceName)
  })

  it('camera stays on this device until a person picks another', () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '书房电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', '书房电脑')
    setHostCapabilityMeshTestHooks({
      localReady: { 'device.camera': true },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'device.camera', ready: true }],
      },
    })
    assert.equal(resolveHostCapabilitySlotNoPick('device.camera').kind, 'local')
    savePreferredMineOrigin('device.camera', 'http://192.168.1.10:8765')
    const picked = resolveHostCapabilitySlotNoPick('device.camera')
    assert.equal(picked.kind, 'peer')
    if (picked.kind === 'peer') {
      assert.equal(picked.origin, 'http://192.168.1.10:8765')
    }
  })

  it('a denied camera session does not fall back to this device', async () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '书房电脑',
      origin: 'http://192.168.1.10:8765',
    })
    confirmMineJoin('desk', '书房电脑')
    savePreferredMineOrigin('device.camera', 'http://192.168.1.10:8765')
    setHostCapabilityMeshTestHooks({
      localReady: { 'device.camera': true },
      peerAdverts: {
        'http://192.168.1.10:8765': [{ slot: 'device.camera', ready: true }],
      },
      hostRpc: ({ method, body }) => {
        assert.equal(method, 'hostSession.open')
        assert.equal(body.purpose, '拍照')
        return {
          ok: false,
          status: 403,
          body: { error: 'permission_denied', code: 'sensor_denied' },
        }
      },
      forceReplica: true,
    })
    await assert.rejects(
      openMinePeerSensorSession('device.camera', () => true),
      (err: unknown) => {
        assert.equal((err as { code?: string }).code, 'sensor_denied')
        return true
      },
    )
  })
})
