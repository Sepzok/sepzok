/**
 * Sepzok platform example: declarative cloud function (short RPC)
 * Source of truth for Agent tool read_platform_example id=cloud-fn-rpc
 * Runtime: RunnerFrame sepzok.cloud.fn → host routes by backendId.
 *
 * Publish via sepzok.cloud.fn.publish (runtime API, not a Studio tool).
 * Server runs the official rpc handler only — no user JS, no typed cloud API URL.
 * Missing login → tell the user to sign in that backend in Settings.
 */

function hasCloudFn() {
  return typeof sepzok !== 'undefined' && sepzok.cloud && sepzok.cloud.fn
}

function requireCloudFn() {
  if (!hasCloudFn()) {
    throw new Error('当前环境无 sepzok.cloud.fn（须随造宿主运行页）')
  }
}

/** fnId + backendId come from sepzok.cloud.fn.publish / list / listBackends. */
async function invokeFn(fnId, backendId, payload) {
  requireCloudFn()
  return sepzok.cloud.fn.invoke({
    fnId: fnId,
    backendId: backendId,
    payload: payload,
  })
}

async function kvPut(fnId, backendId, key, value) {
  requireCloudFn()
  return sepzok.cloud.fn.invoke({
    fnId: fnId,
    backendId: backendId,
    kvPut: { key: key, value: value },
  })
}

// Example:
// invokeFn('fn_xxx', 'cloud-official', { ping: 1 }).catch(function (e) {
//   show(String(e.message || e))
// })

void kvPut
