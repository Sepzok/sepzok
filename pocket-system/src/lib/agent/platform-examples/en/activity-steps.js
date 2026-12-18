/**
 * Sepzok platform example: sepzok.activity (step count)
 * Source of truth for Agent tool read_platform_example id=activity-steps
 * Runtime bridge: src/lib/runtime/activityBridge.ts
 * Injected on the installed app when requestedCapabilities includes
 * sepzok-activity (or source uses sepzok.activity) and host device.activity is active.
 * No pedometer (web / desktop) → { ok: false, reason: 'unsupported' }.
 * Do not fake a number.
 *
 * Installed app reads the hardware pedometer (Android TYPE_STEP_COUNTER / iOS CMPedometer).
 * range: 'today' (default, since first sample of the local day) · 'session' · 'boot'.
 * completeDay is true only when today's baseline was taken near local midnight.
 * Do not probe SepzokAndroid / navigator in the iframe.
 * Unsupported / denied / warming resolve { ok: false, reason } — never throw for missing steps.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-activity',
 *     capabilities: ['activity_steps'],
 *     description: 'Read on-device step count',
 *   }],
 * })
 */

function hasSepzokActivity() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.activity &&
    typeof sepzok.activity.getSteps === 'function'
  )
}

/** Call from a user gesture (refresh / start walk). */
async function readTodaySteps() {
  if (!hasSepzokActivity()) {
    return { ok: false, reason: 'no-bridge' }
  }
  var caps = await sepzok.activity.getCapabilities()
  if (!caps || !caps.steps) {
    return { ok: false, reason: 'unsupported', caps: caps }
  }
  if (caps.permission === 'prompt' && typeof sepzok.activity.requestPermission === 'function') {
    await sepzok.activity.requestPermission()
  }
  var result = await sepzok.activity.getSteps({ range: 'today' })
  if (!result || !result.ok) {
    return result || { ok: false, reason: 'unsupported' }
  }
  return {
    ok: true,
    steps: result.steps,
    completeDay: !!result.completeDay,
    since: result.since,
  }
}

void readTodaySteps
