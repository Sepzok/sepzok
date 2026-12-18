/**
 * Sepzok platform example: declarative pair mailbox
 * Source of truth for read_platform_example id=cloud-fn-pair
 * Runtime: RunnerFrame sepzok.cloud.fn (heartbeat / enqueue / pull / putState).
 *
 * Server stores commands only — no user JS. Closed shop still accepts
 * enqueue (queued, not done). Host may remind the owner. Full / too-fast
 * enqueue fails honestly (inbox_full / enqueue_rate).
 * Client copy: "Noted — we'll handle it after opening"— never pretend it completed.
 * backendId must be a signed-in cloud-selfhost:* from sepzok.cloud.fn.listBackends.
 * Official cloud-official pair is refused — same next step, no URL field.
 * Do not ask the user to paste a cloud API URL.
 */

function hasCloudFn() {
  return typeof sepzok !== 'undefined' && sepzok.cloud && sepzok.cloud.fn
}

function requireCloudFn() {
  if (!hasCloudFn()) {
    throw new Error('sepzok.cloud.fn is not available here (needs the Sepzok host run page)')
  }
}

async function openShop(fnId, backendId) {
  requireCloudFn()
  return sepzok.cloud.fn.heartbeat({ fnId: fnId, backendId: backendId })
}

async function leaveNote(fnId, backendId, payload) {
  requireCloudFn()
  var out = await sepzok.cloud.fn.enqueue({
    fnId: fnId,
    backendId: backendId,
    payload: payload,
  })
  if (out && out.online === false) {
    return { queued: true, wait: true, copy: "Noted — we'll handle it after opening" }
  }
  return { queued: true, wait: false }
}

async function drainInbox(fnId, backendId) {
  requireCloudFn()
  var batch = await sepzok.cloud.fn.pull({ fnId: fnId, backendId: backendId })
  var ids = (batch.inbox || []).map(function (row) {
    return row.id
  })
  if (ids.length) {
    await sepzok.cloud.fn.ack({ fnId: fnId, backendId: backendId, ids: ids })
  }
  return batch
}

void openShop
void leaveNote
void drainInbox
