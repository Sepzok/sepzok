/**
 * Sepzok platform example: sepzok.connections shared pairing vault
 * Source of truth for Agent tool read_platform_example id=connections-reuse
 * Runtime bridge: src/lib/runtime/connectionsBridge.ts (injected when the app calls sepzok.connections)
 *
 * After a light app pairs (computer-chat scan, later other kinds), publish once.
 * The host records which app published the row. That app’s get() returns the payload.
 * Another app’s get() asks the user first; a refusal rejects. list() stays public.
 * The app cannot name the publisher. Missing bridge → hide reuse.
 * Kind is a lowercase slug (openclaw).
 */

function hasConnections() {
  return typeof sepzok !== 'undefined' && sepzok.connections
}

async function publishOpenclawPair(session) {
  if (!hasConnections()) throw new Error('sepzok.connections is not available here')
  return sepzok.connections.publish({
    kind: 'openclaw',
    id: 'openclaw',
    label: 'Desktop assistant',
    payload: {
      qrcode: session.qrcode || '',
      apiBase: session.apiBase || '',
      userToken: session.userToken || '',
    },
  })
}

async function reuseOpenclawPair() {
  if (!hasConnections()) return null
  var listed = await sepzok.connections.list({ kind: 'openclaw' })
  var item = listed && listed.items && listed.items[0]
  if (!item) return null
  var row = await sepzok.connections.get(item.id)
  return row && row.payload ? row.payload : null
}

async function openRoomFromPairedOpenclaw(userToken, payload) {
  var body = { title: 'Desktop assistant' }
  if (payload.qrcode) body.openclawQrcode = payload.qrcode
  else if (payload.userToken) body.openclawUserToken = payload.userToken
  else throw new Error('No reusable connection yet')
  var res = await fetch(String(sepzok.cloud.getApiBase()).replace(/\/$/, '') + '/v1/weixin-chat/rooms', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + userToken,
    },
    body: JSON.stringify(body),
  })
  var data = await res.json()
  if (!res.ok) throw new Error(data.message || data.error || 'Could not reach the desktop assistant')
  return data
}

void publishOpenclawPair
void reuseOpenclawPair
void openRoomFromPairedOpenclaw
