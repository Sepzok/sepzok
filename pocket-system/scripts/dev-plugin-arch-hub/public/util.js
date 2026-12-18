export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export const PRODUCT_LABEL = {
  oss: '开源版',
  'oss-x': '开源实验版',
  commercial: '商业渠道',
}
export const POOL_LABEL = { open: '开源', commercial: '商业' }
export const POLICY_LABEL = { exclusive: '独占', facade: '门面', multicast: '多播' }
export const STABILITY_LABEL = { stable: '稳定', experimental: '实验' }
export const PLATFORM_LABEL = { android: '安卓', ios: 'iOS', macos: 'macOS', web: '网页' }
export const STATUS_LABEL = {
  completed: '已完成',
  in_progress: '进行中',
  pending: '未开始',
  unread: '计划未读到',
  unknown: '未知',
}
export const GROUP_ORDER = ['ai', 'ondevice', 'create', 'device', 'account', 'ads', 'ops', 'other']
export const GROUP_LABEL = {
  ai: '模型接入',
  ondevice: '本机模型',
  create: '创作',
  device: '设备能力',
  account: '账号与计费',
  ads: '广告',
  ops: '运营服务',
  other: '其它',
}
export const ISSUE_LABEL = {
  'missing-requires': '缺依赖',
  conflict: '互斥冲突',
  distribution: '开源渠道混入商业插件',
  'channel-unknown': '清单里有未知插件',
  'requires-unknown': '依赖了不存在的插件',
  cycle: '循环依赖',
  manifest: '清单读取失败',
  'id-mismatch': '目录与清单 id 不一致',
  points: '扩展点登记读取失败',
  unassembled: '未装配',
  'slot-undeclared': '插件层扩展点',
  'preview-parity': '预览与正式版功能不一致',
  'preview-twin-missing': '预览找不到对应的正式版',
}

const PLATFORM_ORDER = ['android', 'ios', 'macos', 'web']
const PRODUCT_ORDER = ['oss', 'oss-x', 'commercial']

/**
 * Column order: product, platform, then channel id; every preview sits right after
 * the official-site package it mirrors (same features, separate development builds).
 */
export function sortChannels(channels) {
  const rank = (a) => [
    PRODUCT_ORDER.indexOf(a.product),
    PLATFORM_ORDER.indexOf(a.platform),
  ]
  const base = channels
    .filter((c) => !c.officialId)
    .sort((a, b) => {
      const [pa, la] = rank(a)
      const [pb, lb] = rank(b)
      return pa - pb || la - lb || a.id.localeCompare(b.id)
    })
  const out = []
  for (const c of base) {
    out.push(c)
    out.push(...channels.filter((x) => x.officialId === c.id).sort((a, b) => a.id.localeCompare(b.id)))
  }
  const placed = new Set(out.map((c) => c.id))
  out.push(...channels.filter((c) => !placed.has(c.id)).sort((a, b) => a.id.localeCompare(b.id)))
  return out
}

export function columnGroupKey(channel) {
  return channel.product === 'commercial' ? `commercial|${channel.platform}` : channel.product
}

export function columnGroupLabel(channel) {
  if (channel.product !== 'commercial') return PRODUCT_LABEL[channel.product]
  return `商业 · ${PLATFORM_LABEL[channel.platform] || channel.platform}`
}

export function channelShort(channel) {
  const id = channel.id
  const prefix = `${channel.platform}-`
  return channel.platform && id.startsWith(prefix) ? id.slice(prefix.length) : id
}

export function chip(kind, id, text = id, extra = '') {
  return `<button type="button" class="chip ${kind} ${extra}" data-select="${esc(kind)}:${esc(id)}">${esc(text)}</button>`
}

export function chips(kind, ids, limit = 0) {
  if (!ids.length) return '<span class="none">无</span>'
  const shown = limit ? ids.slice(0, limit) : ids
  const rest = ids.length - shown.length
  return (
    shown.map((id) => chip(kind, id)).join('') +
    (rest > 0 ? `<span class="more">另有 ${rest} 个</span>` : '')
  )
}

/** @param {string} hash */
export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '')
  const [tab, query = ''] = raw.split('?')
  const params = new URLSearchParams(query)
  return { tab: ['assembly', 'impact', 'progress'].includes(tab) ? tab : 'assembly', params }
}

export function hashFor(tab, params) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params || {})) if (v) q.set(k, v)
  const s = q.toString()
  return `#/${tab}${s ? '?' + s : ''}`
}
