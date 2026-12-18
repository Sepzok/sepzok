/**
 * Dev-only nearby pick host: same hello/welcome/catalog/pick/file as PackageTransferCore.
 * Uses Node http upgrade — no extra WebSocket package.
 */
import { createHash, randomBytes } from 'node:crypto'
import http from 'node:http'
import { networkInterfaces } from 'node:os'

export const PICK_KIND = 'pick'
const JOIN_PREFIX = 'sepzok-transfer:v1:'
const CHUNK = 64 * 1024 - 1
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

const SKIP_IFACE = /^(utun|awdl|llw|bridge|vmenet|ap|lo)/i

/** Higher is better. 0 = skip. Exported for tests. */
export function scoreLanIpv4(address, ifaceName = '') {
  const addr = String(address || '')
  if (!addr || addr.startsWith('127.') || addr.startsWith('169.254.')) return 0
  if (SKIP_IFACE.test(String(ifaceName))) return 0
  if (addr.startsWith('192.168.')) return 3
  if (addr.startsWith('10.')) return 2
  const m = addr.match(/^172\.(\d+)\./)
  if (m) {
    const n = Number(m[1])
    if (n >= 16 && n <= 31) return 1
  }
  return 0
}

export function pickLanIpv4(nics) {
  let best = null
  let bestScore = 0
  for (const [name, addrs] of Object.entries(nics || {})) {
    for (const row of addrs || []) {
      const family = row.family === 4 || row.family === 'IPv4'
      if (!family || row.internal || !row.address) continue
      const score = scoreLanIpv4(row.address, name)
      if (score > bestScore) {
        best = row.address
        bestScore = score
      }
    }
  }
  return best
}

export function detectLanIpv4() {
  return pickLanIpv4(networkInterfaces())
}

export function encodeJoinText(payload) {
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `${JOIN_PREFIX}${b64}`
}

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex')
}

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

function wrapSocket(socket, head = Buffer.alloc(0)) {
  const messageListeners = []
  const closeListeners = []
  let buf = Buffer.isBuffer(head) && head.length ? Buffer.from(head) : Buffer.alloc(0)
  let open = true

  const pump = () => {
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
        markClosed()
        try {
          socket.end()
        } catch {
          /* ignore */
        }
        return
      }
      if (opcode === 0x9) {
        socket.write(encodeFrame(payload, 0xa))
        continue
      }
      if (opcode === 0x1 || opcode === 0x2) {
        const isBinary = opcode === 0x2
        for (const fn of messageListeners) fn(payload, isBinary)
      }
    }
  }

  const markClosed = () => {
    if (!open) return
    open = false
    for (const fn of closeListeners) {
      try {
        fn()
      } catch {
        /* ignore */
      }
    }
  }

  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk])
    pump()
  })
  socket.on('close', () => {
    markClosed()
  })
  socket.on('error', () => {
    markClosed()
  })
  if (buf.length) pump()

  return {
    get readyState() {
      return open ? 1 : 3
    },
    send(data) {
      if (!open) return
      const binary = Buffer.isBuffer(data)
      socket.write(encodeFrame(data, binary ? 0x2 : 0x1))
    },
    on(event, fn) {
      if (event === 'message') messageListeners.push(fn)
      if (event === 'close') closeListeners.push(fn)
    },
    close() {
      if (!open) return
      try {
        socket.write(encodeFrame(Buffer.alloc(0), 0x8))
      } catch {
        /* ignore */
      }
      markClosed()
      try {
        socket.end()
      } catch {
        /* ignore */
      }
    },
  }
}

function rejectUpgrade(socket, status = 503) {
  try {
    socket.write(
      `HTTP/1.1 ${status} Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
    )
  } catch {
    /* ignore */
  }
  try {
    socket.end()
  } catch {
    /* ignore */
  }
}

function sendJson(ws, obj) {
  ws.send(JSON.stringify(obj))
}

function sendFileBytes(ws, fileName, bytes, mime = 'application/json') {
  const digest = sha256Hex(bytes)
  sendJson(ws, {
    type: 'file',
    fileName,
    totalBytes: bytes.length,
    sha256: digest,
    mime,
  })
  for (let i = 0; i < bytes.length; i += CHUNK) {
    ws.send(bytes.subarray(i, i + CHUNK))
  }
  sendJson(ws, { type: 'fileDone' })
  return digest
}

function sendPackageBytes(ws, fileName, bytes) {
  const digest = sendFileBytes(ws, fileName, bytes, 'application/json')
  sendJson(ws, { type: 'done' })
  return digest
}

async function listenZero(shouldAccept, onPeer) {
  const server = http.createServer((_req, res) => {
    res.statusCode = 404
    res.end()
  })
  server.on('upgrade', (req, socket, head) => {
    if (!shouldAccept()) {
      rejectUpgrade(socket, 503)
      return
    }
    const key = req.headers['sec-websocket-key']
    if (!key) {
      rejectUpgrade(socket, 400)
      return
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`,
    )
    onPeer(wrapSocket(socket, head))
  })
  const closed = new Promise((resolve) => {
    server.on('close', () => resolve())
  })
  const port = await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '0.0.0.0', () => {
      const addr = server.address()
      resolve(typeof addr === 'object' && addr ? addr.port : 0)
    })
  })
  return { server, port, closed }
}

/** True when a live peer still holds the one-shot slot. */
function peerOpen(peer) {
  return Boolean(peer && peer.readyState === 1)
}

/**
 * @param {{ apps: { id: string, name: string, version?: string }[] }} input
 */
export async function startNearbyPickHost(input) {
  const apps = Array.isArray(input.apps) ? input.apps : []
  if (!apps.length) {
    throw new Error('没有可选取的应用')
  }
  const lanIp = detectLanIpv4()
  if (!lanIp) {
    throw new Error('无法获取局域网 IPv4，请确认已连接 Wi‑Fi')
  }
  const transferId = randomBytes(10).toString('hex')
  const token = randomBytes(16).toString('hex')

  /** @type {{ pickedId: string | null, fulfilled: boolean, closed: boolean, joined: boolean }} */
  const state = { pickedId: null, fulfilled: false, closed: false, joined: false }
  /** @type {ReturnType<typeof wrapSocket> | null} */
  let peer = null
  /** @type {(id: string) => void} */
  let onPicked = () => {}

  const { server, port, closed } = await listenZero(
    () => !state.closed && !state.fulfilled && !peerOpen(peer),
    (ws) => {
      peer = ws
      ws.on('close', () => {
        if (peer === ws) peer = null
      })
      ws.on('message', (data, isBinary) => {
        if (isBinary) return
        let msg
        try {
          msg = JSON.parse(String(data))
        } catch {
          return
        }
        if (msg.type === 'hello') {
          if (msg.transferId !== transferId || msg.token !== token) {
            sendJson(ws, { type: 'error', message: '鉴权失败' })
            ws.close()
            return
          }
          state.joined = true
          sendJson(ws, { type: 'welcome', transferId })
          sendJson(ws, { type: 'catalog', apps })
          return
        }
        if (msg.type === 'pick' && typeof msg.id === 'string' && msg.id.trim()) {
          state.pickedId = msg.id.trim()
          onPicked(state.pickedId)
        }
      })
    },
  )
  const joinPayload = {
    v: 1,
    host: lanIp,
    port,
    transferId,
    token,
    fileName: 'pick.json',
    totalBytes: 0,
    sha256: '',
    kind: PICK_KIND,
  }
  const joinText = encodeJoinText(joinPayload)

  return {
    joinText,
    joinPayload,
    transferId,
    kind: PICK_KIND,
    getJoined: () => state.joined,
    getSent: () => state.fulfilled,
    getPickedId: () => state.pickedId,
    whenPicked: () =>
      new Promise((resolve, reject) => {
        if (state.pickedId) {
          resolve(state.pickedId)
          return
        }
        if (state.closed) {
          reject(new Error('传包已取消'))
          return
        }
        onPicked = resolve
      }),
    fulfill(packageText, fileName = 'app.sepzok.json') {
      if (!peer || peer.readyState !== 1) {
        throw new Error('对方还没加入')
      }
      const id = state.pickedId
      if (!id) throw new Error('对方还没选取应用')
      const bytes = Buffer.from(String(packageText), 'utf8')
      const name = String(fileName || `${id}.sepzok.json`)
      const digest = sendPackageBytes(peer, name, bytes)
      state.fulfilled = true
      return { sha256: digest, totalBytes: bytes.length, fileName: name }
    },
    cancel() {
      state.closed = true
      try {
        peer?.close()
      } catch {
        /* ignore */
      }
      server.close()
    },
    closed,
  }
}

/**
 * Direct send: after hello, push the package. Never a catalog/pick session.
 * @param {{ fileName: string, packageText: string }} input
 */
export async function startNearbySendHost(input) {
  const packageText = String(input.packageText || '')
  if (!packageText) throw new Error('缺少 packageText')
  const bytes = Buffer.from(packageText, 'utf8')
  const fileName = String(input.fileName || 'app.sepzok.json').trim() || 'app.sepzok.json'
  const lanIp = detectLanIpv4()
  if (!lanIp) {
    throw new Error('无法获取局域网 IPv4，请确认已连接 Wi‑Fi')
  }
  const transferId = randomBytes(10).toString('hex')
  const token = randomBytes(16).toString('hex')
  const sha256 = sha256Hex(bytes)
  const state = { joined: false, sent: false, closed: false }
  /** @type {ReturnType<typeof wrapSocket> | null} */
  let peer = null

  const { server, port, closed } = await listenZero(
    () => !state.closed && !state.sent && !peerOpen(peer),
    (ws) => {
      peer = ws
      ws.on('close', () => {
        if (peer === ws) peer = null
      })
      ws.on('message', (data, isBinary) => {
        if (isBinary) return
        let msg
        try {
          msg = JSON.parse(String(data))
        } catch {
          return
        }
        if (msg.type !== 'hello') return
        if (msg.transferId !== transferId || msg.token !== token) {
          sendJson(ws, { type: 'error', message: '鉴权失败' })
          ws.close()
          return
        }
        state.joined = true
        sendJson(ws, { type: 'welcome', transferId })
        sendPackageBytes(ws, fileName, bytes)
        state.sent = true
      })
    },
  )
  const joinPayload = {
    v: 1,
    host: lanIp,
    port,
    transferId,
    token,
    fileName,
    totalBytes: bytes.length,
    sha256,
    kind: 'pocket-app',
  }
  return {
    kind: 'pocket-app',
    joinText: encodeJoinText(joinPayload),
    joinPayload,
    transferId,
    getJoined: () => state.joined,
    getSent: () => state.sent,
    getPickedId: () => null,
    cancel() {
      state.closed = true
      try {
        peer?.close()
      } catch {
        /* ignore */
      }
      server.close()
    },
    closed,
  }
}

/**
 * Direct file send: after hello, push file bytes. Never a catalog/pick session.
 * @param {{ items: { fileName: string, mime?: string, bytes: Buffer }[] }} input
 */
export async function startNearbySendFilesHost(input) {
  const items = Array.isArray(input.items) ? input.items : []
  if (!items.length) throw new Error('缺少文件')
  const files = items.map((row, i) => {
    const bytes = Buffer.isBuffer(row.bytes) ? row.bytes : Buffer.from(row.bytes || [])
    if (!bytes.length) throw new Error(`文件 ${i} 为空`)
    return {
      fileName: String(row.fileName || `file-${i + 1}`).trim() || `file-${i + 1}`,
      mime: String(row.mime || 'application/octet-stream'),
      bytes,
    }
  })
  const lanIp = detectLanIpv4()
  if (!lanIp) {
    throw new Error('无法获取局域网 IPv4，请确认已连接 Wi‑Fi')
  }
  const transferId = randomBytes(10).toString('hex')
  const token = randomBytes(16).toString('hex')
  const totalBytes = files.reduce((sum, row) => sum + row.bytes.length, 0)
  const first = files[0]
  const state = { joined: false, sent: false, closed: false }
  /** @type {ReturnType<typeof wrapSocket> | null} */
  let peer = null

  const { server, port, closed } = await listenZero(
    () => !state.closed && !state.sent && !peerOpen(peer),
    (ws) => {
      peer = ws
      ws.on('close', () => {
        if (peer === ws) peer = null
      })
      ws.on('message', (data, isBinary) => {
        if (isBinary) return
        let msg
        try {
          msg = JSON.parse(String(data))
        } catch {
          return
        }
        if (msg.type !== 'hello') return
        if (msg.transferId !== transferId || msg.token !== token) {
          sendJson(ws, { type: 'error', message: '鉴权失败' })
          ws.close()
          return
        }
        state.joined = true
        sendJson(ws, { type: 'welcome', transferId })
        for (const file of files) {
          sendFileBytes(ws, file.fileName, file.bytes, file.mime)
        }
        sendJson(ws, { type: 'done' })
        state.sent = true
      })
    },
  )
  const joinPayload = {
    v: 1,
    host: lanIp,
    port,
    transferId,
    token,
    fileName: first.fileName,
    totalBytes,
    sha256: '',
    kind: 'file',
    items: files.map((row) => ({
      fileName: row.fileName,
      mime: row.mime,
      size: row.bytes.length,
    })),
  }
  return {
    kind: 'file',
    joinText: encodeJoinText(joinPayload),
    joinPayload,
    transferId,
    getJoined: () => state.joined,
    getSent: () => state.sent,
    getPickedId: () => null,
    cancel() {
      state.closed = true
      try {
        peer?.close()
      } catch {
        /* ignore */
      }
      server.close()
    },
    closed,
  }
}
