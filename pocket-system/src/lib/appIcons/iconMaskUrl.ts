import {
  DEFAULT_LAUNCHER_ICON_LOOK,
} from '../hostLauncherIconLook.ts'
import { getAppIconDef } from './catalog.ts'
import { getCachedIconPaths } from './iconCache.ts'
import { staticAppIconSrc } from './iconFile.ts'

const maskUrlMemory = new Map<string, string>()

function composeMaskGlyph(paths: string, strokeWidth: number): string {
  if (paths.includes('currentColor') || /\bstroke\s*=/.test(paths)) {
    let body = paths.split('currentColor').join('#000')
    if (/\bstroke-width\s*=/.test(body)) {
      body = body.replace(
        /\bstroke-width\s*=\s*["'][^"']*["']/g,
        `stroke-width="${strokeWidth}"`,
      )
    }
    return `<g transform="translate(4 4)">${body}</g>`
  }
  return `<g transform="translate(4 4)" fill="none" stroke="#000" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`
}

function buildMaskDataUrl(id: string, strokeWidth: number): string {
  const paths =
    getCachedIconPaths(id) ?? getAppIconDef(id)?.paths
  if (!paths) throw new Error(`未知图标 id：${id}`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" aria-hidden="true">${composeMaskGlyph(paths, strokeWidth)}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** CSS mask source for seed catalog icons; default stroke uses the static file. */
export function appIconMaskSrc(id: string, strokeWidth: number): string {
  const trimmed = id.trim()
  if (strokeWidth === DEFAULT_LAUNCHER_ICON_LOOK.strokeWidth) {
    return staticAppIconSrc(trimmed)
  }
  const key = `${trimmed}|${strokeWidth}`
  const hit = maskUrlMemory.get(key)
  if (hit) return hit
  const url = buildMaskDataUrl(trimmed, strokeWidth)
  maskUrlMemory.set(key, url)
  return url
}

/** @internal test hook */
export function resetAppIconMaskUrlCacheForTests(): void {
  maskUrlMemory.clear()
}