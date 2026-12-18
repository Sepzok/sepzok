import { OFFICIAL_PACK_HOSTS } from '../../cloud/pocketPackHost.ts'

/** Public pack sources. Official hosting hosts come from the shelf module. */
const PUBLIC_ONDEVICE_HOSTS = [
  'www.modelscope.cn',
  'modelscope.cn',
  'github.com',
  'repo1.maven.org',
] as const

/** Hosts allowed in the baked-in on-device model catalog. User cannot paste URLs. */
export const ONDEVICE_ALLOWED_HOSTS = [
  ...OFFICIAL_PACK_HOSTS,
  ...PUBLIC_ONDEVICE_HOSTS,
]

const ALLOWED = new Set<string>(ONDEVICE_ALLOWED_HOSTS)

export function isAllowedOnDeviceModelUrl(url: string): boolean {
  const raw = url.trim()
  if (!raw) return false
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:') return false
  if (parsed.username || parsed.password) return false
  return ALLOWED.has(parsed.hostname.toLowerCase())
}
