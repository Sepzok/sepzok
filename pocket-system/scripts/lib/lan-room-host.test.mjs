import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  LAN_JOIN_TEXT_PREFIX,
  LAN_MAX_MESSAGE_BYTES,
  resolveLanRoomJoinHost,
  startLanRoomHost,
} from './lan-room-host.mjs'

/** @type {Array<() => void>} */
const cleanups = []

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.()
})

function onceJson(ws) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ws timeout')), 3000)
    ws.addEventListener('message', (ev) => {
      clearTimeout(timer)
      resolve(JSON.parse(String(ev.data)))
    }, { once: true })
  })
}

async function hello(port, payload) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', () => reject(new Error('ws open failed')), {
      once: true,
    })
  })
  cleanups.push(() => {
    try {
      ws.close()
    } catch {
      /* ignore */
    }
  })
  const welcomeP = onceJson(ws)
  ws.send(JSON.stringify({ v: 1, type: 'hello', ...payload }))
  const welcome = await welcomeP
  return { ws, welcome }
}

describe('resolveLanRoomJoinHost', () => {
  it('uses LAN IPv4 when present', () => {
    assert.equal(resolveLanRoomJoinHost(() => '192.168.1.8'), '192.168.1.8')
  })

  it('uses loopback when this machine has no LAN IPv4', () => {
    assert.equal(resolveLanRoomJoinHost(() => ''), '127.0.0.1')
  })
})

describe('lan-room-host', () => {
  it('two clients join via listen port and exchange a message', async () => {
    const room = await startLanRoomHost({
      appId: 'demo-app',
      maxPeers: 4,
      joinHost: '127.0.0.1',
    })
    cleanups.push(room.close)

    assert.equal(room.joinPayload.host, '127.0.0.1')
    assert.equal(room.joinPayload.appId, 'demo-app')
    assert.ok(room.joinPayload.port > 0)
    assert.match(room.joinText, new RegExp(`^${LAN_JOIN_TEXT_PREFIX}`))

    const host = await hello(room.port, {
      role: 'host',
      roomId: room.roomId,
      appId: 'demo-app',
      token: room.joinPayload.token,
    })
    assert.equal(host.welcome.type, 'welcome')
    assert.equal(host.welcome.role, 'host')

    const guestJoin = hello(room.port, {
      role: 'guest',
      roomId: room.roomId,
      appId: 'demo-app',
      token: room.joinPayload.token,
    })
    const hostSawJoin = onceJson(host.ws)
    const guest = await guestJoin
    assert.equal(guest.welcome.type, 'welcome')
    const joined = await hostSawJoin
    assert.equal(joined.event, 'peerJoined')
    assert.equal(joined.payload.peerId, guest.welcome.peerId)

    const hostGot = onceJson(host.ws)
    guest.ws.send(
      JSON.stringify({
        v: 1,
        type: 'send',
        to: '*',
        dataJson: JSON.stringify({ hello: 'room' }),
      }),
    )
    const msg = await hostGot
    assert.equal(msg.event, 'message')
    assert.deepEqual(msg.payload.data, { hello: 'room' })
    assert.equal(msg.payload.from, guest.welcome.peerId)
  })

  it('guest connects to joinPayload.host:port, not a same-origin control path', async () => {
    const room = await startLanRoomHost({
      appId: 'demo-app',
      joinHost: '127.0.0.1',
    })
    cleanups.push(room.close)
    assert.equal(room.joinPayload.host, '127.0.0.1')
    assert.notEqual(room.port, 5173)
    const host = await hello(room.port, {
      role: 'host',
      roomId: room.roomId,
      appId: 'demo-app',
      token: room.joinPayload.token,
    })
    assert.equal(host.welcome.ok, true)
  })

  it('rejects an oversized message', async () => {
    const room = await startLanRoomHost({
      appId: 'demo-app',
      joinHost: '127.0.0.1',
    })
    cleanups.push(room.close)
    const host = await hello(room.port, {
      role: 'host',
      roomId: room.roomId,
      appId: 'demo-app',
      token: room.joinPayload.token,
    })
    const errP = onceJson(host.ws)
    host.ws.send(
      JSON.stringify({
        v: 1,
        type: 'send',
        to: '*',
        dataJson: JSON.stringify({ x: 'a'.repeat(LAN_MAX_MESSAGE_BYTES) }),
      }),
    )
    const err = await errP
    assert.equal(err.type, 'error')
    assert.match(err.error, /过大/)
  })
})
