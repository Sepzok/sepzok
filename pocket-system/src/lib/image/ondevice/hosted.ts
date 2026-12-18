import {
  IMAGE_PACK_HOST_BASE,
  pocketHostedFileUrl,
} from '../../cloud/pocketPackHost.ts'

/** CloudBase static hosting for on-device image engine (not the 5GB model). */
export { IMAGE_PACK_HOST_BASE }

export function pocketHostedImagePackUrl(packId: string, fileName: string): string {
  return pocketHostedFileUrl(IMAGE_PACK_HOST_BASE, packId, fileName)
}
