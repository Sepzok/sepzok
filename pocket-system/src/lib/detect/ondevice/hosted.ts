import {
  DETECT_PACK_HOST_BASE,
  pocketHostedFileUrl,
} from '../../cloud/pocketPackHost.ts'

/** CloudBase static hosting for find-face / object packs. */
export { DETECT_PACK_HOST_BASE }

export function pocketHostedDetectPackUrl(packId: string, fileName: string): string {
  return pocketHostedFileUrl(DETECT_PACK_HOST_BASE, packId, fileName)
}

export function opencvZooModelUrl(tag: string, modelDir: string, filename: string): string {
  const pinned = tag.trim()
  const dir = modelDir.trim()
  const file = filename.trim()
  if (!pinned || !dir || !file) return ''
  return `https://github.com/opencv/opencv_zoo/raw/${pinned}/models/${dir}/${file}`
}
