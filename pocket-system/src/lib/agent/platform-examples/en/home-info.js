/**
 * Sepzok platform example: sepzok.home.info
 * Source of truth for Agent tool read_platform_example id=home-info
 * Runtime bridge: src/lib/runtime/homeInfoBridge.ts
 * Injected when source uses sepzok.home.info (or sepzok.home).
 *
 * Product tips / short asks go to the top home info bar.
 *
 * sepzok.remind → tray; sepzok.alert → fullscreen; sepzok.home.info → info bar.
 * Mention sepzok.home.info in source so the bridge injects (no capability id).
 */
function hasSepzokHomeInfo() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.home &&
    sepzok.home.info &&
    typeof sepzok.home.info.say === 'function'
  )
}

function requireSepzokHomeInfo() {
  if (!hasSepzokHomeInfo()) {
    throw new Error('sepzok.home.info is not available here (needs Sepzok host; source must mention sepzok.home.info)')
  }
}

/** Publish a short tip on the home info bar. text required. */
async function homeInfoSay(text, opts) {
  requireSepzokHomeInfo()
  var options = opts || {}
  return sepzok.home.info.say({
    text: text,
    autoDismissMs: options.autoDismissMs != null ? options.autoDismissMs : 8000,
    tag: options.tag || 'app-hint',
  })
}

/** Clear tips for this app (optional tag). */
async function homeInfoClear(tag) {
  requireSepzokHomeInfo()
  return sepzok.home.info.clear(tag ? { tag: tag } : {})
}

void homeInfoSay
void homeInfoClear
