/**
 * Sepzok platform example: CloudBase weixin desk (shop sign)
 * Source of truth for Agent tool read_platform_example id=weixin-desk-cloud
 * Sandboxed fetch to Sepzok cloud (Origin: null is allowed on /v1/weixin-desk/*).
 *
 * Owner console lives in the light app; guests open the cloud HTML page
 * /v1/weixin-desk/g/:slug in a browser (no Sepzok install).
 * The shop library lives on a claimed peer. The online root is sepzok.cloud.getApiBase().
 * Official cloud returns shop_selfhost_only — use that peer, no URL field.
 * API root comes from sepzok.cloud.getApiBase() — never a typed URL.
 * Do not hardcode cloud keys. Owner token stays in localStorage.
 * Payment is transfer or pay-in-store — this API does not collect funds.
 */

function deskApiBase() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || typeof sepzok.cloud.getApiBase !== 'function') {
    throw new Error('sepzok.cloud is not available here (needs the Sepzok host)')
  }
  var base = String(sepzok.cloud.getApiBase() || '').replace(/\/$/, '')
  if (!base) throw new Error('Cannot reach the online service. Sign in in Settings first.')
  return base
}

async function deskRequest(path, opts) {
  var o = opts || {}
  var headers = { 'Content-Type': 'application/json' }
  if (o.token) headers.Authorization = 'Bearer ' + o.token
  var res = await fetch(deskApiBase() + path, {
    method: o.method || 'GET',
    headers: headers,
    body: o.body ? JSON.stringify(o.body) : undefined,
  })
  var data = await res.json()
  if (!res.ok) {
    if (data.code === 'shop_selfhost_only' || data.error === 'shop_selfhost_only') {
      throw new Error('The shop lives on a claimed peer. Sign in to the online service first.')
    }
    throw new Error(data.message || data.error || 'weixin-desk failed')
  }
  return data
}

async function openDesk(name) {
  return deskRequest('/v1/weixin-desk/shops', {
    method: 'POST',
    body: { name: name || 'Untitled shop sign' },
  })
}

async function saveDeskItems(ownerToken, items) {
  return deskRequest('/v1/weixin-desk/owner/shop', {
    method: 'PUT',
    token: ownerToken,
    body: { items: items || [] },
  })
}

async function shareGuestUrl(guestUrl, title) {
  if (typeof sepzok === 'undefined' || !sepzok.share || !sepzok.share.send) {
    throw new Error('sepzok.share.send is not available here; copy the link and send it')
  }
  return sepzok.share.send({ title: title || 'Shop sign', url: guestUrl, text: 'Open to leave a note' })
}

void openDesk
void saveDeskItems
void shareGuestUrl
