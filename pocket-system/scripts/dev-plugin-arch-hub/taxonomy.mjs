/**
 * Shared naming rules for the plugin-architecture board:
 * which group a plugin belongs to and which product a channel file is.
 * Pure — no disk access.
 */

export const PLUGIN_GROUP_ORDER = [
  'ai',
  'ondevice',
  'create',
  'device',
  'account',
  'ads',
  'ops',
  'other',
]

export const PLUGIN_GROUP_LABEL = {
  ai: '模型接入',
  ondevice: '本机模型',
  create: '创作',
  device: '设备能力',
  account: '账号与计费',
  ads: '广告',
  ops: '运营服务',
  other: '其它',
}

/** @param {string} id */
export function pluginGroupId(id) {
  const s = String(id || '')
  if (s.startsWith('ai-') || s.startsWith('ai_')) return 'ai'
  if (s.startsWith('ondevice-') || s.startsWith('ondevice_')) return 'ondevice'
  if (s.startsWith('create-') || s.startsWith('module-') || s.startsWith('asset-')) {
    return 'create'
  }
  if (/^(alarm|alert|ime|activity|location|gallery|net-|pack-|install)/.test(s)) {
    return 'device'
  }
  if (/^(account|billing)-/.test(s)) return 'account'
  if (s.startsWith('ads-')) return 'ads'
  if (/^(push|analytics|feedback|youth|cloud|discover)-/.test(s) || s === 'update') {
    return 'ops'
  }
  return 'other'
}

export const PRODUCT_LABEL = {
  oss: '开源版',
  'oss-x': '开源实验版',
  commercial: '商业渠道',
}

/** @param {string} channelId */
export function channelProductId(channelId) {
  if (channelId === 'android-oss-sideload' || channelId === 'android-oss-release') {
    return 'oss'
  }
  if (channelId === 'android-oss-x-sideload' || channelId === 'android-oss-x-release') {
    return 'oss-x'
  }
  return 'commercial'
}

/**
 * A preview exists so the official-site package does not need a formal release for
 * every development build; it ships the same features as that package.
 * The pairing comes from the generated shipping resolve map (`dev` row → `geek` row),
 * which is the single source; nothing is listed here.
 * @param {{ id?: string, tier?: string, platform?: string, region?: string }} channel
 * @param {{ dev?: Record<string, string>, geek?: Record<string, string> } | null} resolveMap
 * @returns {string | null} id of the official-site channel this preview mirrors
 */
export function officialIdFor(channel, resolveMap) {
  if (channel.tier !== 'release' || channel.platform !== 'android') return null
  const region = String(channel.region || '')
  if (resolveMap?.dev?.[region] !== channel.id) return null
  return resolveMap.geek?.[region] ?? null
}
