export const STUDIO_TOOL_HOST_QUERY = 'studioToolHost'

export function isStudioToolHostBoot(): boolean {
  if (typeof location === 'undefined') return false
  try {
    return new URLSearchParams(location.search).get(STUDIO_TOOL_HOST_QUERY) === '1'
  } catch {
    return false
  }
}
