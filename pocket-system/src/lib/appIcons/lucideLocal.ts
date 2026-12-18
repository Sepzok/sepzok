import { LUCIDE_ALIASES, LUCIDE_SEARCH } from './lucideSearch.generated.ts'

export interface LucideSearchHit {
  id: string
  qualified: string
}

const SEARCH_LIMIT = 24

/** Seed Chinese titles (catalog.ts). Custom ids like popal stay searchable offline. */
const SEED_HAY: ReadonlyArray<readonly [string, string]> = [
  ['calendar', '日历 日程'],
  ['checklist', '待办 清单'],
  ['note', '笔记 备忘'],
  ['receipt', '单据 记账'],
  ['cart', '购物 电商'],
  ['wallet', '钱包 财务'],
  ['fitness', '健身 运动'],
  ['food', '餐饮 食谱'],
  ['travel', '出行 旅行'],
  ['home', '首页 家居'],
  ['work', '工作 办公'],
  ['chat', '聊天 消息'],
  ['camera', '相机 拍摄'],
  ['music', '音乐 播客'],
  ['book', '阅读 学习'],
  ['map', '地图 导航'],
  ['clock', '计时 闹钟'],
  ['heart', '健康 收藏'],
  ['star', '评分 精选'],
  ['settings', '设置 偏好'],
  ['tools', '工具 维修'],
  ['cloud', '云同步 天气'],
  ['code', '开发 脚本'],
  ['photo', '相册 图片'],
  ['bell', '提醒 通知'],
  ['folder', '文件 归档'],
  ['tag', '标签 分类'],
  ['coffee', '咖啡 休息'],
  ['pill', '用药 健康提醒'],
  ['briefcase', '商务 项目'],
  ['plus', '新建 创建'],
  ['mic', '听写 语音'],
  ['compass', '发现 指南'],
  ['popal', '随造 默认'],
]

export function resolveLucideId(id: string): string {
  return LUCIDE_ALIASES[id] ?? id
}

const LUCIDE_ID_SET: ReadonlySet<string> = (() => {
  const ids = new Set<string>()
  for (const [id] of LUCIDE_SEARCH) ids.add(id)
  for (const alias of Object.keys(LUCIDE_ALIASES)) {
    ids.add(alias)
    ids.add(LUCIDE_ALIASES[alias]!)
  }
  return ids
})()

/** Sync: id is in the bundled Lucide catalog (or an alias). No cache / network. */
export function isKnownLucideId(id: string): boolean {
  const t = id.trim()
  if (!t) return false
  return LUCIDE_ID_SET.has(t) || LUCIDE_ID_SET.has(resolveLucideId(t))
}

export async function loadLucideBody(id: string): Promise<string | undefined> {
  const canonical = resolveLucideId(id)
  const { LUCIDE_BODIES } = await import('./lucideBodies.generated.ts')
  const body = LUCIDE_BODIES[canonical]
  return typeof body === 'string' && body.trim() ? body : undefined
}

function tokensOf(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/[\s/_]+/)
    .filter(Boolean)
}

function hayMatches(hay: string, tokens: string[]): boolean {
  return tokens.every((tok) => hay.includes(tok))
}

function rankHit(id: string, hay: string, tokens: string[]): number {
  const joined = tokens.join(' ')
  if (id === joined || id === tokens.join('-')) return 0
  if (tokens.length === 1 && id.startsWith(tokens[0])) return 1
  if (tokens.length === 1 && id.includes(tokens[0])) return 2
  if (hay.startsWith(joined)) return 3
  return 4
}

export function searchLucideLocal(
  query: string,
  limit = SEARCH_LIMIT,
): LucideSearchHit[] {
  const tokens = tokensOf(query)
  if (tokens.length === 0) return []
  const capped = Math.min(Math.max(1, Math.floor(limit)), 64)
  const scored: { id: string; rank: number }[] = []
  const seen = new Set<string>()

  const consider = (id: string, hay: string) => {
    if (seen.has(id) || !hayMatches(hay, tokens)) return
    seen.add(id)
    scored.push({ id, rank: rankHit(id, hay, tokens) })
  }

  for (const [id, hay] of LUCIDE_SEARCH) {
    consider(id, hay)
  }
  for (const [id, zh] of SEED_HAY) {
    consider(id, `${id} ${id.replace(/-/g, ' ')} ${zh}`)
  }

  scored.sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id))
  return scored.slice(0, capped).map(({ id }) => ({
    id,
    qualified: `lucide:${id}`,
  }))
}
