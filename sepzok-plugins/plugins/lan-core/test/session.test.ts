import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { t, setLocaleForTests } from '../../../src/lib/i18n/runtime.ts'
import {
  encodeJoinText,
  parseJoinInput,
  parseJoinText,
  utf8ByteLength,
} from '../web/payload.ts'
import { __setHostDialogHandlerForTests } from '../../../src/lib/hostDialog.ts'
import {
  __setLanTransportForTests,
  handleLanBridgeRequest,
  isLanBridgeRequest,
} from '../web/session.ts'
import {
  LAN_MAX_MESSAGE_BYTES,
  type LanCreateRoomResult,
  type LanJoinPayload,
  type LanJoinRoomResult,
  type LanRoomInfo,
} from '../web/types.ts'
import type { LanTransport } from '../web/transport.ts'
import { registerPluginMessages } from '../../../src/lib/i18n/pluginCatalog.ts'
import { messages } from '../web/i18n/index.ts'

registerPluginMessages(messages)

const samplePayload: LanJoinPayload = {
  v: 1,
  host: '192.168.1.20',
  port: 17890,
  roomId: 'abcd1234',
  appId: 'demo-app',
  token: 'tokentokentoken',
}

function mockTransport(partial: Partial<LanTransport> = {}): LanTransport {
  return {
    kind: 'android-bridge',
    async isAvailable() {
      return true
    },
    async createRoom() {
      throw new Error('unexpected createRoom')
    },
    async joinRoom() {
      throw new Error('unexpected joinRoom')
    },
    async getRoom() {
      return null
    },
    async send() {},
    async leave() {},
    async closeRoom() {},
    ...partial,
  }
}

afterEach(() => {
  __setLanTransportForTests(null)
})

describe('lan payload', () => {
  it('round-trips joinText', () => {
    setLocaleForTests('zh-CN')
    const text = encodeJoinText(samplePayload)
    assert.match(text, /^sepzap-lan:v1:/)
    assert.deepEqual(parseJoinText(text), samplePayload)
  })

  it('rejects roomCode-only join', () => {
    assert.throws(
      () => parseJoinInput({ roomCode: 'ABCD12' }),
      /joinText|joinPayload/,
    )
  })

  it('accepts joinPayload object', () => {
    assert.deepEqual(parseJoinInput({ joinPayload: samplePayload }), samplePayload)
  })
})

describe('lan session bridge', () => {
  afterEach(() => {
    __setHostDialogHandlerForTests(null)
  })

  it('recognizes bridge requests', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      isLanBridgeRequest({
        source: 'sepzap-lan',
        type: 'request',
        id: 1,
        method: 'isAvailable',
      }),
      true,
    )
    assert.equal(
      isLanBridgeRequest({
        source: 'pocket-lan',
        type: 'request',
        id: 1,
        method: 'isAvailable',
      }),
      true,
    )
    assert.equal(isLanBridgeRequest({ source: 'sepzap-share' }), false)
  })

  it('isAvailable uses transport', async () => {
    __setLanTransportForTests(
      mockTransport({
        async isAvailable() {
          return false
        },
      }),
    )
    const result = await handleLanBridgeRequest('demo-app', {
      source: 'sepzap-lan',
      type: 'request',
      id: 1,
      method: 'isAvailable',
    })
    assert.equal(result, false)
  })

  it('rejects oversized send', async () => {
    __setLanTransportForTests(mockTransport())
    const huge = 'x'.repeat(LAN_MAX_MESSAGE_BYTES + 10)
    await assert.rejects(
      () =>
        handleLanBridgeRequest('demo-app', {
          source: 'sepzap-lan',
          type: 'request',
          id: 2,
          method: 'send',
          params: { to: '*', data: huge },
        }),
      /65536|字节上限/,
    )
  })

  it('rejects join when appId mismatches payload', async () => {
    __setLanTransportForTests(mockTransport())
    await assert.rejects(
      () =>
        handleLanBridgeRequest('other-app', {
          source: 'sepzap-lan',
          type: 'request',
          id: 3,
          method: 'joinRoom',
          params: { joinPayload: samplePayload },
        }),
      /只能加入同一应用创建的房间/,
    )
  })

  it('createRoom forwards to transport after confirm', async () => {
    __setHostDialogHandlerForTests((pending) => pending.resolve('confirm'))
    const created: LanCreateRoomResult = {
      roomId: 'r1',
      roomCode: 'R1CODE',
      joinPayload: samplePayload,
      joinText: encodeJoinText(samplePayload),
      peerId: 'h-1',
      peers: [{ peerId: 'h-1', role: 'host' }],
    }
    __setLanTransportForTests(
      mockTransport({
        async createRoom(input) {
          assert.equal(input.appId, 'demo-app')
          assert.equal(input.maxPeers, 4)
          return created
        },
      }),
    )
    const result = (await handleLanBridgeRequest('demo-app', {
      source: 'sepzap-lan',
      type: 'request',
      id: 4,
      method: 'createRoom',
      params: { maxPeers: 4 },
    })) as LanCreateRoomResult
    assert.equal(result.roomId, 'r1')
    assert.equal(utf8ByteLength(JSON.stringify({ a: 1 })) > 0, true)
  })

  it('createRoom stops when confirm is declined', async () => {
    setLocaleForTests('zh-CN')
    __setLanTransportForTests(mockTransport())
    __setHostDialogHandlerForTests((pending) => pending.resolve('cancel'))
    await assert.rejects(
      () =>
        handleLanBridgeRequest('demo-app', {
          source: 'sepzap-lan',
          type: 'request',
          id: 5,
          method: 'createRoom',
          params: { maxPeers: 4 },
        }),
      (err: unknown) => {
        assert.equal(err instanceof Error ? err.message : '', t('errors.lan.createRoomCancelled'))
        return true
      },
    )
  })

  it('joinRoom calls transport with parsed payload', async () => {
    const joined: LanJoinRoomResult = {
      roomId: samplePayload.roomId,
      roomCode: 'ABCD12',
      peerId: 'g-1',
      peers: [
        { peerId: 'h-1', role: 'host' },
        { peerId: 'g-1', role: 'guest' },
      ],
    }
    __setLanTransportForTests(
      mockTransport({
        async joinRoom(input) {
          assert.equal(input.appId, 'demo-app')
          assert.deepEqual(input.joinPayload, samplePayload)
          return joined
        },
        async getRoom(): Promise<LanRoomInfo | null> {
          return {
            roomId: samplePayload.roomId,
            roomCode: 'ABCD12',
            role: 'guest',
            peerId: 'g-1',
            peers: joined.peers,
          }
        },
      }),
    )
    const result = await handleLanBridgeRequest('demo-app', {
      source: 'sepzap-lan',
      type: 'request',
      id: 5,
      method: 'joinRoom',
      params: { joinText: encodeJoinText(samplePayload) },
    })
    assert.equal((result as LanJoinRoomResult).peerId, 'g-1')
  })

  it('desktop-unavailable transport fails createRoom honestly', async () => {
    __setHostDialogHandlerForTests((pending) => pending.resolve('confirm'))
    __setLanTransportForTests({
      kind: 'unavailable',
      async isAvailable() {
        return false
      },
      async createRoom() {
        throw new Error(t('errors.lan.unsupportedEnvironment'))
      },
      async joinRoom() {
        throw new Error('unavailable')
      },
      async getRoom() {
        return null
      },
      async send() {
        throw new Error('unavailable')
      },
      async leave() {},
      async closeRoom() {
        throw new Error('unavailable')
      },
    })
    await assert.rejects(
      () =>
        handleLanBridgeRequest('demo-app', {
          source: 'sepzap-lan',
          type: 'request',
          id: 6,
          method: 'createRoom',
        }),
      /局域网|安装版应用/,
    )
  })
})
