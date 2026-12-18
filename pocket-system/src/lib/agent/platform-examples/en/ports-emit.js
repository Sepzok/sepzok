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
 * Host mailbox + request. No iframe-to-iframe calls. After a successful request, do not open the peer app.
 * Push: emit(portId, payload, { preferredPackageKey? })
 *   Default queues only; the host offers View. Do not pass open:true. Do not open the peer.
 *   Several receivers need preferredPackageKey.
 * RPC: request({ packageKey, portId, payload }) runs the peer handler or a live handle.
 * Pull: publish(portId, payload) writes this app's output snapshot;
 *   pull / subscribe({ packageKey, portId }, cb) read a peer snapshot.
 *   Allowed on a scene wire to this app, or after a pkg:{packageKey} grant. Unpublished pull → null.
 * Input: getPending() then ack(id). Inbox FIFO, at most 8.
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
    throw new Error('sepzok.ports is not available here (needs a host that injected the ports bridge)')
  }
  return sepzok.ports.emit(
    'material.ready',
    {
      type: 'data',
      mimeType: 'application/vnd.pocket.material+json',
      json: {
        title: item.title || 'Untitled',
        text: item.text || '',
        sourceUrl: item.sourceUrl || '',
        capturedAt: new Date().toISOString(),
      },
    },
    item.preferredPackageKey
      ? { preferredPackageKey: item.preferredPackageKey }
      : undefined,
  )
}

async function requestPeerWrite(packageKey, payload) {
  if (!hasPorts() || typeof sepzok.ports.request !== 'function') {
    throw new Error('sepzok.ports.request is not available here')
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
    throw new Error('sepzok.ports.publish is not available here')
  }
  return sepzok.ports.publish('material.ready', {
    type: 'data',
    mimeType: 'application/vnd.pocket.material+json',
    json: { title: item.title || 'Untitled', text: item.text || '' },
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
