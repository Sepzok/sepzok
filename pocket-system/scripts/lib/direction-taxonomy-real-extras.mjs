/**
 * Extra L4 direction words for a few L3 keys, plus filters.
 * Labels stay category words (like L1–L3): never pad shells, never
 * compound templates, never idea-length phrases, never fill-to-N from a pool.
 */

/** Curated extra L4 direction words keyed by L3. */
const CURATED_L3 = {
  待办: ['优先级', '跟进', '等待', '延期', '切片', '开列', '清零', '回顾'],
  打断恢复: ['回看', '断点', '快照', '屏蔽'],
  决策辅助: ['二选一', '加权', '利弊', '决断'],
  番茄: ['经典', '深工', '自定义', '组间', '静默', '记次'],
  倒计时: ['烤焙', '演讲', '考试', '泡茶', '面膜', '洗衣'],
  秒表: ['分段', '发言', '辩论', '打点', '圈速'],
  三消: ['步数', '冰块', '重力', '连击', '障碍', '收集', '限时'],
  塔防: ['波次', '升级', '迷宫', '克制', '减速', '支援', 'Boss', '迷雾'],
}

const SHELL_RE =
  /变体甲|变体乙|极简版|进阶版|主题周|夜间模式向|单手向|横屏向|短局向|本机离线向/

const COMPOUND_RE =
  /^(今日|本周|出差|睡前|通勤|周末|短局|双人|限时|无尽|本地|合租|办公室).+/

/** Idea-phrase endings only. Do not block standalone category words (便签/提纲/备忘). */
const IDEAISH_RE = /三件$|矩阵$|练习器$|教学关$|对照表$|夜场$/

/**
 * Sibling category words for this L3 only. Do not pad from a generic L1 pool.
 * @param {string[]} path
 * @param {string[]} existing
 */
export function realExtrasFor(path, existing = []) {
  const l2 = path[2] || ''
  const l3 = path[path.length - 1] || ''
  const curated = CURATED_L3[l3] || CURATED_L3[`${l2}/${l3}`] || []
  const out = []
  const seen = new Set(existing.map((x) => String(x).trim()).filter(Boolean))

  for (const label of curated) {
    const t = String(label || '').trim()
    if (!t || t.length > 6) continue
    if (SHELL_RE.test(t) || COMPOUND_RE.test(t) || IDEAISH_RE.test(t)) continue
    if (seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out
}

export { SHELL_RE, COMPOUND_RE, IDEAISH_RE }
