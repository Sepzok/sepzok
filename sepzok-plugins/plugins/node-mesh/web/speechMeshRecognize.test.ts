import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  confirmMineJoin,
  ensureLocalMineDevice,
  MINE_DEVICES_KEY,
  proposeMineJoin,
} from '../../../src/lib/mineBridge.ts'
import '../../../src/lib/replicaBridge.install.test.ts'
import '../../../src/lib/mineBridge.install.test.ts'
import { currentMeshBridge, setHostCapabilityMeshTestHooks } from '../../../src/lib/meshBridge.ts'
import { onDeviceRecognizeWav } from '../../ondevice-engine-sherpa/web/ondevice/infer.ts'
import { hostRegistration as meshHostRegistration } from './host-units/node-mesh.ts'

if (!currentMeshBridge()) meshHostRegistration.install?.()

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

describe('onDeviceRecognizeWav mine mesh', () => {
  it('routes recognize to a single ready mine peer when local ASR is not ready', async () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk',
      suggestedName: '书房电脑',
      origin: 'http://192.168.9.9:8765',
    })
    confirmMineJoin('desk', '书房电脑')
    setHostCapabilityMeshTestHooks({
      localReady: { 'speech.asr': false },
      peerAdverts: {
        'http://192.168.9.9:8765': [{ slot: 'speech.asr', ready: true }],
      },
      hostRpc: ({ slot, method }) => {
        assert.equal(slot, 'speech.asr')
        assert.equal(method, 'recognize')
        return { ok: true, status: 200, body: { text: 'mesh-asr-ok' } }
      },
      forceReplica: true,
    })
    const out = await onDeviceRecognizeWav({ audioBase64: 'QQ==' })
    assert.equal(out.text, 'mesh-asr-ok')
  })
})
