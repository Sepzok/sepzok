/**
 * Sepzok platform example: CloudBase weixin desk (店招)
 * Source of truth for Agent tool read_platform_example id=weixin-desk-cloud
 * Sandboxed fetch to Sepzok cloud (Origin: null is allowed on /v1/weixin-desk/*).
 *
 * Owner console lives in the light app; guests open the cloud HTML page
 * /v1/weixin-desk/g/:slug in a browser (no Sepzok install).
 * The shop library lives on a claimed peer. The online root is sepzok.cloud.getApiBase().
 * Official cloud returns shop_selfhost_only — use that peer, no URL field.
 * API root comes from sepzok.cloud.getApiBase() — never a typed URL.
 * Do not hardcode cloud keys. Owner token stays in localStorage.
 * Payment is 转账或到店付 — this API 不代收.
 */

function deskApiBase() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || typeof sepzok.cloud.getApiBase !== 'function') {
    throw new Error('当前环境无 sepzok.cloud（须随造宿主）')
  }
  var base = String(sepzok.cloud.getApiBase() || '').replace(/\/$/, '')
  if (!base) throw new Error('现在连不上线上服务，请先在设置里登录')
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
      throw new Error('店招在已认领的 peer 上，请先登录线上服务')
    }
    throw new Error(data.message || data.error || 'weixin-desk 失败')
  }
  return data
}

async function openDesk(name) {
  return deskRequest('/v1/weixin-desk/shops', {
    method: 'POST',
    body: { name: name || '未命名店招' },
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
    throw new Error('当前环境无 sepzok.share.send，请复制链接发出去')
  }
  return sepzok.share.send({ title: title || '店招', url: guestUrl, text: '打开就能留言' })
}

void openDesk
void saveDeskItems
void shareGuestUrl
