/**
 * Sepzok platform example: cloud todo store on a claimed peer
 * Source of truth for Agent tool read_platform_example id=cloud-todo-store
 *
 * Publish kind=rpc on a signed-in claimed peer; KV key `todos`.
 * Share sepzok-cloud-todo:v1:{fnId,label} — no API root in the share string.
 * ownerInvoke:false so peer clients can read/write the same KV.
 */

function hasCloudFn() {
  return typeof sepzok !== 'undefined' && sepzok.cloud && sepzok.cloud.fn
}

async function pickClaimedPeer() {
  if (!hasCloudFn()) throw new Error('当前环境无 sepzok.cloud.fn')
  var rows = await sepzok.cloud.fn.listBackends()
  var signed = (rows || []).filter(function (r) {
    return r && r.signedIn && r.kind !== 'official'
  })
  if (!signed.length) throw new Error('请先认领一台常开的随造，应用库在那台设备上')
  return signed[0]
}

async function publishTodoStore(backendId) {
  return sepzok.cloud.fn.publish({
    name: '待办库',
    kind: 'rpc',
    appId: 'pocket.cloud-todo-store',
    backendId: backendId,
    ownerInvoke: false,
  })
}

async function saveTodos(fnId, backendId, list) {
  return sepzok.cloud.fn.invoke({
    fnId: fnId,
    backendId: backendId,
    kvPut: { key: 'todos', value: list },
  })
}

function encodeTodoShare(fnId, label) {
  return (
    'sepzok-cloud-todo:v1:' +
    JSON.stringify({
      sepzokCloudTodo: 'v1',
      fnId: fnId,
      label: label || '待办库',
    })
  )
}

void pickClaimedPeer
void publishTodoStore
void saveTodos
void encodeTodoShare
