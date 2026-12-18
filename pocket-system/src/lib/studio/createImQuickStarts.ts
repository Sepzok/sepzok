/**
 * 对话页空态的快速开始：在「找灵感」下面给几个方向，点击等同于在灵感范围里选了该方向。
 * 标签只读分类表，不在这里写第二份文案；顺序按下面的清单，清单里的方向在表里不存在就不显示。
 */
export const CREATE_IM_QUICK_START_CATEGORY_IDS = [
  'app:工具',
  'app:生活',
  'app:家居',
  'app:学习',
] as const

export type CreateImQuickStart = { id: string; label: string }

/** `chips` 是灵感范围的分类行（id 形如 `cat:<分类 id>`）。 */
export function resolveCreateImQuickStarts(
  chips: readonly { id: string; label: string }[],
): CreateImQuickStart[] {
  const out: CreateImQuickStart[] = []
  for (const categoryId of CREATE_IM_QUICK_START_CATEGORY_IDS) {
    const hit = chips.find((chip) => chip.id === `cat:${categoryId}`)
    if (hit) out.push({ id: hit.id, label: hit.label })
  }
  return out
}
