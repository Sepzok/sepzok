/**
 * Sepzok platform example: invoke an installed light-app action
 * Source of truth for Agent tool read_platform_example id=light-app-action-invoke
 * Runtime: sepzok.capability is injected when this app requested pkg: / light:
 * (paired gateway not required for those routes). User grant first.
 *
 * Studio Agent (not app JS):
 *   list_capabilities — match type:light-app; connectionId is pkg: or light:
 *   update_create_plan({
 *     invokeActions: [{ connectionId: 'pkg:notes', name: 'write', label: 'Log an entry' }],
 *     items: [{ label: 'Invoke Notes write' }],
 *   })
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'pkg:notes',
 *       capabilities: ['write'],
 *       optional: true,
 *       description: 'Notes · Log an entry',
 *     }],
 *   })
 * Do not invent pkg ids. Host copies the Action chips from invokeActions.
 * Stream invoke is not used for light apps — oneshot invoke only.
 * set_meta requestedCapabilities is not enough — app JS must call
 * sepzok.capability.invoke (literal connectionId, or listCapabilities then
 * invoke). finish is blocked until that call exists. Call invoke on every
 * add path (speech and manual). Surface failures; do not empty-catch.
 *
 * A connection is an enhancement; the app must work on its own. When the other
 * app is not installed (never was, or deleted later) the app opens and all of its
 * own features work:
 *   1. Mark every pkg: / light: row in requestedCapabilities optional: true. No
 *      grant sheet at open; the first real invoke asks, and with the other app
 *      absent nothing is asked. finish blocks rows without optional.
 *   2. With the other app absent, invoke rejects with error.code === 'not_installed'.
 *      Handle it in app code: hide the linked part or soften it to one light line,
 *      no error toast, no retry, no red text. App JS must branch on this code;
 *      finish blocks otherwise. The host shows no repair notice for it. When you
 *      wrap invoke, carry err.code through, as invokeInstalledAction below does.
 *   3. A failed link never blocks the app's own action: finish your own work
 *      first, then invoke.
 *   4. Other codes (the peer lacks the action, no answer) are real faults and may
 *      show one line.
 *
 * Two return shapes; check the route in list_capabilities:
 *   returnsResult is not true (quick action / input port without a handler):
 *     { ok:true, kind:'opened' } — the handoff finished; no data from the callee.
 *   returnsResult:true (callee input port with a handler, see light-app-action-provide):
 *     { ok:true, kind:'result', result:{ type:'data', mimeType, json } } —
 *     result.json is what the callee answered on the spot; show it. Use this to
 *     ask another app for data.
 * For a query route, requestedCapabilities.capabilities holds the port id. If the
 * callee does not answer, invoke rejects: tell the user; do not substitute a
 * cached or default value.
 */
function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

async function invokeInstalledAction(connectionId, name, args) {
  if (!hasSepzokCapability()) {
    throw new Error('sepzok.capability is not available here (not granted or not injected)')
  }
  try {
    return await sepzok.capability.invoke(connectionId, name, {
      arguments: args || {},
    })
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    var failure = new Error('Failed to invoke installed action: ' + msg)
    failure.code = err && err.code
    throw failure
  }
}

// Finish the app's own action first; the link is a bonus. Absent peer: carry on.
async function pushToPeer(connectionId, name, args) {
  try {
    await invokeInstalledAction(connectionId, name, args)
  } catch (err) {
    if (err.code === 'not_installed') return
    console.warn('Link failed', err)
  }
}

async function demoInvokeFirstLightApp() {
  if (!hasSepzokCapability()) {
    throw new Error('sepzok.capability is not available here')
  }
  var caps = await sepzok.capability.listCapabilities()
  var items = Array.isArray(caps) ? caps : caps && caps.capabilities
  if (!items || !items.length) {
    throw new Error('No granted installed actions yet')
  }
  var first = null
  for (var i = 0; i < items.length; i++) {
    var row = items[i]
    var id = row && (row.connectionId || row.id)
    if (typeof id === 'string' && (id.indexOf('pkg:') === 0 || id.indexOf('light:') === 0)) {
      first = row
      break
    }
  }
  if (!first) throw new Error('No pkg: / light: action in the list')
  return invokeInstalledAction(first.connectionId || first.id, first.name, {
    text: 'buy milk',
  })
}

async function askInstalledApp(connectionId, name, args) {
  var res = await invokeInstalledAction(connectionId, name, args)
  if (!res || res.kind !== 'result' || !res.result) {
    throw new Error('The other app gave no answer')
  }
  return res.result.json
}

async function showWeekTotal() {
  var box = document.querySelector('#week-total-box')
  try {
    var data = await askInstalledApp('pkg:ledger.spend', 'week-total', {})
    document.querySelector('#week-total').textContent = '¥' + data.total
    box.hidden = false
  } catch (err) {
    // Peer not installed: this block does not appear; the rest of the page works.
    box.hidden = true
    if (err.code !== 'not_installed') console.warn('Week total failed', err)
  }
}

void demoInvokeFirstLightApp
void pushToPeer
void showWeekTotal
