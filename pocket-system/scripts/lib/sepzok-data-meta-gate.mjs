/**
 * Disk-kit meta contract for external coding agents.
 * Icon always required. quickActions / pkg|light requestedCapabilities are
 * optional — when declared, consume / invoke must appear in files (Studio bar).
 */

/** Catalog ids that ship as /app-icons/<id>.svg (keep in sync with public/app-icons). */
export const CATALOG_APP_ICON_IDS = Object.freeze([
  'bell',
  'book',
  'briefcase',
  'calendar',
  'camera',
  'cart',
  'chat',
  'checklist',
  'clock',
  'cloud',
  'code',
  'coffee',
  'compass',
  'fitness',
  'folder',
  'food',
  'heart',
  'home',
  'map',
  'mic',
  'music',
  'note',
  'photo',
  'pill',
  'plus',
  'popal',
  'receipt',
  'settings',
  'smartphone',
  'star',
  'tag',
  'tools',
  'travel',
  'wallet',
  'work',
])

const CATALOG_SET = new Set(CATALOG_APP_ICON_IDS)

/** Default icon written by create-app (agents replace with a topic-fit id). */
export const STARTER_APP_ICON = Object.freeze({
  kind: 'catalog',
  id: 'note',
  color: '#1a2a3a',
  background: '#e8f0f5',
})

const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/
const ACTION_ID = /^[a-z][a-z0-9-]{0,31}$/
const MAX_QUICK_ACTIONS = 6

/**
 * @param {unknown} icon
 * @returns {string[]}
 */
export function iconMetaErrors(icon) {
  const errors = []
  if (!icon || typeof icon !== 'object') {
    errors.push('meta.json 缺少 icon（须 { kind:"catalog", id, color?, background? }）')
    return errors
  }
  const row = /** @type {Record<string, unknown>} */ (icon)
  if (row.kind !== 'catalog') {
    errors.push('icon.kind 必须是 "catalog"')
  }
  const id = typeof row.id === 'string' ? row.id.trim() : ''
  if (!id) {
    errors.push('icon.id 不能为空')
  } else if (!CATALOG_SET.has(id)) {
    errors.push(
      `icon.id "${id}" 不在目录图标名单（/app-icons）。可用：${CATALOG_APP_ICON_IDS.join(', ')}`,
    )
  }
  if (row.color != null && (typeof row.color !== 'string' || !HEX_COLOR.test(row.color))) {
    errors.push('icon.color 须为 #RGB / #RRGGBB')
  }
  if (
    row.background != null &&
    (typeof row.background !== 'string' || !HEX_COLOR.test(row.background))
  ) {
    errors.push('icon.background 须为 #RGB / #RRGGBB')
  }
  return errors
}

/**
 * @param {unknown} actions
 * @returns {string[]}
 */
export function quickActionsMetaErrors(actions) {
  const errors = []
  if (actions == null) return errors
  if (!Array.isArray(actions)) {
    errors.push('quickActions 须为数组（或省略）')
    return errors
  }
  if (actions.length > MAX_QUICK_ACTIONS) {
    errors.push(`quickActions 最多 ${MAX_QUICK_ACTIONS} 项`)
  }
  const seen = new Set()
  for (let i = 0; i < actions.length; i += 1) {
    const row = actions[i]
    if (!row || typeof row !== 'object') {
      errors.push(`quickActions[${i}] 须为对象`)
      continue
    }
    const item = /** @type {Record<string, unknown>} */ (row)
    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const label = typeof item.label === 'string' ? item.label.trim() : ''
    if (!ACTION_ID.test(id)) {
      errors.push(`quickActions[${i}].id 须为小写 slug（如 play、random-theme）`)
    } else if (seen.has(id)) {
      errors.push(`quickActions id 重复：${id}`)
    } else {
      seen.add(id)
    }
    if (!label) {
      errors.push(`quickActions[${i}].label 不能为空`)
    }
    if (item.description != null && typeof item.description !== 'string') {
      errors.push(`quickActions[${i}].description 须为字符串`)
    }
  }
  return errors
}

/**
 * @param {Record<string, string>} files
 */
export function filesConsumeQuickAction(files) {
  const bodies = Object.values(files || {})
  return bodies.some(
    (body) =>
      typeof body === 'string' &&
      /sepzok\.quickAction\.consume|quickAction\.consume/.test(body),
  )
}

/**
 * True when meta requests another installed light-app action (pkg: / light:).
 * Host connections like sepzok-llm do not count — those use other bridges.
 * @param {unknown} requested
 */
export function requestsLightAppInvoke(requested) {
  if (!Array.isArray(requested)) return false
  return requested.some((row) => {
    if (!row || typeof row !== 'object') return false
    const id = /** @type {Record<string, unknown>} */ (row).connectionId
    if (typeof id !== 'string') return false
    const trimmed = id.trim()
    return trimmed.startsWith('pkg:') || trimmed.startsWith('light:')
  })
}

/**
 * @param {Record<string, string>} files
 */
export function filesInvokeCapability(files) {
  const bodies = Object.values(files || {})
  return bodies.some(
    (body) =>
      typeof body === 'string' &&
      /sepzok\.capability\.invoke|capability\.invoke\s*\(/.test(body),
  )
}

/**
 * @param {{ meta?: Record<string, unknown>, files?: Record<string, string> }} input
 */
export function runMetaGate(input) {
  const meta = input.meta && typeof input.meta === 'object' ? input.meta : {}
  const files = input.files || {}
  /** @type {string[]} */
  const errors = []
  errors.push(...iconMetaErrors(meta.icon))
  errors.push(...quickActionsMetaErrors(meta.quickActions))
  const actions = meta.quickActions
  if (Array.isArray(actions) && actions.length > 0 && !filesConsumeQuickAction(files)) {
    errors.push(
      '已声明 quickActions，但 files 里没有 sepzok.quickAction.consume()（启动时须 consume 一次）',
    )
  }
  if (requestsLightAppInvoke(meta.requestedCapabilities) && !filesInvokeCapability(files)) {
    errors.push(
      '已声明 requestedCapabilities（pkg: / light:），但 files 里没有 sepzok.capability.invoke',
    )
  }
  return { ok: errors.length === 0, errors }
}
