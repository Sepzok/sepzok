/**
 * Sepzok platform example: sepzok.gamepad
 * Source of truth for Agent tool read_platform_example id=gamepad-input
 * Runtime bridge: src/lib/runtime/gamepadBridge.ts
 * Injected when requestedCapabilities includes sepzok-gamepad (or source uses
 * sepzok.gamepad) and host gamepad.bridge is active.
 * Missing API / non-standard pads → honest { available:false } or rejected list.
 * Do not call navigator.getGamepads in the iframe.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-gamepad',
 *     capabilities: ['gamepad'],
 *     description: 'Read standard-layout gamepads',
 *   }],
 * })
 */

function hasSepzokGamepad() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.gamepad &&
    typeof sepzok.gamepad.start === 'function'
  )
}

async function beginGamepadPlay(onEvent) {
  if (!hasSepzokGamepad()) return { ok: false, reason: 'no-bridge' }
  var caps = await sepzok.gamepad.getCapabilities()
  if (!caps || !caps.available) {
    return { ok: false, reason: caps && caps.reason ? caps.reason : 'unsupported' }
  }
  var started = await sepzok.gamepad.start()
  if (!started || !started.ok) {
    return started || { ok: false, reason: 'unsupported' }
  }
  var stopListen = function () {}
  if (typeof onEvent === 'function' && typeof sepzok.gamepad.subscribe === 'function') {
    stopListen = sepzok.gamepad.subscribe(onEvent)
  }
  return {
    ok: true,
    caps: caps,
    stop: function () {
      stopListen()
      return sepzok.gamepad.stop()
    },
  }
}

function handlePadEvent(evt) {
  if (!evt || typeof evt !== 'object') return
  if (evt.type === 'disconnected') {
    /* clear slot UI */
    return
  }
  if (evt.type === 'connected') {
    /* show slot + id */
    return
  }
  if (evt.type === 'frame' && evt.frame) {
    var f = evt.frame
    if (f.edges && f.edges.south) {
      /* tap between frames still visible once */
    }
    /* steer: f.axes.lx, f.axes.ly */
  }
}

void beginGamepadPlay
void handlePadEvent