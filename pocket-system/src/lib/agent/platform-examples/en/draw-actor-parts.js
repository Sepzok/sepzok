/**
 * Sepzok platform example: sepzok-draw actor-parts layers
 * Source of truth for Agent tool read_platform_example id=draw-actor-parts
 *
 * sprite_build({ prompt, kind: 'actor-parts' }) exports a transparent PNG per layer.
 * Hand off to the existing 2D actor workshop import chain; do not rebuild a bind UI in the light app.
 * srcdoc forbids relative ./assets/*.png.
 */
function partsFromBuild(result) {
  if (!result || !result.parts || !result.parts.length) {
    throw new Error('No layered PNG: sprite_build({ kind: "actor-parts" })')
  }
  return result.parts.map(function (part) {
    if (!part.pngBase64) throw new Error('Layer is missing pixels')
    return {
      name: part.name || 'layer',
      dataUrl: 'data:image/png;base64,' + part.pngBase64,
    }
  })
}

void partsFromBuild
