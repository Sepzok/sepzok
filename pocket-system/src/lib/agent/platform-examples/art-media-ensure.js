/**
 * Sepzok platform example: Ops art-media ensure (Studio Agent)
 * Source of truth for Agent tool read_platform_example id=art-media-ensure
 *
 * Ops 策展散图/音效/模型（非 sepzap-asset-kit UMD）。
 * Studio Agent：list_art_media → ensure_art_media({ id }) →
 *   工作区 assets/{id}.{ext} 内容为 data URL（srcdoc 禁相对 ./assets/*.png）。
 * 程序化/CC0 kit 仍用 list_asset_kits → ensure_asset_module。
 */
function paintOpsArt(imgEl, dataUrl) {
  if (!dataUrl || dataUrl.indexOf('data:') !== 0) {
    throw new Error(
      '需要 data URL：先 ensure_art_media，再 read_file(assets/…)，勿用相对路径',
    )
  }
  imgEl.src = dataUrl
  return dataUrl
}

// Studio Agent tool loop (pseudocode):
// const list = await tools.list_art_media()
// await tools.ensure_art_media({ id: 'hero-banner' })
// const dataUrl = await tools.read_file({ path: 'assets/hero-banner.png' })
// paintOpsArt(document.querySelector('#hero'), dataUrl)

void paintOpsArt
