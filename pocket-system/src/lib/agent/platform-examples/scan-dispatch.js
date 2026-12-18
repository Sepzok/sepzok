/**
 * Sepzok platform example: host home-scan + acceptScan
 * Source of truth for Agent tool read_platform_example id=scan-dispatch
 * Runtime: RunView + Studio 预览在有 appId 时注入 sepzok.scan。无需授权。
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     acceptScan: { prefixes: ['mynote:'] },
 *   })
 * Clear: set_meta({ acceptScan: null })
 *
 * 首页搜索栏里扫一扫。大屏 / 互传 / sepzap-lan: 由宿主先认。
 * 其余码按已装应用的 prefixes 打开本应用，启动时 consume 一次 { rawValue, kind }。
 * prefixes：字面 startsWith（路径前缀也可出现在完整 URL 中间），最多 8 项。勿用正则。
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
