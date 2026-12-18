/** Topic-scope brainstorm: combinable pieces, plus mixes of those pieces. */

import type { IdeaComplete } from '../generateIdea.ts'
import { formatDirectionMixSeed } from '../directionTaxonomy/index.ts'
import type {
  BrainstormBoard,
  BrainstormMix,
  InspireBoardCard,
} from './core.ts'
import {
  keepQualityMixes,
  BRAINSTORM_MIX_COUNT,
  BRAINSTORM_MIX_MIN,
  brainstormIdeaRewriteSystem,
  brainstormMedicalAllowLine,
  brainstormMedicalBanLine,
  keywordKey,
  mixKey,
  mixTokens,
  normalizeBrainstormKeyword,
  normalizeMixIdea,
  parseMixIdeas,
} from './core.ts'

/** Interaction kernel for diversity — 「健康」alone is not a kernel. */
export type IdeaKernelId =
  | 'hook_prop'
  | 'shake'
  | 'vibrate'
  | 'timer'
  | 'capture'
  | 'checklist'
  | 'voice'
  | 'sticker'
  | 'calm'
  | 'other'

const IDEA_KERNEL_DEFS: readonly {
  id: IdeaKernelId
  re: RegExp
  cap: number
}[] = [
  { id: 'hook_prop', re: /挂钩/, cap: 1 },
  { id: 'shake', re: /摇一摇|摇晃|甩一甩|甩动/, cap: 2 },
  { id: 'vibrate', re: /震动|震一下|振动/, cap: 2 },
  { id: 'timer', re: /计时|倒计时|掐表|秒表/, cap: 2 },
  { id: 'capture', re: /拍照|扫码|截图/, cap: 2 },
  // Voice before checklist so「语音转成待办」counts as voice, not checklist.
  { id: 'voice', re: /语音|口语|口述|对麦/, cap: 2 },
  { id: 'checklist', re: /清单|勾选|打卡|待办|逐项勾/, cap: 2 },
  { id: 'sticker', re: /贴纸/, cap: 1 },
  { id: 'calm', re: /白噪音|深呼吸|呼吸圆/, cap: 2 },
]

export function primaryIdeaKernel(idea: string): IdeaKernelId {
  const text = idea.trim()
  if (!text) return 'other'
  for (const row of IDEA_KERNEL_DEFS) {
    if (row.re.test(text)) return row.id
  }
  return 'other'
}

export function brainstormIdeaDiversityLine(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Vary interaction kernels in this batch: at most two ideas may share the same loop (vibrate-remind / photo-list / countdown / voice-to-todos); a prop metaphor like hook or sticker at most once.'
    : '同批点子交互内核要岔开：同一种回路（震动提醒 / 拍照建清单 / 倒计时 / 语音转待办）最多两条；挂钩、贴纸一类物件隐喻最多一条。'
}

/** Occasion words discover real needs — not wallpaper for an unrelated loop. */
export function brainstormOccasionNeedLine(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Occasion words discover real needs and hard limits of that situation. If a mix has an occasion, state what is missing or stuck there first; other parts must serve that need. Do not use the occasion only as a setting label, and do not force activities that do not belong there. Playable ideas must come from a real gap or limit in that occasion.'
    : '场合词用来发现该情境的真实需要与硬限制。mix 含场合时先写清缺什么/卡在哪，其它词必须服务该需要；禁止场合只当背景标签，禁止硬塞本不该属于该场合的事。偏游戏须来自该场合真实空档或限制。'
}

/** Seeds: one primary plus optional helpers; drop helpers that do not serve the primary. */
export function brainstormMixSkipLine(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Each seed names one primary and helper candidates (helpers may be from other directions). Stand on the primary. Helpers are optional draws: keep only those that fit, drop the rest, including all of them; do not twist the story to use a helper. Return mix as the 1–3 words the idea stands on, first word primary (need not be a subset of the seed). Prefer keeping user-picked anchors as primary when they still help; swap if keeping them makes the idea forced. If the primary cannot yield a doable, useful, natural idea, return {"skip":true} — do not force an awkward sentence.'
    : '每条种子一个主方向、若干候选辅（辅可来自其它主方向）。主必须站住。辅是候选：各自取舍，用不上就丢掉，可以一个都不用；不要为了用上辅去改主故事。交回的 mix 是点子实际站在的 1～3 个词，第一个是主，不必是原种子子集。已选词优先当主；留着会别扭也可以换掉。主也站不住、凑不成一件能实现、有价值、不牵强、不别扭的事就输出 {"skip":true}，不要硬凑。'
}

/** Four bars every brainstorm idea must clear. */
export function brainstormIdeaStandLine(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'The idea must be: (1) doable as a Sepzok light app on this phone — no extra hardware, environment hacks, continuous camera watch, or lock-screen controls the app cannot do; (2) worth opening — the user can say why they need it right now, with an immediate payoff (fewer mistakes, a clear, or one saved step), not a scrap photo/tap log of trivia nobody would pull out a phone for; (3) not forced — words serve one need, do not twist the story just to use a seed word; (4) natural — reads like one concrete thing someone would build.'
    : '点子须同时满足：能实现（这台手机上的轻应用做完；不靠另买配件、改造环境，也不靠应用做不到的持续盯拍或锁屏操作）、有价值（用的人能说出此刻为什么要打开它，且马上有用处——少做错、过关、或省一步；禁止专程掏手机去拍照或点一下记录没有立刻用处的细枝末节）、不牵强（词服务于同一件需要，不为了用上某个种子词改故事）、不别扭（读出来像一句能动手做的事）。'
}

/** Ideas must be phone light apps — not physical gadgets or environment mods. */
export function brainstormFeasibleLightAppLine(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Each idea must be a Sepzok light app runnable on this phone with features available in this version. Key actions are user-driven taps, choices or text entry — not continuous camera watch of an object, lock-screen controls, or turning footsteps into a metronome. Skip anything that needs new physical hardware, attachments, or changing the environment (magnetic scrapers, foot pedals, bottle rings, custom mounts). If it cannot be done on the phone, skip.'
    : '点子必须是随造轻应用：只靠这台手机上当前版本提供的能力就能做完。关键操作是用户主动点击、选择或填写；不要写成锁屏上操作、镜头持续盯着某物、或把脚步听成节拍器。禁止发明另买/另装的实体配件或改造环境才能成立的方案（磁刮、脚踏板、瓶身环、专用支架等）；环境或硬件做不到就 skip。'
}

/** Drop empty / skipped ideas; keep mix+idea rows that can become cards. */
export { keepQualityMixes, mixIdeaCardParts, mixIdeaCardText } from './core.ts'

/** Cap repeated interaction kernels; refill to min only if the batch would otherwise be too short. */
export function diversifyMixKernels(
  mixes: readonly BrainstormMix[],
  minKeep = BRAINSTORM_MIX_MIN,
): BrainstormMix[] {
  const counts = new Map<IdeaKernelId, number>()
  const kept: BrainstormMix[] = []
  const overflow: BrainstormMix[] = []
  for (const row of mixes) {
    const kernel = primaryIdeaKernel(row.idea)
    const def = IDEA_KERNEL_DEFS.find((item) => item.id === kernel)
    const cap = def?.cap ?? Number.POSITIVE_INFINITY
    const n = counts.get(kernel) ?? 0
    if (n < cap) {
      kept.push(row)
      counts.set(kernel, n + 1)
    } else {
      overflow.push(row)
    }
  }
  for (const row of overflow) {
    if (kept.length >= minKeep) break
    kept.push(row)
  }
  return kept
}

export function diversifyBoardIdeaKernels(board: BrainstormBoard): BrainstormBoard {
  return {
    parts: board.parts,
    mixes: diversifyMixKernels(board.mixes),
  }
}

/** Glue words that must not alone trigger a diversity rewrite. */
const IDEA_LOOP_STOPWORDS = new Set([
  '时候',
  '手机',
  '用手机',
  '轻应用',
  '用户',
  '自己',
  '一下',
  '一个',
  '可以',
  '进行',
  '通过',
  '然后',
  '这个',
  '那个',
  '我们',
  '他们',
  '或者',
  '以及',
  '需要',
  '帮助',
  '提供',
  '实现',
  '做成',
  '变成',
  '应用',
  '功能',
  '提醒',
  '记录',
  '管理',
  '统计',
  '设置',
  '打开',
  '使用',
  '完成',
  '开始',
  '结束',
  '之后',
  '之前',
  '里面',
  '上面',
  '下面',
  '这里',
  '那里',
  '什么',
  '怎么',
  '这样',
  '那样',
  '每天',
  '今天',
  '明天',
  '记一下',
  '看一下',
  '点一下',
])

const HAN_RUN = /[\u4e00-\u9fff]+/g

export function extractIdeaLoopMarkers(idea: string): string[] {
  const text = idea.trim()
  if (!text) return []
  const out = new Set<string>()
  for (const run of text.match(HAN_RUN) ?? []) {
    for (let n = 2; n <= Math.min(4, run.length); n++) {
      for (let i = 0; i + n <= run.length; i++) {
        const gram = run.slice(i, i + n)
        if (!IDEA_LOOP_STOPWORDS.has(gram)) out.add(gram)
      }
    }
  }
  return [...out]
}

/** Shared interaction phrases appearing in many ideas (unknown kernels like 摇一摇). */
export function findCrowdedIdeaLoops(
  ideas: readonly string[],
): { marker: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const idea of ideas) {
    const seen = new Set(extractIdeaLoopMarkers(idea))
    for (const marker of seen) {
      counts.set(marker, (counts.get(marker) ?? 0) + 1)
    }
  }
  const ideaCount = Math.max(1, ideas.length)
  // Only length≥3 markers (二字场合如地铁/通勤太易误触).
  // Drop narrative glue like「把手机 / 应用按」so normal batches stay one-call.
  const gluePrefix =
    /^(应用|把|让|用|对|给|在|从|向|被|将|每|最|自动|根据|提醒|早高峰|通勤|地铁|公交)/
  const glueSuffix = /(手机|应用|时候|一下|一条|一张|你|我)$/
  // Known interaction loops always count; unknown loops need ≥40% of the batch.
  const suspicious =
    /摇一摇|摇晃|甩一摇|甩动|翻转|翻面|扣在|震一下|震动|倒计时|掐表|拍照|扫码|语音|挂钩|贴纸|白噪音|深呼吸/
  return [...counts.entries()]
    .filter(([marker, count]) => {
      if (marker.length < 3 || count < 3) return false
      if (/应用/.test(marker)) return false
      if (gluePrefix.test(marker) || glueSuffix.test(marker)) return false
      if (suspicious.test(marker)) return true
      return count / ideaCount >= 0.4
    })
    .map(([marker, count]) => ({ marker, count }))
    .sort((a, b) => b.count - a.count || b.marker.length - a.marker.length)
}

export function topNamedIdeaKernelShare(mixes: readonly BrainstormMix[]): {
  kernel: IdeaKernelId | 'none'
  share: number
} {
  if (!mixes.length) return { kernel: 'none', share: 0 }
  const counts = new Map<IdeaKernelId, number>()
  for (const row of mixes) {
    const kernel = primaryIdeaKernel(row.idea)
    if (kernel === 'other') continue
    counts.set(kernel, (counts.get(kernel) ?? 0) + 1)
  }
  let top: IdeaKernelId | 'none' = 'none'
  let n = 0
  for (const [kernel, count] of counts) {
    if (count > n) {
      top = kernel
      n = count
    }
  }
  return { kernel: top, share: n / mixes.length }
}

/** True when a second LLM rewrite is worth the cost. */
export function needsIdeaDiversifyRewrite(mixes: readonly BrainstormMix[]): boolean {
  if (mixes.length < 4) return false
  if (findCrowdedIdeaLoops(mixes.map((row) => row.idea)).length > 0) return true
  const { share } = topNamedIdeaKernelShare(mixes)
  return share > 0.34
}

export function buildIdeaRewriteUserMessage(opts: {
  locale: 'zh-CN' | 'en'
  mixes: readonly BrainstormMix[]
  crowdedMarkers?: readonly string[]
  allowMedical?: boolean
}): string {
  const markers =
    opts.crowdedMarkers ??
    findCrowdedIdeaLoops(opts.mixes.map((row) => row.idea)).map(
      (row) => row.marker,
    )
  const lines =
    opts.locale === 'en'
      ? [
          'Language: en',
          'Rewrite ideas so interaction kernels diverge. Keep each mix string identical and same order:',
        ]
      : [
          '语言：zh-CN',
          '改写点子，让交互内核岔开。每条 mix 字符串保持不变，顺序不变：',
        ]
  lines.push(brainstormIdeaDiversityLine(opts.locale))
  lines.push(brainstormOccasionNeedLine(opts.locale))
  lines.push(brainstormMixSkipLine(opts.locale))
  lines.push(brainstormIdeaStandLine(opts.locale))
  lines.push(brainstormFeasibleLightAppLine(opts.locale))
  lines.push(
    opts.allowMedical === true
      ? brainstormMedicalAllowLine(opts.locale)
      : brainstormMedicalBanLine(opts.locale),
  )
  if (markers.length) {
    const shown = markers.slice(0, 8).join(opts.locale === 'en' ? ' / ' : ' / ')
    lines.push(
      opts.locale === 'en'
        ? `Crowded loops to break up: ${shown}`
        : `扎堆说法（多数条目要换回路）：${shown}`,
    )
  }
  for (const row of opts.mixes) {
    lines.push(`- mix: ${row.mix}`)
    lines.push(`  idea: ${row.idea}`)
  }
  return lines.join('\n')
}

export function mergeRewrittenMixIdeas(
  original: readonly BrainstormMix[],
  rewritten: readonly BrainstormMix[],
): BrainstormMix[] {
  const byKey = new Map<string, string | null>()
  for (const row of rewritten) {
    const bits = mixTokens(row.mix)
    if (bits.length < 1) continue
    const idea = normalizeMixIdea(row.idea)
    byKey.set(mixKey(bits), idea || null)
  }
  const out: BrainstormMix[] = []
  for (const row of original) {
    const bits = mixTokens(row.mix)
    if (bits.length < 1) continue
    const key = mixKey(bits)
    if (byKey.has(key)) {
      const next = byKey.get(key)
      if (!next) continue // skip:true / empty idea — drop, do not keep awkward original
      out.push({ mix: row.mix, idea: next })
      continue
    }
    // Also accept shortened rewrite keyed by subset bits already merged above via exact key only.
    out.push(row)
  }
  return keepQualityMixes(out)
}

export async function rewriteCrowdedMixIdeasInternal(opts: {
  locale: 'zh-CN' | 'en'
  mixes: readonly BrainstormMix[]
  allowMedical?: boolean
  signal?: AbortSignal
  complete: IdeaComplete
  createSessionAppId?: string
}): Promise<BrainstormMix[]> {
  const original = [...opts.mixes]
  if (!needsIdeaDiversifyRewrite(original)) return original
  const markers = findCrowdedIdeaLoops(original.map((row) => row.idea)).map(
    (row) => row.marker,
  )
  const user = buildIdeaRewriteUserMessage({
    locale: opts.locale,
    mixes: original,
    crowdedMarkers: markers,
    allowMedical: opts.allowMedical,
  })
  const messages = [
    { role: 'system' as const, content: brainstormIdeaRewriteSystem(opts.locale) },
    { role: 'user' as const, content: user },
  ]
  try {
    const raw = await opts.complete({
      messages,
      signal: opts.signal,
      temperature: 0.7,
      appId: opts.createSessionAppId,
    })
    const wanted = original.map((row) => row.mix)
    const parsed = parseMixIdeas(raw, wanted)
    const merged = mergeRewrittenMixIdeas(original, parsed)
    // All-skip rewrite must not wipe a usable batch.
    return merged.length ? merged : original
  } catch {
    return original
  }
}


export function remixAnchoredMixes(opts: {
  parts: readonly string[]
  anchors: readonly string[]
  /** Capability and connection labels. Each mix includes one when this list is set. */
  context?: readonly string[]
  exclude?: readonly string[]
  salt?: number
  cap?: number
}): string[] {
  const parts: string[] = []
  for (const row of opts.parts) {
    const word = normalizeBrainstormKeyword(row)
    if (!word || parts.some((kept) => keywordKey(kept) === keywordKey(word))) continue
    parts.push(word)
  }
  const partKeys = new Set(parts.map(keywordKey))
  const anchors: string[] = []
  for (const row of opts.anchors) {
    const word = normalizeBrainstormKeyword(row)
    if (!word || !partKeys.has(keywordKey(word))) continue
    if (anchors.some((kept) => keywordKey(kept) === keywordKey(word))) continue
    anchors.push(word)
  }
  const context: string[] = []
  for (const row of opts.context ?? []) {
    const word = normalizeBrainstormKeyword(row).replace(/[+＋]/g, '')
    if (!word) continue
    if (context.some((kept) => keywordKey(kept) === keywordKey(word))) continue
    if (anchors.some((kept) => keywordKey(kept) === keywordKey(word))) continue
    context.push(word)
  }
  if (!anchors.length) return []
  const cap = opts.cap ?? BRAINSTORM_MIX_COUNT
  const banned = new Set(
    (opts.exclude ?? []).map((row) => mixKey(mixTokens(row))).filter(Boolean),
  )
  const salt = Math.max(0, Math.floor(opts.salt ?? 0))
  const anchorKeys = new Set(anchors.map(keywordKey))
  const others = parts.filter((word) => !anchorKeys.has(keywordKey(word)))
  const partners = others.length ? others : anchors
  const turn = (list: string[], by: number) => {
    if (!list.length) return list
    const n = ((by % list.length) + list.length) % list.length
    return [...list.slice(n), ...list.slice(0, n)]
  }
  const anchorsSpun = turn(anchors, salt)
  const partnersSpun = turn(partners, salt)
  const contextSpun = turn(context, salt)
  const contextKeys = new Set(context.map(keywordKey))
  const candidates: string[][] = []
  const takeHelpers = (from: string[], start: number, count: number) => {
    const out: string[] = []
    const seen = new Set<string>()
    if (!from.length) return out
    for (let k = 0; k < from.length && out.length < count; k++) {
      const word = from[(start + k) % from.length]!
      const key = keywordKey(word)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(word)
    }
    return out
  }
  if (anchorsSpun.length >= 2) {
    for (let i = 0; i < anchorsSpun.length; i++) {
      const anchor = anchorsSpun[i]!
      const others = anchorsSpun.filter(
        (word) => keywordKey(word) !== keywordKey(anchor),
      )
      candidates.push([anchor, ...takeHelpers(others, i + salt, 3)])
    }
  }
  for (const [index, anchor] of anchorsSpun.entries()) {
    const partnerCycle = partnersSpun.filter(
      (word) => keywordKey(word) !== keywordKey(anchor),
    )
    const startMax = Math.max(1, partnerCycle.length)
    for (let i = 0; i < startMax; i++) {
      const helperN = Math.min(
        3,
        Math.max(1, Math.min(partnerCycle.length, 3 - (salt % 2))),
      )
      const helpers = takeHelpers(partnerCycle, i + index + salt, helperN)
      if (contextSpun.length) {
        for (const token of contextSpun) {
          const withCtx = [
            token,
            ...helpers.filter((h) => keywordKey(h) !== keywordKey(token)),
          ].slice(0, 3)
          candidates.push([anchor, ...withCtx])
        }
      } else {
        candidates.push([anchor, ...helpers])
      }
    }
  }
  const out: string[] = []
  const seen = new Set<string>()
  const take = (skipBanned: boolean) => {
    for (const bits of candidates) {
      if (out.length >= cap) return
      const clean = bits
        .map((bit) => normalizeBrainstormKeyword(bit))
        .filter(Boolean)
      if (clean.length < 1 || clean.length > 4) continue
      const primary =
        clean.find((bit) => anchorKeys.has(keywordKey(bit))) ?? clean[0]!
      const helpers = clean.filter(
        (bit) => keywordKey(bit) !== keywordKey(primary),
      )
      const ordered = [primary, ...helpers]
      if (new Set(ordered.map(keywordKey)).size !== ordered.length) continue
      if (!anchorKeys.has(keywordKey(primary))) continue
      if (
        contextKeys.size &&
        !ordered.some((bit) => contextKeys.has(keywordKey(bit)))
      ) {
        continue
      }
      const key = mixKey(ordered)
      if (seen.has(key) || (skipBanned && banned.has(key))) continue
      seen.add(key)
      out.push(formatDirectionMixSeed({ primary, helpers }))
    }
  }
  take(true)
  if (out.length < BRAINSTORM_MIX_MIN) take(false)
  return out
}

/** Fold capability and connection labels into mixes that did not already name them. */
export function weaveMixContext(
  mixes: readonly BrainstormMix[],
  context: readonly string[],
  salt = 0,
): BrainstormMix[] {
  const tokens: string[] = []
  for (const row of context) {
    const word = normalizeBrainstormKeyword(row).replace(/[+＋]/g, '')
    if (!word || tokens.some((kept) => keywordKey(kept) === keywordKey(word))) continue
    tokens.push(word)
  }
  return mixes
    .map((row, index) => {
      const bits = mixTokens(row.mix).filter(
        (bit) => !tokens.some((token) => keywordKey(token) === keywordKey(bit)),
      )
      const nextMix = !tokens.length
        ? bits.join('+')
        : [...bits.slice(0, 2), tokens[(index + salt) % tokens.length]!]
            .filter(Boolean)
            .join('+')
      if (mixTokens(nextMix).length < 1) return null
      return {
        mix: nextMix,
        idea: nextMix === row.mix ? row.idea : '',
      }
    })
    .filter((row): row is BrainstormMix => Boolean(row))
}

/** Title + model idea body. Empty idea → no card (do not invent a template). */
export function mixIdeaSpotText(row: BrainstormMix): string {
  const title = row.title?.trim() || ''
  const body = row.idea.trim()
  if (title && body) return `${title}\n${body}`
  return body
}

/** One-card board: drop prior lucky/batch rows. */
export function replaceInspireSpotCard(
  text: string,
  newId: () => string,
): InspireBoardCard[] {
  const body = text.trim()
  if (!body) return []
  const id = newId()
  return [{ id, source: 'lucky', text: body }]
}

