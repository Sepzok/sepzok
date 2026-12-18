/**
 * Sepzok platform example: sepzok.ports emit / request / subscribe
 * Source of truth for Agent tool read_platform_example id=ports-emit
 * Runtime bridge: src/lib/runtime.ts
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     packageKey: 'notes.inbox',
 *     packageVersion: '1.0.0',
 *     ports: [
 *       { id: 'material.ready', direction: 'output', payloadType: 'data', mimeType: 'application/vnd.pocket.material+json' },
 *       { id: 'fromMaterial', direction: 'input', payloadType: 'data', mimeType: 'application/vnd.pocket.material+json', handler: 'ports/fromMaterial.js' },
 *     ],
 *   })
 *   write_file ports/fromMaterial.js — classic handlePort(payload) { return resultPayload }
 *
 * Host mailbox + request. No iframe-to-iframe calls. 调用成功后不要打开对方。
 * Push: emit(portId, payload, { preferredPackageKey? })
 *   默认只入队；宿主出「查看」。不要传 open:true，不要自己打开对方。
 *   多个接收方须 preferredPackageKey。
 * RPC: request({ packageKey, portId, payload }) 跑对方 handler 或已打开的 handle。
 * Pull: publish(portId, payload) 写本应用输出口快照；pull / subscribe({ packageKey, portId }, cb)。
 *   须场景 wire 接到本应用，或本应用已授权 pkg:{packageKey}。未发布 pull 返回 null。
 * Input: getPending() then ack(id)。收件箱 FIFO，最多 8 条。
 * OS share can target input with from:'os-share' (sharePayload).
 */

function hasPorts() {
  return typeof sepzok !== 'undefined' && sepzok.ports
}

function handlePort(payload) {
  return payload
}

async function emitMaterialReady(item) {
  if (!hasPorts()) {
    throw new Error('当前环境无 sepzok.ports（须在已注入 ports 桥的宿主中运行）')
  }
  return sepzok.ports.emit(
    'material.ready',
    {
      type: 'data',
      mimeType: 'application/vnd.pocket.material+json',
      json: {
        title: item.title || '未命名资料',
        text: item.text || '',
        sourceUrl: item.sourceUrl || '',
        capturedAt: new Date().toISOString(),
      },
    },
    item.preferredPackageKey
      ? { preferredPackageKey: item.preferredPackageKey }
      : undefined,
  )
  // result.kind: 'wired' | 'delivered' | 'picker'（宿主可能弹出选择器；选定后仍留在当前应用）
}

async function requestPeerWrite(packageKey, payload) {
  if (!hasPorts() || typeof sepzok.ports.request !== 'function') {
    throw new Error('当前环境无 sepzok.ports.request')
  }
  return sepzok.ports.request({
    packageKey: packageKey,
    portId: 'fromMaterial',
    payload: payload,
  })
}

function listenPeerSnapshot(packageKey, portId, onUpdate) {
  if (!hasPorts() || typeof sepzok.ports.subscribe !== 'function') return function () {}
  return sepzok.ports.subscribe({ packageKey: packageKey, portId: portId }, onUpdate)
}

async function publishLatest(item) {
  if (!hasPorts() || typeof sepzok.ports.publish !== 'function') {
    throw new Error('当前环境无 sepzok.ports.publish')
  }
  return sepzok.ports.publish('material.ready', {
    type: 'data',
    mimeType: 'application/vnd.pocket.material+json',
    json: { title: item.title || '未命名资料', text: item.text || '' },
  })
}

async function pullPeerSnapshot(packageKey, portId) {
  if (!hasPorts() || typeof sepzok.ports.pull !== 'function') return null
  try {
    return await sepzok.ports.pull({ packageKey: packageKey, portId: portId })
  } catch (err) {
    console.warn('ports.pull', err)
    return null
  }
}

async function consumeInputPort() {
  if (!hasPorts()) return null
  var pending = await sepzok.ports.getPending()
  if (!pending) return null
  await sepzok.ports.ack(pending.id)
  return pending
}

void handlePort
void requestPeerWrite
void listenPeerSnapshot
