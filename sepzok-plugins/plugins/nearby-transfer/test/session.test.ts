import assert from 'node:assert/strict'
import { after, afterEach, before, describe, it } from 'node:test'
import { t, setLocaleForTests } from '../../../src/lib/i18n/runtime.ts'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from '../../../src/lib/aigcLabel.ts'
import type { PocketApp } from '../../../src/types.ts'
import {
  __emitPackageTransferEventForTests,
  __setPackageTransferTransportForTests,
  isNearbyTransferAvailable,
  joinNearbyReceive,
  listNearbyPeers,
  offerNearbyToPeer,
  pickNearbyFiles,
  respondNearbyOffer,
  startNearbyPresence,
  startNearbySend,
  startNearbySendFiles,
  stopNearbyPresence,
  fulfillNearbyPick,
  pickNearbyApp,
  startNearbyPick,
  waitForAppPicked,
  waitForReceiveComplete,
} from '../web/packageTransfer/session.ts'
import type { PackageTransferTransport } from '../web/packageTransfer/transport.ts'
import { encodeJoinQrSvg } from '../../../src/lib/joinQr.ts'
import type { NearbyFileItem, StartSendResult } from '../../../src/lib/transferTypes.ts'
import { registerPluginMessages } from '../../../src/lib/i18n/pluginCatalog.ts'
import { messages } from '../web/i18n/index.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
after(() => setAigcProviderCodeForTests(null))

registerPluginMessages(messages)

const sampleApp: PocketApp = {
  id: 'app-1',
  name: 'Demo',
  description: '',
  files: { 'index.html': '<!doctype html><title>d</title>' },
  entry: 'index.html',
  messages: [],
  createdAt: 1,
  updatedAt: 1,
  role: 'app',
}

function sampleStartResult(fileName: string): StartSendResult {
  return {
    transferId: 't1',
    joinText: 'sepzok-transfer:v1:abc',
    joinPayload: {
      v: 1,
      host: '192.168.1.2',
      port: 9,
      transferId: 't1',
      token: 'tok',
      fileName,
      totalBytes: 1,
      sha256: 'x',
    },
    fileName,
    totalBytes: 1,
    sha256: 'x',
  }
}

function mockTransport(
  partial: Partial<PackageTransferTransport>,
): PackageTransferTransport {
  return {
    kind: 'android-bridge',
    async isAvailable() {
      return true
    },
    async startSend() {
      throw new Error('unexpected startSend')
    },
    async startPick() {
      throw new Error('unexpected startPick')
    },
    async pickApp() {
      throw new Error('unexpected pickApp')
    },
    async fulfillPick() {
      throw new Error('unexpected fulfillPick')
    },
    async joinReceive() {
      throw new Error('unexpected joinReceive')
    },
    async getStatus() {
      return { active: false }
    },
    async cancel() {},
    async startPresence() {
      throw new Error('unexpected startPresence')
    },
    async stopPresence() {
      throw new Error('unexpected stopPresence')
    },
    async listPeers() {
      throw new Error('unexpected listPeers')
    },
    async pickFiles() {
      throw new Error('unexpected pickFiles')
    },
    async startSendFiles() {
      throw new Error('unexpected startSendFiles')
    },
    async offerToPeer() {
      throw new Error('unexpected offerToPeer')
    },
    async respondOffer() {
      throw new Error('unexpected respondOffer')
    },
    ...partial,
  }
}

describe('packageTransfer session', () => {
  afterEach(() => {
    __setPackageTransferTransportForTests(null)
  })

  it('reports availability from transport', async () => {
    setLocaleForTests('zh-CN')
    __setPackageTransferTransportForTests(
      mockTransport({
        async isAvailable() {
          return true
        },
      }),
    )
    assert.equal(await isNearbyTransferAvailable(), true)
  })

  it('startNearbyPresence / stop / listPeers call transport', async () => {
    const calls: string[] = []
    __setPackageTransferTransportForTests(
      mockTransport({
        async startPresence(input) {
          calls.push(`start:${input?.deviceName ?? ''}`)
        },
        async stopPresence() {
          calls.push('stop')
        },
        async listPeers() {
          calls.push('list')
          return {
            peers: [
              { peerId: 'p1', name: 'Phone A', host: '192.168.1.8', port: 12 },
            ],
          }
        },
      }),
    )
    await startNearbyPresence({ deviceName: 'MyPhone' })
    const listed = await listNearbyPeers()
    await stopNearbyPresence()
    assert.deepEqual(calls, ['start:MyPhone', 'list', 'stop'])
    assert.equal(listed.peers[0]?.peerId, 'p1')
  })

  it('pickNearbyFiles then startNearbySendFiles does not load bytes', async () => {
    const items: NearbyFileItem[] = [
      {
        uri: 'content://media/1',
        fileName: 'shot.jpg',
        mime: 'image/jpeg',
        size: 80_000,
      },
    ]
    let seen: NearbyFileItem[] = []
    __setPackageTransferTransportForTests(
      mockTransport({
        async pickFiles(input) {
          assert.equal(input.source, 'album')
          return { items }
        },
        async startSendFiles(input) {
          seen = input.items
          return sampleStartResult(input.items[0]?.fileName ?? 'file')
        },
      }),
    )
    const picked = await pickNearbyFiles('album')
    const result = await startNearbySendFiles(picked)
    assert.deepEqual(seen, items)
    assert.equal(result.joinText, 'sepzok-transfer:v1:abc')
    assert.equal(JSON.stringify(seen).includes('packageText'), false)
  })

  it('startNearbySendFiles rejects empty or incomplete items', async () => {
    __setPackageTransferTransportForTests(mockTransport({}))
    await assert.rejects(() => startNearbySendFiles([]), /文件/)
    await assert.rejects(
      () => startNearbySendFiles([{ uri: '', fileName: 'a.jpg' }]),
      /文件/,
    )
  })

  it('offerNearbyToPeer and respondNearbyOffer pass ids', async () => {
    const seen: string[] = []
    __setPackageTransferTransportForTests(
      mockTransport({
        async offerToPeer(input) {
          seen.push(`offer:${input.peerId}`)
        },
        async respondOffer(input) {
          seen.push(`respond:${input.transferId}:${input.accept}`)
        },
      }),
    )
    await offerNearbyToPeer(' peer-9 ')
    await respondNearbyOffer({ transferId: 'xfer-1', accept: true })
    await respondNearbyOffer({ transferId: 'xfer-1', accept: false })
    assert.deepEqual(seen, [
      'offer:peer-9',
      'respond:xfer-1:true',
      'respond:xfer-1:false',
    ])
    await assert.rejects(() => offerNearbyToPeer('  '), /附近设备/)
  })

  it('waitForReceiveComplete treats file complete as saved, not installable', async () => {
    const pending = waitForReceiveComplete(1000)
    queueMicrotask(() => {
      __emitPackageTransferEventForTests({
        event: 'transferComplete',
        payload: {
          fileName: 'shot.jpg',
          totalBytes: 12,
          sha256: 'x',
          role: 'receiver',
          kind: 'file',
          savedUri: 'content://downloads/shot.jpg',
        },
      })
    })
    const result = await pending
    assert.equal(result.kind, 'file')
    if (result.kind === 'file') {
      assert.equal(result.fileName, 'shot.jpg')
      assert.equal(result.savedUri, 'content://downloads/shot.jpg')
      assert.equal('packageText' in result, false)
    }
  })

  it('waitForReceiveComplete keeps pocket-app packageText for install', async () => {
    const pending = waitForReceiveComplete(1000)
    queueMicrotask(() => {
      __emitPackageTransferEventForTests({
        event: 'transferComplete',
        payload: {
          fileName: 'Demo.sepzok.json',
          packageText: '{"kind":"sepzok-app","name":"Demo"}',
          totalBytes: 40,
          sha256: 'x',
          role: 'receiver',
          kind: 'pocket-app',
        },
      })
    })
    const result = await pending
    assert.equal(result.kind, 'pocket-app')
    if (result.kind === 'pocket-app') {
      assert.match(result.packageText, /Demo/)
    }
  })

  it('waitForReceiveComplete rejects pocket-app without packageText', async () => {
    const pending = waitForReceiveComplete(1000)
    queueMicrotask(() => {
      __emitPackageTransferEventForTests({
        event: 'transferComplete',
        payload: {
          fileName: 'Demo.sepzok.json',
          totalBytes: 40,
          sha256: 'x',
          role: 'receiver',
          kind: 'pocket-app',
        },
      })
    })
    await assert.rejects(() => pending, /应用包内容缺失/)
  })

  it('startNearbySend serializes app and calls transport', async () => {
    let seen = ''
    __setPackageTransferTransportForTests(
      mockTransport({
        async startSend(input) {
          seen = input.packageText
          return sampleStartResult(input.fileName)
        },
      }),
    )
    const result = await startNearbySend(sampleApp)
    assert.equal(result.joinText, 'sepzok-transfer:v1:abc')
    assert.match(seen, /"protocol": "open-app"/)
    assert.match(seen, /Demo/)
  })

  it('encodes join text as an SVG QR', () => {
    const svg = encodeJoinQrSvg('sepzok-transfer:v1:abc')
    assert.match(svg, /<svg/)
    assert.match(svg, /rect|path/i)
  })

  it('startNearbyPick lists apps only after catalog helper, then fulfill serializes', async () => {
    const seen: string[] = []
    __setPackageTransferTransportForTests(
      mockTransport({
        async startPick(input) {
          seen.push(`start:${input.apps.map((a) => a.id).join(',')}`)
          return sampleStartResult('pick.json')
        },
        async fulfillPick(input) {
          seen.push(`fulfill:${input.fileName}`)
          assert.match(input.packageText, /Demo/)
        },
      }),
    )
    await assert.rejects(
      () => startNearbyPick([{ id: 'home-v1', name: '首页', role: 'home' }]),
      /选取|choose|应用/,
    )
    const result = await startNearbyPick([
      sampleApp,
      { id: 'home-v1', name: '首页', role: 'home' },
    ])
    await fulfillNearbyPick(sampleApp)
    assert.equal(result.joinText, 'sepzok-transfer:v1:abc')
    assert.deepEqual(seen, ['start:app-1', 'fulfill:Demo.sepzok.json'])
    assert.equal(JSON.stringify(seen).includes('货架'), false)
    assert.equal(JSON.stringify(seen).toLowerCase().includes('shelf'), false)
  })

  it('pickNearbyApp and waitForAppPicked stay on the matched session', async () => {
    const seen: string[] = []
    __setPackageTransferTransportForTests(
      mockTransport({
        async pickApp(input) {
          seen.push(input.id)
        },
      }),
    )
    const pending = waitForAppPicked(1000)
    queueMicrotask(() => {
      __emitPackageTransferEventForTests({
        event: 'appPicked',
        payload: { id: 'today-workbench' },
      })
    })
    assert.equal(await pending, 'today-workbench')
    await pickNearbyApp(' today-workbench ')
    assert.deepEqual(seen, ['today-workbench'])
    await assert.rejects(() => pickNearbyApp('  '), /请先选择应用/)
  })

  it('joinNearbyReceive rejects empty joinText', async () => {
    __setPackageTransferTransportForTests(mockTransport({}))
    await assert.rejects(() => joinNearbyReceive('  '), /粘贴/)
  })

  it('desktop-unavailable transport fails honestly', async () => {
    __setPackageTransferTransportForTests(
      mockTransport({
        kind: 'unavailable',
        async isAvailable() {
          return false
        },
        async startSend() {
          throw new Error(t('errors.transfer.unsupportedEnvironment'))
        },
        async startPresence() {
          throw new Error(t('errors.transfer.unsupportedEnvironment'))
        },
      }),
    )
    assert.equal(await isNearbyTransferAvailable(), false)
    await assert.rejects(() => startNearbySend(sampleApp), /附近设备|join info|扫码/)
    await assert.rejects(() => startNearbyPresence(), /附近设备|join info|扫码/)
  })
})
