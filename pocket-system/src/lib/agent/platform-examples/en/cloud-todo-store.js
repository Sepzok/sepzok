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
  if (!hasCloudFn()) throw new Error('sepzok.cloud.fn is not available here')
  var rows = await sepzok.cloud.fn.listBackends()
  var signed = (rows || []).filter(function (r) {
    return r && r.signedIn && r.kind !== 'official'
  })
  if (!signed.length) throw new Error('Claim an always-on Sepzok first. The app library lives on that device.')
  return signed[0]
}

async function publishTodoStore(backendId) {
  return sepzok.cloud.fn.publish({
    name: 'Todo store',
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
      label: label || 'Todo store',
    })
  )
}

void pickClaimedPeer
void publishTodoStore
void saveTodos
void encodeTodoShare
