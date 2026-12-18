/**
 * Dev LAN room relay: independent 0.0.0.0 listen + WebSocket peers.
 * Data plane is joinText.host:port only. Vite /__sepzok_lan is control plane.
 */
import { createHash, randomBytes } from 'node:crypto'
import http from 'node:http'
import { detectLanIpv4 } from './nearby-pick-host.mjs'

export const LAN_JOIN_TEXT_PREFIX = 'sepzap-lan:v1:'
export const LAN_MAX_MESSAGE_BYTES = 64 * 1024
export const LAN_MAX_PEERS_DEFAULT = 8
export const LAN_MAX_PEERS_HARD = 16

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

function acceptKey(key) {
  return createHash('sha1').update(String(key) + WS_GUID).digest('base64')
}

function encodeFrame(data, opcode) {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8')
  const len = payload.length
  let header
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len])
  } else if (len < 65536) {
    header = Buffer.alloc(4)
    header[0] = 0x80 | opcode
    header[1] = 126
    header.writeUInt16BE(len, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x80 | opcode
    header[1] = 127
    header.writeBigUInt64BE(BigInt(len), 2)
  }
  return Buffer.concat([header, payload])
}

function wrapSocket(socket) {
  const messageListeners = []
  const closeListeners = []
  let buf = Buffer.alloc(0)
  let open = true
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk])
    while (buf.length >= 2) {
      const b1 = buf[1]
      const masked = (b1 & 0x80) !== 0
      let len = b1 & 0x7f
      let offset = 2
      if (len === 126) {
        if (buf.length < 4) return
        len = buf.readUInt16BE(2)
        offset = 4
      } else if (len === 127) {
        if (buf.length < 10) return
        len = Number(buf.readBigUInt64BE(2))
        offset = 10
      }
      const maskLen = masked ? 4 : 0
      if (buf.length < offset + maskLen + len) return
      const opcode = buf[0] & 0x0f
      let payload = buf.subarray(offset + maskLen, offset + maskLen + len)
      if (masked) {
        const mask = buf.subarray(offset, offset + 4)
        payload = Buffer.from(payload)
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4]
      }
      buf = buf.subarray(offset + maskLen + len)
      if (opcode === 0x8) {
        open = false
        socket.end()
        for (const fn of closeListeners) fn()
        return
      }
      if (opcode === 0x9) {
        socket.write(encodeFrame(payload, 0xa))
        continue
      }
      if (opcode === 0x1 || opcode === 0x2) {
        for (const fn of messageListeners) fn(payload)
      }
    }
  })
  socket.on('close', () => {
    if (!open) return
    open = false
    for (const fn of closeListeners) fn()
  })
  return {
    send(data) {
      if (!open) return
      socket.write(encodeFrame(data, 0x1))
    },
    on(event, fn) {
      if (event === 'message') messageListeners.push(fn)
      if (event === 'close') closeListeners.push(fn)
    },
    close() {
      if (!open) return
      open = false
      try {
        socket.end()
      } catch {
        /* ignore */
      }
    },
  }
}

function sendJson(ws, obj) {
  ws.send(JSON.stringify(obj))
}

async function listenZero(onPeer) {
  const server = http.createServer((_req, res) => {
    res.statusCode = 404
    res.end()
  })
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key']
    if (!key) {
      socket.destroy()
      return
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`,
    )
    onPeer(wrapSocket(socket))
  })
  const port = await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '0.0.0.0', () => {
      const addr = server.address()
      resolve(typeof addr === 'object' && addr ? addr.port : 0)
    })
  })
  return { server, port }
}

function encodeJoinText(payload) {
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `${LAN_JOIN_TEXT_PREFIX}${b64}`
}

function shortCode() {
  return randomBytes(3).toString('hex').toUpperCase().slice(0, 6)
}

function peerList(peers) {
  return [...peers.values()].map((p) => ({ peerId: p.peerId, role: p.role }))
}

function utf8ByteLength(text) {
  return Buffer.byteLength(String(text), 'utf8')
}

/**
 * Join host is the LAN IPv4 when this machine has one; otherwise loopback
 * for same-machine tabs. One rule, not a credential fallback.
 */
export function resolveLanRoomJoinHost(detect = detectLanIpv4) {
  return detect() || '127.0.0.1'
}

/**
 * @param {{ appId: string, maxPeers?: number, joinHost?: string }} input
 */
export async function startLanRoomHost(input) {
  const appId = String(input.appId || '').trim()
  if (!appId) throw new Error('createRoom 需要 appId')
  let maxPeers = LAN_MAX_PEERS_DEFAULT
  if (input.maxPeers != null) {
    const n = Number(input.maxPeers)
    if (!Number.isInteger(n) || n < 2 || n > LAN_MAX_PEERS_HARD) {
      throw new Error(`maxPeers 须为 2–${LAN_MAX_PEERS_HARD}`)
    }
    maxPeers = n
  }

  const roomId = randomBytes(8).toString('hex')
  const token = randomBytes(16).toString('hex')
  const roomCode = shortCode()
  const joinHost = input.joinHost || resolveLanRoomJoinHost()

  /** @type {Map<string, { peerId: string, role: 'host'|'guest', ws: ReturnType<typeof wrapSocket> }>} */
  const peers = new Map()
  let hostPeerId = ''
  let closed = false

  function broadcast(event, payload, exceptPeerId) {
    const body = JSON.stringify({
      v: 1,
      type: 'event',
      event,
      payload,
      appId,
    })
    for (const peer of peers.values()) {
      if (exceptPeerId && peer.peerId === exceptPeerId) continue
      peer.ws.send(body)
    }
  }

  function dropPeer(peerId, reasonEvent) {
    const peer = peers.get(peerId)
    if (!peer) return
    peers.delete(peerId)
    try {
      peer.ws.close()
    } catch {
      /* ignore */
    }
    if (reasonEvent) broadcast(reasonEvent, { peerId }, peerId)
  }

  function closeRoom() {
    if (closed) return
    closed = true
    broadcast('roomClosed', {})
    for (const peer of peers.values()) {
      try {
        peer.ws.close()
      } catch {
        /* ignore */
      }
    }
    peers.clear()
    try {
      server.close()
    } catch {
      /* ignore */
    }
  }

  const { server, port } = await listenZero((ws) => {
    let peerId = ''
    ws.on('message', (raw) => {
      if (closed) return
      let msg
      try {
        msg = JSON.parse(String(raw))
      } catch {
        sendJson(ws, { v: 1, type: 'error', error: '消息不是 JSON' })
        return
      }
      if (!msg || msg.v !== 1) {
        sendJson(ws, { v: 1, type: 'error', error: '协议版本不对' })
        return
      }
      if (msg.type === 'hello') {
        if (peerId) {
          sendJson(ws, { v: 1, type: 'error', error: '已经握手' })
          return
        }
        if (msg.roomId !== roomId || msg.appId !== appId || msg.token !== token) {
          sendJson(ws, { v: 1, type: 'error', error: '房间口令不对' })
          ws.close()
          return
        }
        const role = msg.role === 'host' ? 'host' : 'guest'
        if (role === 'host') {
          if (hostPeerId) {
            sendJson(ws, { v: 1, type: 'error', error: '房主已在' })
            ws.close()
            return
          }
        }
        if (peers.size >= maxPeers) {
          sendJson(ws, { v: 1, type: 'error', error: '房间已满' })
          ws.close()
          return
        }
        peerId = randomBytes(6).toString('hex')
        if (role === 'host') hostPeerId = peerId
        const peer = { peerId, role, ws }
        peers.set(peerId, peer)
        sendJson(ws, {
          v: 1,
          type: 'welcome',
          ok: true,
          peerId,
          roomId,
          roomCode,
          role,
          peers: peerList(peers),
        })
        broadcast('peerJoined', { peerId, role }, peerId)
        return
      }
      if (!peerId) {
        sendJson(ws, { v: 1, type: 'error', error: '先 hello' })
        return
      }
      if (msg.type === 'send') {
        const dataJson = typeof msg.dataJson === 'string' ? msg.dataJson : ''
        if (utf8ByteLength(dataJson) > LAN_MAX_MESSAGE_BYTES) {
          sendJson(ws, { v: 1, type: 'error', error: '消息过大' })
          return
        }
        let data
        try {
          data = JSON.parse(dataJson)
        } catch {
          sendJson(ws, { v: 1, type: 'error', error: 'dataJson 不是 JSON' })
          return
        }
        const to = String(msg.to || '').trim()
        const payload = { from: peerId, to, data, dataJson }
        if (to === '*' || to === '') {
          broadcast('message', payload, peerId)
          return
        }
        const dest = peers.get(to)
        if (!dest) {
          sendJson(ws, { v: 1, type: 'error', error: '对端不在' })
          return
        }
        sendJson(dest.ws, { v: 1, type: 'event', event: 'message', payload, appId })
        return
      }
      if (msg.type === 'leave') {
        dropPeer(peerId, 'peerLeft')
        peerId = ''
        return
      }
      if (msg.type === 'closeRoom') {
        if (peerId !== hostPeerId) {
          sendJson(ws, { v: 1, type: 'error', error: '只有房主能关房' })
          return
        }
        closeRoom()
      }
    })
    ws.on('close', () => {
      if (peerId && peers.has(peerId)) dropPeer(peerId, 'peerLeft')
    })
  })

  const joinPayload = {
    v: 1,
    host: joinHost,
    port,
    roomId,
    appId,
    token,
  }

  return {
    roomId,
    roomCode,
    joinPayload,
    joinText: encodeJoinText(joinPayload),
    port,
    close: closeRoom,
  }
}
