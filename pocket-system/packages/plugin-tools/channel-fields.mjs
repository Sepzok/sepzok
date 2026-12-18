/**
 * Channel manifest fields the baker copies. Values are declared on the
 * manifest; nothing here derives them from region.
 */

export const LOCALE_FALLBACKS = ['zh-CN', 'en']
export const LOCALE_GATES = ['off', 'full', 'other']
export const HOME_DOCK_VOICE = ['on', 'off']
export const CLOUD_REGIONS = ['cn', 'global']
export const CLOUD_PROVIDERS = ['cloudbase', 'supabase', 'none']
export const PREFER_OFFICIAL = ['own', 'cloud']
/** appleIdentity is only needed to opt a new App ID out of the commercial stock identity. */
export const APPLE_IDENTITIES = ['current']

/**
 * @param {any} channel
 * @returns {string[]}
 */
export function channelFieldErrors(channel) {
  const id = channel && typeof channel.id === 'string' && channel.id ? channel.id : 'channel'
  /** @type {string[]} */
  const errors = []
  if (!LOCALE_FALLBACKS.includes(channel?.localeFallback)) {
    errors.push(`${id} localeFallback must be zh-CN or en`)
  }
  if (!LOCALE_GATES.includes(channel?.localeGate)) {
    errors.push(`${id} localeGate must be off, full, or other`)
  }
  if (typeof channel?.desktopDownloadUrl !== 'string') {
    errors.push(`${id} desktopDownloadUrl must be a string`)
  }
  if (!HOME_DOCK_VOICE.includes(channel?.homeDockVoice)) {
    errors.push(`${id} homeDockVoice must be on or off`)
  }
  if (!CLOUD_REGIONS.includes(channel?.cloudRegion)) {
    errors.push(`${id} cloudRegion must be cn or global`)
  }
  if (!CLOUD_PROVIDERS.includes(channel?.cloudProvider)) {
    errors.push(`${id} cloudProvider must be cloudbase, supabase, or none`)
  }
  if (!PREFER_OFFICIAL.includes(channel?.preferOfficial)) {
    errors.push(`${id} preferOfficial must be own or cloud`)
  }
  if (channel?.distribution === 'open') {
    if (channel.cloudProvider !== 'none') errors.push(`${id} open channels require cloudProvider none`)
    if (channel.preferOfficial !== 'own') errors.push(`${id} open channels require preferOfficial own`)
  }
  if (channel?.appleIdentity !== undefined && !APPLE_IDENTITIES.includes(channel.appleIdentity)) {
    errors.push(`${id} appleIdentity must be current when present`)
  }
  return errors
}

/**
 * @param {any} channel
 */
export function channelSurface(channel) {
  const errors = channelFieldErrors(channel)
  if (errors.length) throw new Error(errors.join('; '))
  const surface = {
    localeFallback: channel.localeFallback,
    localeGate: channel.localeGate,
    desktopDownloadUrl: channel.desktopDownloadUrl,
    homeDockVoice: channel.homeDockVoice,
    cloudRegion: channel.cloudRegion,
    cloudProvider: channel.cloudProvider,
    preferOfficial: channel.preferOfficial,
  }
  if (channel.appleIdentity !== undefined) surface.appleIdentity = channel.appleIdentity
  return surface
}
