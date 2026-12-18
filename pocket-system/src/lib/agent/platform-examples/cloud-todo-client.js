/**
 * Sepzok platform example: cloud todo client on a claimed peer
 * Source of truth for Agent tool read_platform_example id=cloud-todo-client
 *
 * Parse sepzok-cloud-todo:v1 share (fnId only). The library is on a claimed
 * peer — never ask for an API URL. Read/write KV via sepzok.cloud.fn.
 */

var SHARE_PREFIX = 'sepzok-cloud-todo:v1:'

function parseTodoShare(raw) {
  var text = String(raw || '').trim()
  var jsonText = text
  if (text.indexOf(SHARE_PREFIX) === 0) jsonText = text.slice(SHARE_PREFIX.length)
  else if (text.charAt(0) !== '{') throw new Error('看不出这是待办库分享文本')
  var o = JSON.parse(jsonText)
  if (o.sepzokCloudTodo !== 'v1') throw new Error('分享文本版本不对')
  var fnId = String(o.fnId || '').trim()
  if (!/^fn_[A-Za-z0-9_-]{8,40}$/.test(fnId)) throw new Error('分享文本里没有有效的函数 id')
  return { fnId: fnId, label: typeof o.label === 'string' ? o.label : '' }
}

async function pickClaimedPeer() {
  if (typeof sepzok === 'undefined' || !sepzok.cloud || !sepzok.cloud.fn) {
    throw new Error('当前环境无 sepzok.cloud.fn')
  }
  if (!sepzok.cloud.getApiBase()) {
    throw new Error('请先登录线上服务')
  }
  var rows = await sepzok.cloud.fn.listBackends()
  var signed = (rows || []).filter(function (r) {
    return r && r.signedIn && r.kind !== 'official'
  })
  if (!signed.length) throw new Error('请先认领一台常开的随造，应用库在那台设备上')
  return signed[0]
}

async function loadTodos(fnId, backendId) {
  var out = await sepzok.cloud.fn.invoke({
    fnId: fnId,
    backendId: backendId,
    kvGet: 'todos',
  })
  var kv = out && out.result && out.result.kv
  if (Array.isArray(kv)) {
    var hit = kv.find(function (row) { return row && row.key === 'todos' })
    return Array.isArray(hit && hit.value) ? hit.value : []
  }
  return Array.isArray(kv && kv.value) ? kv.value : []
}

void parseTodoShare
void pickClaimedPeer
void loadTodos
