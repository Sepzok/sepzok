/**
 * Sepzok platform example: declarative room on a peer app
 * Source of truth for Agent tool read_platform_example id=peer-fn-room
 *
 * Room join/post lives in the light app on the claimed peer (in-memory + localStorage).
 * Replaces treating host `/v1/fn` as a generic platform supplier.
 */

var ROOM_PREFIX = 'peer-room:v1:'

function roomKey(id) {
  return ROOM_PREFIX + String(id || '').trim()
}

function createRoom(label) {
  var id = 'r_' + Math.random().toString(36).slice(2, 10)
  var row = { id: id, label: String(label || 'Room').slice(0, 40), posts: [] }
  localStorage.setItem(roomKey(id), JSON.stringify(row))
  return row
}

function joinRoom(id) {
  var raw = localStorage.getItem(roomKey(id))
  if (!raw) throw new Error('Room not found')
  return JSON.parse(raw)
}

function postRoom(id, text) {
  var row = joinRoom(id)
  var body = String(text || '').trim().slice(0, 500)
  if (!body) throw new Error('Message cannot be empty')
  row.posts.push({ at: Date.now(), text: body })
  localStorage.setItem(roomKey(id), JSON.stringify(row))
  return row
}
