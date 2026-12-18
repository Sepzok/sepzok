/**
 * Bake the cloud settings a channel manifest declares.
 * A missing field fails. Region and vite mode do not fill one in.
 */

/**
 * @param {{ cloudRegion: string, cloudProvider: string, preferOfficial: string } | null} cloud
 * @param {Record<string, string | undefined>} [env]
 */
export function bakeChannelCloud(cloud, env = {}) {
  const envRegion = String(env.VITE_CLOUD_REGION || '').trim()
  const envProvider = String(env.VITE_CLOUD_PROVIDER || '').trim()
  if (!cloud) {
    if (envRegion || envProvider) {
      throw new Error('kernel boot cannot set VITE_CLOUD_REGION or VITE_CLOUD_PROVIDER')
    }
    return { cloudRegion: '', cloudProvider: '', preferOfficial: '' }
  }
  const region = String(cloud.cloudRegion || '')
  const provider = String(cloud.cloudProvider || '')
  const prefer = String(cloud.preferOfficial || '')
  if (region !== 'cn' && region !== 'global') {
    throw new Error('channel cloudRegion must be cn or global')
  }
  if (provider !== 'cloudbase' && provider !== 'supabase' && provider !== 'none') {
    throw new Error('channel cloudProvider must be cloudbase, supabase, or none')
  }
  if (prefer !== 'own' && prefer !== 'cloud') {
    throw new Error('channel preferOfficial must be own or cloud')
  }
  if (envRegion && envRegion !== region) {
    throw new Error(`VITE_CLOUD_REGION ${envRegion} does not match channel cloudRegion ${region}`)
  }
  const bakedProvider = provider === 'none' ? '' : provider
  const echoed = envProvider === 'none' ? '' : envProvider
  if (envProvider && echoed !== bakedProvider) {
    throw new Error(`VITE_CLOUD_PROVIDER ${envProvider} does not match channel cloudProvider ${provider}`)
  }
  return { cloudRegion: region, cloudProvider: bakedProvider, preferOfficial: prefer }
}
