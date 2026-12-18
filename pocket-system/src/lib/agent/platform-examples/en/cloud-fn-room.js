/**
 * Sepzok platform example: declarative cloud function (poll room)
 * Source of truth for Agent tool read_platform_example id=cloud-fn-room
 * Runtime: RunnerFrame sepzok.cloud.fn (createRoom / joinRoom / send / poll).
 *
 * Long comms use poll, not WebSocket. Invite code only — no guest HTML
 * this wave. Do not ask the user to paste a cloud API URL.
 */

function hasCloudFn() {
  return typeof sepzok !== 'undefined' && sepzok.cloud && sepzok.cloud.fn
}

function requireCloudFn() {
  if (!hasCloudFn()) {
    throw new Error('sepzok.cloud.fn is not available here (needs the Sepzok host run page)')
  }
}

async function openMatchRoom(fnId, backendId, title) {
  requireCloudFn()
  return sepzok.cloud.fn.createRoom({
    fnId: fnId,
    backendId: backendId,
    title: title || 'A match',
  })
}

async function joinMatchRoom(fnId, backendId, inviteCode) {
  requireCloudFn()
  return sepzok.cloud.fn.joinRoom({
    fnId: fnId,
    backendId: backendId,
    inviteCode: inviteCode,
  })
}

async function sendLine(fnId, backendId, roomId, text) {
  requireCloudFn()
  return sepzok.cloud.fn.send({
    fnId: fnId,
    backendId: backendId,
    roomId: roomId,
    text: text,
  })
}

async function pollLines(fnId, backendId, roomId, since) {
  requireCloudFn()
  return sepzok.cloud.fn.poll({
    fnId: fnId,
    backendId: backendId,
    roomId: roomId,
    since: since || '',
  })
}

void openMatchRoom
void joinMatchRoom
void sendLine
void pollLines
