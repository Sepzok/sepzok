// Preview point-select: only the open experimental channels ship it, and the
// player tier has no Studio preview, so it stays off there.
export function channelPluginsFor(profile) {
  if (profile?.region !== 'oss-x') return []
  if (profile?.tier === 'player') return []
  return ['preview-inspect']
}
