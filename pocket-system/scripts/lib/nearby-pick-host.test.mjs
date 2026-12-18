import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  pickLanIpv4,
  startNearbyPickHost,
  startNearbySendFilesHost,
  startNearbySendHost,
} from './nearby-pick-host.mjs'

function onceJson(ws, type) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting ${type}`)), 4000)
    const onMessage = (ev) => {
      if (typeof ev.data !== 'string') return
      const msg = JSON.parse(ev.data)
      if (msg.type === type) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(msg)
      }
    }
    ws.addEventListener('message', onMessage)
  })
}

describe('nearby pick host', () => {
  it('prefers Wi-Fi LAN over utun / link-local', () => {
    assert.equal(
      pickLanIpv4({
        utun4: [{ family: 4, internal: false, address: '10.8.0.2' }],
        en0: [{ family: 'IPv4', internal: false, address: '192.168.1.20' }],
        awdl0: [{ family: 4, internal: false, address: '169.254.12.3' }],
      }),
      '192.168.1.20',
    )
  })

  it('sends the package right after hello, with no catalog', async () => {
    const host = await startNearbySendHost({
      fileName: 'Demo.sepzok.json',
      // Wire join kind stays pocket-app (eng contract); package body format is Sepzok.
      packageText: '{"format":"sepzok-app","name":"Demo"}',
    })
    assert.equal(host.kind, 'pocket-app')
    assert.equal(host.joinPayload.kind, 'pocket-app')
    assert.ok(host.joinPayload.totalBytes > 0)
    const ws = new WebSocket(`ws://127.0.0.1:${host.joinPayload.port}/`)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    const catalogTypes = []
    ws.addEventListener('message', (ev) => {
      if (typeof ev.data !== 'string') return
      const msg = JSON.parse(ev.data)
      catalogTypes.push(msg.type)
    })
    const welcomeP = onceJson(ws, 'welcome')
    const fileP = onceJson(ws, 'file')
    const doneP = onceJson(ws, 'done')
    ws.send(
      JSON.stringify({
        type: 'hello',
        transferId: host.transferId,
        token: host.joinPayload.token,
      }),
    )
    await welcomeP
    const file = await fileP
    await doneP
    assert.equal(file.fileName, 'Demo.sepzok.json')
    assert.ok(file.totalBytes > 0)
    assert.equal(catalogTypes.includes('catalog'), false)
    assert.equal(host.getSent(), true)
    host.cancel()
    ws.close()
  })

  it('sends file bytes after hello, with no catalog', async () => {
    const host = await startNearbySendFilesHost({
      items: [{ fileName: 'note.txt', mime: 'text/plain', bytes: Buffer.from('hello') }],
    })
    assert.equal(host.kind, 'file')
    assert.equal(host.joinPayload.kind, 'file')
    const ws = new WebSocket(`ws://127.0.0.1:${host.joinPayload.port}/`)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    const catalogTypes = []
    ws.addEventListener('message', (ev) => {
      if (typeof ev.data !== 'string') return
      catalogTypes.push(JSON.parse(ev.data).type)
    })
    const fileP = onceJson(ws, 'file')
    const doneP = onceJson(ws, 'done')
    ws.send(
      JSON.stringify({
        type: 'hello',
        transferId: host.transferId,
        token: host.joinPayload.token,
      }),
    )
    const file = await fileP
    await doneP
    assert.equal(file.fileName, 'note.txt')
    assert.equal(catalogTypes.includes('catalog'), false)
    assert.equal(host.getSent(), true)
    host.cancel()
    ws.close()
  })

  it('sends catalog only after hello token match, then file after pick', async () => {
    const host = await startNearbyPickHost({
      apps: [
        { id: 'hello-official', name: '官方示例：你好' },
        { id: 'today-workbench', name: '今日工作台' },
      ],
    })
    const ws = new WebSocket(`ws://127.0.0.1:${host.joinPayload.port}/`)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    const welcomeP = onceJson(ws, 'welcome')
    const catalogP = onceJson(ws, 'catalog')
    ws.send(
      JSON.stringify({
        type: 'hello',
        transferId: host.transferId,
        token: host.joinPayload.token,
      }),
    )
    const welcome = await welcomeP
    const catalog = await catalogP
    assert.equal(welcome.transferId, host.transferId)
    assert.equal(catalog.apps.length, 2)
    assert.equal(catalog.apps[0].id, 'hello-official')
    assert.equal(JSON.stringify(catalog).includes('货架'), false)
    ws.send(JSON.stringify({ type: 'pick', id: 'today-workbench' }))
    const picked = await host.whenPicked()
    assert.equal(picked, 'today-workbench')
    const fileP = onceJson(ws, 'file')
    host.fulfill('{"format":"sepzok-app","name":"今日工作台"}', 'today-workbench.sepzok.json')
    const file = await fileP
    assert.equal(file.fileName, 'today-workbench.sepzok.json')
    assert.ok(file.totalBytes > 0)
    host.cancel()
    ws.close()
  })

  it('rejects a hello with the wrong token', async () => {
    const host = await startNearbyPickHost({
      apps: [{ id: 'hello-official', name: '官方示例：你好' }],
    })
    const ws = new WebSocket(`ws://127.0.0.1:${host.joinPayload.port}/`)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    const errP = onceJson(ws, 'error')
    ws.send(
      JSON.stringify({
        type: 'hello',
        transferId: host.transferId,
        token: 'nope',
      }),
    )
    const err = await errP
    assert.match(err.message, /鉴权/)
    host.cancel()
    ws.close()
  })

  it('allows a second join after the first peer drops before hello', async () => {
    const host = await startNearbySendHost({
      fileName: 'Demo.sepzok.json',
      packageText: '{"format":"sepzok-app","name":"Demo"}',
    })
    const stale = new WebSocket(`ws://127.0.0.1:${host.joinPayload.port}/`)
    await new Promise((resolve, reject) => {
      stale.addEventListener('open', resolve, { once: true })
      stale.addEventListener('error', reject, { once: true })
    })
    stale.close()
    await new Promise((resolve) => {
      stale.addEventListener('close', resolve, { once: true })
    })
    const ws = new WebSocket(`ws://127.0.0.1:${host.joinPayload.port}/`)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    const welcomeP = onceJson(ws, 'welcome')
    const doneP = onceJson(ws, 'done')
    ws.send(
      JSON.stringify({
        type: 'hello',
        transferId: host.transferId,
        token: host.joinPayload.token,
      }),
    )
    await welcomeP
    await doneP
    assert.equal(host.getSent(), true)
    host.cancel()
    ws.close()
  })
})
