/**
 * Sepzok platform example: CloudBase Kouxin (weixin-chat)
 * Source of truth for Agent tool read_platform_example id=weixin-chat-cloud
 * Sandboxed fetch to Sepzok cloud (Origin: null is allowed on /v1/weixin-chat/*).
 *
 * Light app is the full client (chat list + bubbles). Guests open
 * /v1/weixin-chat/g/:inviteCode in a browser (no Sepzok install).
 * API root comes from sepzok.cloud.getApiBase() — never a typed URL.
 * User token stays in localStorage.
 * Computer-assistant rooms: POST /v1/weixin-chat/rooms with openclawQrcode
 * (scan via sepzok.media.scanQr) or reuse sepzok.connections kind=openclaw
 * (openclawQrcode / openclawUserToken). Invite still uses the same room link.
 * Standalone desktop session keeps /v1/openclaw-weixin/* unchanged.
 * Shopfront inbox is weixin-desk — do not mix the two APIs.
 */

function chatApiBase() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || typeof sepzok.cloud.getApiBase !== 'function') {
    throw new Error('sepzok.cloud is not available here (needs the Sepzok host)')
  }
  var base = String(sepzok.cloud.getApiBase() || '').replace(/\/$/, '')
  if (!base) throw new Error('Cannot reach the online service. Sign in in Settings first.')
  return base
}

var holdReadyUntil = 0
async function waitHoldIfNeeded(base) {
  if (Date.now() < holdReadyUntil) return
  var scale = false
  try {
    var cfgRes = await fetch(base + '/v1/auth/public-config')
    var cfg = await cfgRes.json()
    scale = !!(cfg && cfg.cloudRunScaleToZero === true)
  } catch (e) {
    scale = false
  }
  if (!scale) {
    holdReadyUntil = Date.now() + 8 * 60 * 1000
    return
  }
  var i
  for (i = 0; i < 4; i++) {
    try {
      var res = await fetch(base + '/v1/llm/ready')
      var text = await res.text()
      if (
        res.status !== 502 &&
        res.status !== 503 &&
        res.status !== 504 &&
        text.indexOf('503 Service Temporarily Unavailable') === -1
      ) {
        holdReadyUntil = Date.now() + 8 * 60 * 1000
        return
      }
    } catch (e) {}
  }
  throw new Error('weixin-chat failed')
}

async function chatRequest(path, opts) {
  var o = opts || {}
  var base = chatApiBase()
  await waitHoldIfNeeded(base)
  var headers = { 'Content-Type': 'application/json' }
  if (o.token) headers.Authorization = 'Bearer ' + o.token
  var res = await fetch(base + path, {
    method: o.method || 'GET',
    headers: headers,
    body: o.body ? JSON.stringify(o.body) : undefined,
  })
  var data = await res.json()
  if (!res.ok) throw new Error(data.message || data.error || 'weixin-chat failed')
  return data
}

async function createChatProfile(nickname) {
  return chatRequest('/v1/weixin-chat/profiles', {
    method: 'POST',
    body: { nickname: nickname || 'Guest' },
  })
}

async function openChatRoom(userToken, title) {
  return chatRequest('/v1/weixin-chat/rooms', {
    method: 'POST',
    token: userToken,
    body: title ? { title: title } : {},
  })
}

async function openOpenclawRoom(userToken, qrcode, title) {
  return chatRequest('/v1/weixin-chat/rooms', {
    method: 'POST',
    token: userToken,
    body: { title: title || 'Desktop assistant', openclawQrcode: qrcode },
  })
}

async function reusePairedOpenclawRoom(userToken, title) {
  if (typeof sepzok === 'undefined' || !sepzok.connections) return null
  var listed = await sepzok.connections.list({ kind: 'openclaw' })
  var item = listed && listed.items && listed.items[0]
  if (!item) return null
  // Host asks when this app did not publish the row. A refusal rejects.
  var row = await sepzok.connections.get(item.id)
  var payload = (row && row.payload) || {}
  var body = { title: title || 'Desktop assistant' }
  if (payload.qrcode) body.openclawQrcode = payload.qrcode
  else if (payload.userToken) body.openclawUserToken = payload.userToken
  else return null
  return chatRequest('/v1/weixin-chat/rooms', {
    method: 'POST',
    token: userToken,
    body: body,
  })
}

async function joinChatRoom(userToken, inviteCode) {
  return chatRequest('/v1/weixin-chat/rooms/join', {
    method: 'POST',
    token: userToken,
    body: { inviteCode: inviteCode },
  })
}

async function sendChatLine(userToken, roomId, text) {
  return chatRequest('/v1/weixin-chat/rooms/' + encodeURIComponent(roomId) + '/messages', {
    method: 'POST',
    token: userToken,
    body: { text: text },
  })
}

async function shareInviteUrl(inviteUrl, title) {
  if (typeof sepzok === 'undefined' || !sepzok.share || !sepzok.share.send) {
    throw new Error('sepzok.share.send is not available here; copy the link and send it')
  }
  return sepzok.share.send({
    title: title || 'Kouxin',
    url: inviteUrl,
    text: 'Open to join this Kouxin',
  })
}

void createChatProfile
void openChatRoom
void openOpenclawRoom
void reusePairedOpenclawRoom
void joinChatRoom
void sendChatLine
void shareInviteUrl
