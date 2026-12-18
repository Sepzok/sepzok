import type { DrawDoc, SpriteResult } from 'sepzok-draw/core'
import { exportActorParts, exportPngBase64, exportSheet } from 'sepzok-draw/core'

export function pngToDataUrl(pngBase64: string): string {
  return `data:image/png;base64,${pngBase64}`
}

export function slugAssetName(name: string): string {
  const safe = String(name || 'layer')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
  return safe || 'layer'
}

export function toActor2dStudioLayers(
  parts: Array<{ name: string; pngBase64: string }>,
): Array<{ name: string; dataUrl: string }> {
  if (!parts.length) throw new Error('没有分层 PNG')
  return parts.map((part) => ({
    name: /\.png$/i.test(part.name) ? part.name : `${part.name}.png`,
    dataUrl: pngToDataUrl(part.pngBase64),
  }))
}

export function toPlayTextureAssets(input: {
  pngBase64: string
  sheet?: { frames: unknown[] }
  parts?: Array<{ name: string; pngBase64: string }>
}): {
  textureDataUrl: string
  sheet?: { frames: unknown[] }
  parts?: Array<{ name: string; dataUrl: string }>
} {
  if (!input.pngBase64) throw new Error('没有可贴进游戏的图')
  return {
    textureDataUrl: pngToDataUrl(input.pngBase64),
    sheet: input.sheet ? { frames: input.sheet.frames } : undefined,
    parts: input.parts ? toActor2dStudioLayers(input.parts) : undefined,
  }
}

export function consumeDrawDoc(doc: DrawDoc): {
  pngBase64: string
  sheet?: { frames: unknown[] }
  parts?: Array<{ name: string; pngBase64: string }>
} {
  const pngBase64 = exportPngBase64(doc)
  return {
    pngBase64,
    sheet: doc.kind === 'sheet' ? { frames: exportSheet(doc).frames } : undefined,
    parts: doc.kind === 'actor-parts' ? exportActorParts(doc) : undefined,
  }
}

export function consumeSpriteResult(result: SpriteResult) {
  return toPlayTextureAssets({
    pngBase64: result.pngBase64,
    sheet: result.sheet ? { frames: result.sheet.frames } : undefined,
    parts: result.parts,
  })
}
