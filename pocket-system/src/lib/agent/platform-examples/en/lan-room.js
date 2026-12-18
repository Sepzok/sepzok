/**
 * Sepzok platform example: sepzok.lan room multiplayer
 * Source of truth for Agent tool read_platform_example id=lan-room
 * Runtime bridge: src/lib/runtime.ts (same sepzok.lan; host picks the transport)
 *
 * Host-relayed LAN room: createRoom → show joinText/QR → peer joinRoom → send/on message.
 * Cross-device join needs joinText or joinPayload (short roomCode alone is not enough).
 * First call isAvailable(). Installed apps: same Wi‑Fi. Local npm run dev: Vite relay.
 * Do not fake online when isAvailable() is false. Installed app ↔ browser is not promised.
 */
function hasSepzokLan() {
  return typeof sepzok !== 'undefined' && sepzok.lan
}

async function ensureLanAvailable() {
  if (!hasSepzokLan()) {
    throw new Error('sepzok.lan is not available here')
  }
  var ok = await sepzok.lan.isAvailable()
  if (!ok) {
    throw new Error('LAN play is not available')
  }
}

/** Host: create room and return joinText for the other device to paste. */
async function hostCreateRoom() {
  await ensureLanAvailable()
  sepzok.lan.on('peerJoined', function (peer) {
    console.log('peer joined', peer)
  })
  sepzok.lan.on('message', function (msg) {
    console.log('from', msg.from, msg.data)
  })
  sepzok.lan.on('peerLeft', function (info) {
    console.log('peer left', info && info.peerId)
  })
  sepzok.lan.on('roomClosed', function () {
    console.log('room closed')
  })
  var room = await sepzok.lan.createRoom({ maxPeers: 4 })
  // Show room.roomCode for humans; copy room.joinText for the guest device.
  return room
}

/** Guest: paste joinText (or pass joinPayload from QR). */
async function guestJoinRoom(joinText) {
  await ensureLanAvailable()
  sepzok.lan.on('message', function (msg) {
    console.log('from', msg.from, msg.data)
  })
  return sepzok.lan.joinRoom({ joinText: joinText })
}

async function broadcastState(state) {
  if (!hasSepzokLan()) throw new Error('sepzok.lan is not available here')
  // data must be JSON-serializable; ~64KB UTF-8 max
  return sepzok.lan.send('*', state)
}

// Example wiring:
// document.getElementById('create').onclick = function () {
//   hostCreateRoom().then(function (r) {
//     prompt('Copy for the other device', r.joinText)
//   }).catch(function (e) { alert(String(e.message || e)) })
// }
// document.getElementById('join').onclick = function () {
//   var t = prompt('Paste joinText')
//   if (t) guestJoinRoom(t).catch(function (e) { alert(String(e.message || e)) })
// }
