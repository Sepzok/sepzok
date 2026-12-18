/**
 * Sepzok platform example: sepzok.keepAlive
 * Source of truth for Agent tool read_platform_example id=keep-alive-session
 * Runtime bridge: src/lib/runtime.ts (RunView + Studio preview inject when
 * source uses sepzok.keepAlive)
 *
 * Use for an ongoing session (intercom, long download, live link).
 * This keeps the Sepzok process from being frozen while the user switches apps.
 * It does NOT wake the user later — that is sepzok.remind / sepzok.alert.
 * Leaving this light app back to Sepzok home stops the lease.
 * Desktop / missing native bridge: available=false; start must fail honestly.
 * Installed Android: persistent. Installed iOS: shortLived only.
 * Does not keep the microphone; speech stays on sepzok.speech.
 * Do NOT probe SepzokAndroid / taskKeepAliveRpc in the iframe.
 */

function hasSepzokKeepAlive() {
  return typeof sepzok !== 'undefined' && sepzok.keepAlive
}

async function ensureKeepAlive() {
  if (!hasSepzokKeepAlive()) {
    throw new Error('当前环境无 sepzok.keepAlive')
  }
  var cap = await sepzok.keepAlive.getCapabilities()
  if (!cap.available) {
    throw new Error('当前环境不能在切走后继续运行')
  }
  return cap
}

/** Call from a user gesture (start talk / start session). */
async function beginSession(title, text) {
  await ensureKeepAlive()
  return sepzok.keepAlive.start({
    title: title || '对讲进行中',
    text: text || '点按返回',
  })
}

async function updateSession(text) {
  return sepzok.keepAlive.update({ text: text || '' })
}

async function endSession() {
  if (!hasSepzokKeepAlive()) return
  await sepzok.keepAlive.stop()
}

// Intercom-shaped loop: start on PTT down, stop when the talk session ends.
async function onTalkSessionStart() {
  try {
    await beginSession('对讲进行中', '正在通话')
  } catch (err) {
    // Hide "keep running after leave" or tell the user to stay in Sepzok.
    throw err
  }
}

function onTalkSessionEnd() {
  return endSession()
}

void updateSession
void onTalkSessionStart
void onTalkSessionEnd
