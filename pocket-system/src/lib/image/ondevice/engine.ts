/** Runtime-downloadable stable-diffusion.cpp native engine (arm64). Twin: ImageEngineManifest.kt */
import { pocketHostedImagePackUrl } from './hosted.ts'

export const IMAGE_ENGINE_PACK_ID = 'image-engine-ondevice'
export const IMAGE_ENGINE_VERSION = 'be0e34480dad-p4'
export const IMAGE_ENGINE_ARCHIVE = 'pocket-image-be0e34480dad-p4-arm64.tar.bz2'

export const IMAGE_ENGINE_BYTES = 18_557_625
export const IMAGE_ENGINE_SHA256 =
  'e0bec2b7c834cf54bea5e59530f6e05cf037ad529ab7a6d09c98714e8bd969a1'
export const IMAGE_ENGINE_MIN_AVAIL_MB = 80

export const IMAGE_ENGINE_URL = pocketHostedImagePackUrl(
  IMAGE_ENGINE_PACK_ID,
  IMAGE_ENGINE_ARCHIVE,
)

export const IMAGE_ENGINE_SOURCE_URLS = {
  pocket: IMAGE_ENGINE_URL,
  original: '',
} as const

export type ImageEngineStatus = {
  linked: boolean
  installed: boolean
  version: string
  abi: string
  available: boolean
  bytes: number
}

export function formatImageEngineMb(bytes = IMAGE_ENGINE_BYTES): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}

export function isImageEnginePackId(packId: string | undefined): boolean {
  return packId === IMAGE_ENGINE_PACK_ID
}
