/**
 * Sepzok platform example: sepzok.remind
 * Source of truth for Agent tool read_platform_example id=remind-schedule
 * Runtime bridge: src/lib/runtime.ts (RunView + Studio preview both inject remind)
 *
 * mode: 'brief' (default) auto-closes ~6s; 'persist' stays in the shade until tap/dismiss.
 * Do not invent stay / type aliases — only mode.
 * Installed Android: schedule uses the system alarm; the notification still fires
 * if Sepzok is not running. Exact-alarm / notification denial fails honestly —
 * do not fall back to setTimeout. Desktop preview still uses a page timer.
 */
function hasSepzokRemind() {
  return typeof sepzok !== 'undefined' && sepzok.remind
}

/** Call from a user gesture (button click). */
async function ensureRemindPermission() {
  if (!hasSepzokRemind()) {
    throw new Error('当前环境无 sepzok.remind')
  }
  let perm = await sepzok.remind.getPermission()
  // 'granted' | 'denied' | 'default' | 'unsupported'
  if (perm === 'default') {
    perm = await sepzok.remind.requestPermission()
  }
  if (perm !== 'granted') {
    throw new Error('通知权限未授予，请在系统设置中允许随造发送通知')
  }
  return perm
}

async function scheduleAt(endsAt, title, body, tag, mode) {
  await ensureRemindPermission()
  return sepzok.remind.schedule({
    at: endsAt,
    title,
    body,
    tag: tag || 'app-reminder',
    mode: mode || 'brief',
  })
}

async function scheduleIn(ms, title, body, tag, mode) {
  await ensureRemindPermission()
  return sepzok.remind.schedule({
    in: ms,
    title,
    body,
    tag: tag || 'app-reminder',
    mode: mode || 'brief',
  })
}

/** Short banner that auto-closes. */
async function scheduleBrief(ms, title, body, tag) {
  return scheduleIn(ms, title, body, tag, 'brief')
}

/** Stays in the notification shade until the user taps or dismisses. */
async function schedulePersist(ms, title, body, tag) {
  return scheduleIn(ms, title, body, tag, 'persist')
}

async function clearReminders() {
  if (!hasSepzokRemind()) return
  await sepzok.remind.cancelAll()
  // or: await sepzok.remind.cancel(reminderId)
}

// Do NOT use new Notification() / Notification.requestPermission() in the sandbox.
