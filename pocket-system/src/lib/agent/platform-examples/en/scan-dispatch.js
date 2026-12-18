/**
 * Sepzok platform example: host home-scan + acceptScan
 * Source of truth for Agent tool read_platform_example id=scan-dispatch
 * Runtime: RunView + Studio preview inject sepzok.scan when appId is set. No grant needed.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     acceptScan: { prefixes: ['mynote:'] },
 *   })
 * Clear: set_meta({ acceptScan: null })
 *
 * Home search-bar scan. Display / transfer / sepzap-lan: the host claims those first.
 * Other codes open this app by installed prefixes; consume once at launch { rawValue, kind }.
 * prefixes: literal startsWith (a path prefix may also appear mid-URL); max 8. No regex.
 */
function hasSepzokScan() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.scan &&
    typeof sepzok.scan.consume === 'function'
  )
}

/**
 * Call once on startup (RunView). consume() is one-shot.
 * Shape: { rawValue: string, kind: string } | null
 */
async function consumeHostScan() {
  if (!hasSepzokScan()) return null
  try {
    return await sepzok.scan.consume()
  } catch (err) {
    console.warn('scan consume failed', err)
    return null
  }
}

async function applyHostScan() {
  var pending = await consumeHostScan()
  if (!pending || !pending.rawValue) return
  var el = document.querySelector('#scan-payload')
  if (el) el.value = pending.rawValue
}

document.addEventListener('DOMContentLoaded', function () {
  applyHostScan()
})
