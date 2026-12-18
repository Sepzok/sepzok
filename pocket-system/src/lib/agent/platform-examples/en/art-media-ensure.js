/**
 * Sepzok platform example: Ops art-media ensure (Studio Agent)
 * Source of truth for Agent tool read_platform_example id=art-media-ensure
 *
 * Ops-curated loose images/SFX/models (not sepzap-asset-kit UMD).
 * Studio Agent：list_art_media → ensure_art_media({ id }) →
 *   Workspace assets/{id}.{ext} body is a data URL (srcdoc forbids relative ./assets/*.png).
 * Procedural/CC0 kits still use list_asset_kits → ensure_asset_module.
 */
function paintOpsArt(imgEl, dataUrl) {
  if (!dataUrl || dataUrl.indexOf('data:') !== 0) {
    throw new Error(
      'Need a data URL: ensure_art_media first, then read_file(assets/…); do not use relative paths',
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
