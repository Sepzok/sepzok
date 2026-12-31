export function channelPluginsFor(profile) {
  if (profile.tier === 'player') return []
  return ['intl', 'oss', 'oss-x'].includes(profile.region) ? ['remix-templates'] : []
}
