import type { AppIcon } from '../../types'
import { addHostWork, nowMs } from '../diagnostics/hostWork.ts'
import { t } from '../i18n/runtime.ts'
import {
  getCachedIconPaths,
  hasCachedIconId,
  isValidIconIdFormat,
  registerSeedIcon,
  setIconCacheReseedForTests,
} from './iconCache.ts'

export interface CatalogIconDef {
  id: string
  /** One-line Chinese use */
  title: string
  /** Inner stroke markup for 24×24 viewBox (paths/lines/circles/rects) */
  paths: string
}

/** Lucide-style stroke icons (MIT); no emoji. */
const DEFS: CatalogIconDef[] = [
  {
    id: 'calendar',
    title: '日历 / 日程',
    paths: `<rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/>`,
  },
  {
    id: 'checklist',
    title: '待办 / 清单',
    paths: `<path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/>`,
  },
  {
    id: 'note',
    title: '笔记 / 备忘',
    paths: `<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>`,
  },
  {
    id: 'receipt',
    title: '单据 / 记账',
    paths: `<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6"/><path d="M16 12h-6"/><path d="M10 16h4"/>`,
  },
  {
    id: 'cart',
    title: '购物 / 电商',
    paths: `<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>`,
  },
  {
    id: 'wallet',
    title: '钱包 / 财务',
    paths: `<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>`,
  },
  {
    id: 'fitness',
    title: '健身 / 运动',
    paths: `<path d="M14.4 14.4 9.6 9.6"/><path d="M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z"/><path d="m21.5 21.5-1.4-1.4"/><path d="M3.9 3.9 2.5 2.5"/><path d="M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1 2.828-2.829l-1.767-1.768a2 2 0 1 1 2.829-2.829z"/>`,
  },
  {
    id: 'food',
    title: '餐饮 / 食谱',
    paths: `<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>`,
  },
  {
    id: 'travel',
    title: '出行 / 旅行',
    paths: `<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>`,
  },
  {
    id: 'home',
    title: '首页 / 家居',
    paths: `<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>`,
  },
  {
    id: 'work',
    title: '工作 / 办公',
    paths: `<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>`,
  },
  {
    id: 'chat',
    title: '聊天 / 消息',
    paths: `<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>`,
  },
  {
    id: 'camera',
    title: '相机 / 拍摄',
    paths: `<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>`,
  },
  {
    id: 'music',
    title: '音乐 / 播客',
    paths: `<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>`,
  },
  {
    id: 'book',
    title: '阅读 / 学习',
    paths: `<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>`,
  },
  {
    id: 'map',
    title: '地图 / 导航',
    paths: `<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>`,
  },
  {
    id: 'clock',
    title: '计时 / 闹钟',
    paths: `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`,
  },
  {
    id: 'heart',
    title: '健康 / 收藏',
    paths: `<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>`,
  },
  {
    id: 'star',
    title: '评分 / 精选',
    paths: `<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>`,
  },
  {
    id: 'settings',
    title: '设置 / 偏好',
    paths: `<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>`,
  },
  {
    id: 'tools',
    title: '工具 / 维修',
    paths: `<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>`,
  },
  {
    id: 'cloud',
    title: '云同步 / 天气',
    paths: `<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>`,
  },
  {
    id: 'code',
    title: '开发 / 脚本',
    paths: `<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>`,
  },
  {
    id: 'photo',
    title: '相册 / 图片',
    paths: `<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>`,
  },
  {
    id: 'bell',
    title: '提醒 / 通知',
    paths: `<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>`,
  },
  {
    id: 'folder',
    title: '文件 / 归档',
    paths: `<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>`,
  },
  {
    id: 'tag',
    title: '标签 / 分类',
    paths: `<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>`,
  },
  {
    id: 'coffee',
    title: '咖啡 / 休息',
    paths: `<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>`,
  },
  {
    id: 'pill',
    title: '用药 / 健康提醒',
    paths: `<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>`,
  },
  {
    id: 'briefcase',
    title: '商务 / 项目',
    paths: `<path d="M12 12h.01"/><path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M22 13a18.15 18.15 0 0 1-20 0"/><rect width="20" height="14" x="2" y="6" rx="2"/>`,
  },
  {
    id: 'plus',
    title: '新建 / 创建',
    paths: `<path d="M5 12h14"/><path d="M12 5v14"/>`,
  },
  {
    id: 'mic',
    title: '听写 / 语音',
    paths: `<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/>`,
  },
  {
    id: 'compass',
    title: '发现 / 指南',
    paths: `<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>`,
  },
  {
    id: 'smartphone',
    title: '设备 / 手机',
    paths: `<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>`,
  },
  {
    id: 'popal',
    title: '随造 / 默认',
    paths: '<path d="M4 20V4h16v6H10v10Z"/><circle cx="17" cy="17" r="3"/>',
  },
]

/** Missing / loading / error list glyph. Builtin seed, not a letter tile. */
export const DEFAULT_APP_ICON_ID = 'popal'

const BY_ID = new Map(DEFS.map((d) => [d.id, d]))

export const APP_ICON_IDS = DEFS.map((d) => d.id)

function registerAllSeeds(): void {
  for (const d of DEFS) {
    registerSeedIcon(d.id, d.paths)
  }
}

registerAllSeeds()
setIconCacheReseedForTests(registerAllSeeds)

export function iconCatalogTitle(id: string): string {
  return t(`studio.icon.${id}`)
}

export function listAppIcons(): CatalogIconDef[] {
  return DEFS.map((d) => ({ ...d, title: iconCatalogTitle(d.id) }))
}

export function getAppIconDef(id: string): CatalogIconDef | undefined {
  const nid = id.trim()
  const seed = BY_ID.get(nid)
  if (seed) return { ...seed, title: iconCatalogTitle(nid) }
  const paths = getCachedIconPaths(nid)
  if (!paths) return undefined
  return { id: nid, title: nid, paths }
}

/** True for builtin seeds or icons already in memory cache. */
export function hasAppIconId(id: string): boolean {
  const nid = id.trim()
  return BY_ID.has(nid) || hasCachedIconId(nid)
}

export { isValidIconIdFormat }

const COLOR_RE = /^(currentColor|#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6})$/

/** Validate / normalize color for SVG embedding. */
export function sanitizeIconColor(
  value: string | undefined,
  fallback: string,
): string {
  if (value === undefined || value === '') return fallback
  const t = value.trim()
  if (!COLOR_RE.test(t)) {
    throw new Error(`非法颜色（仅支持 hex 或 currentColor）：${t.slice(0, 24)}`)
  }
  return t
}

export function normalizeAppIcon(raw: unknown): AppIcon | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const o = raw as Record<string, unknown>
  if (o.kind !== 'catalog') return undefined
  if (typeof o.id !== 'string') return undefined
  const id = o.id.trim()
  // Keep Lucide ids on import even before the local catalog hydrates.
  if (!hasAppIconId(id) && !isValidIconIdFormat(id)) return undefined
  const icon: AppIcon = { kind: 'catalog', id }
  if (typeof o.color === 'string' && o.color.trim()) {
    try {
      icon.color = sanitizeIconColor(o.color, '')
    } catch {
      /* drop invalid */
    }
    if (!icon.color) delete icon.color
  }
  if (typeof o.background === 'string' && o.background.trim()) {
    try {
      icon.background = sanitizeIconColor(o.background, '')
    } catch {
      /* drop invalid */
    }
    if (!icon.background) delete icon.background
  }
  return icon
}

export type AppIconGlyphLook = {
  glyphScale: number
  strokeWidth: number
}

export interface RenderAppIconOptions {
  /** Prefer solid colors (for PNG raster / Android). */
  forRaster?: boolean
  size?: number
  /** Launcher look baked into raster output; omit for legacy / export callers. */
  look?: AppIconGlyphLook
}

const DEFAULT_UI_COLOR = 'currentColor'
const DEFAULT_RASTER_COLOR = '#f0f5f2'
const DEFAULT_RASTER_BG = '#1d3a2d'

/**
 * Compose a host SVG for an AppIcon. Transparent background unless background set
 * (raster mode always paints a rounded tile).
 */
function glyphGroupTransform(look?: AppIconGlyphLook): string {
  if (!look) return 'translate(4 4)'
  return `translate(16 16) scale(${look.glyphScale}) translate(-12 -12)`
}

/** Compose glyph: seed bare paths vs Lucide body (has currentColor / stroke attrs). */
function composeGlyph(
  paths: string,
  color: string,
  look?: AppIconGlyphLook,
): string {
  const strokeWidth = look?.strokeWidth ?? 2
  const transform = glyphGroupTransform(look)
  if (paths.includes('currentColor') || /\bstroke\s*=/.test(paths)) {
    let colored = paths.split('currentColor').join(color)
    if (look && /\bstroke-width\s*=/.test(colored)) {
      colored = colored.replace(
        /\bstroke-width\s*=\s*["'][^"']*["']/g,
        `stroke-width="${strokeWidth}"`,
      )
    }
    return `<g transform="${transform}">${colored}</g>`
  }
  return `<g transform="${transform}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`
}

export function renderAppIconSvg(
  icon: AppIcon,
  options?: RenderAppIconOptions,
): string {
  const t0 = nowMs()
  try {
    const paths =
      getCachedIconPaths(icon.id) ?? getAppIconDef(icon.id)?.paths
    if (!paths) throw new Error(`未知图标 id：${icon.id}`)

    const forRaster = Boolean(options?.forRaster)
    const size = options?.size ?? 32
    const color = sanitizeIconColor(
      icon.color,
      forRaster ? DEFAULT_RASTER_COLOR : DEFAULT_UI_COLOR,
    )
    let background: string | undefined
    if (icon.background) {
      background = sanitizeIconColor(icon.background, DEFAULT_RASTER_BG)
    } else if (forRaster) {
      background = DEFAULT_RASTER_BG
    }

    const bg =
      background !== undefined
        ? `<rect width="32" height="32" rx="8" fill="${background}"/>`
        : ''

    // Icon glyph inset in 32×32 tile (4px padding → 24×24 Lucide space)
    const glyph = composeGlyph(paths, color, options?.look)

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${bg}${glyph}</svg>`
  } finally {
    addHostWork('icon_svg', nowMs() - t0)
  }
}

export function appIconDataUrl(
  icon: AppIcon,
  options?: RenderAppIconOptions,
): string {
  const svg = renderAppIconSvg(icon, options)
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Text listing for Agent list_icons tool (builtin seeds only). */
export function formatAppIconList(): string {
  const lines = DEFS.map((d) => `- ${d.id}：${iconCatalogTitle(d.id)}`)
  return [
    t('studio.icon.listBuiltin', { count: DEFS.length }),
    t('studio.icon.listLucideHint'),
    ...lines,
  ].join('\n')
}
