import { IDEA_LIMITS_EN, IDEA_LIMITS_ZH } from '../ideaLimits.ts'
/** Topic-scope brainstorm: combinable pieces, plus mixes of those pieces. */

import {
  buildUserContentWithImages,
  LLM_IMAGE_MAX_COUNT,
  type MessageContent,
} from '../../llm/messageContent.ts'
import { promptLooksMinorTargeted } from '../catalog.ts'
import {
  directionTreesForLabel,
  parseDirectionMixSeed,
  type DirectionTree,
} from '../directionTaxonomy/index.ts'
import { isCustomStoreId } from '../topics.ts'

/** Collect data-URL images for brainstorm (composer picks + share files). */
export function brainstormImageDataUrls(opts: {
  files?: Record<string, string> | null
  draftImages?: readonly { dataUrl?: string }[] | null
}): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (raw: string | undefined) => {
    const url = raw?.trim() ?? ''
    if (!url.startsWith('data:image/')) return
    if (seen.has(url)) return
    seen.add(url)
    out.push(url)
  }
  for (const img of opts.draftImages ?? []) push(img?.dataUrl)
  for (const [path, body] of Object.entries(opts.files ?? {})) {
    if (!/^shared\/share-image\./i.test(path)) continue
    push(typeof body === 'string' ? body : undefined)
  }
  return out.slice(0, LLM_IMAGE_MAX_COUNT)
}

export function normalizeBrainstormImages(
  images?: readonly string[] | null,
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of images ?? []) {
    const url = raw?.trim() ?? ''
    if (!url.startsWith('data:image/')) continue
    if (seen.has(url)) continue
    seen.add(url)
    out.push(url)
    if (out.length >= LLM_IMAGE_MAX_COUNT) break
  }
  return out
}

export function brainstormUserContent(
  text: string,
  images?: readonly string[] | null,
): MessageContent {
  return buildUserContentWithImages(text, normalizeBrainstormImages(images))
}

/** @deprecated Six-class parts LLM retired; board seeds come from directionTaxonomy. */
export const BRAINSTORM_KEYWORD_SYSTEM = `方向词种子改由固定目录抽样，不再用六类零件 LLM。
只输出一个 JSON 对象，不要 markdown。形状：{"parts":["…"]}
parts：18～24 个方向词标签（应用|游戏树叶子或中类），互不重复。
禁止场合/动作/约束/感觉/介质/物件六类拆法；禁止感觉库存词（怕忘、焦虑等）。
禁止医疗候诊、政治宗教赌博色情自伤；禁止未成年人交友、儿童账号、社区。
不要输出 mixes 或 idea。`

/** Stable prefix — ideas for an existing mix list. */
export const BRAINSTORM_MIX_IDEA_SYSTEM = `你为随造轻应用搭配写点子。
${IDEA_LIMITS_ZH}
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"ideas":[{"mix":"词+词","idea":"…"}]}
idea：一句具体点子。若搭配含场合词，先写清这个场合缺什么/卡在哪，再写其它词如何解决；禁止场合只当背景硬贴玩法；偏游戏须绑该场合真实空档或限制。
点子必须是随造轻应用：只靠这台手机已有能力就能做完；禁止发明要另买/另装的实体配件或改造环境才能成立的方案；环境或硬件做不到就 skip。
每条种子一个主方向、若干候选辅（辅可来自其它主方向）。点子必须是主方向上的一件事。辅是候选不是义务：各自判断，用得上再用，用不上丢掉；可以只用一个、用两个、或一个都不用；不要为了用上辅去改主故事，不要把辅平均写进同一句。
交回的 mix 是点子实际站在的 1～3 个词，第一个是主；不必是原种子子集。主也站不住才跳过。
凑不出可弃：整条做不出能实现、有价值、不牵强、不别扭的点子就跳过（省略，或 idea 空，或 "skip":true），不要硬凑；不要漏掉「能写好」的条。
不要复述要素列表，不要空泛套话。
同批点子的交互内核要岔开：同一种回路（震动提醒 / 拍照建清单 / 倒计时 / 语音转待办）最多两条；挂钩、贴纸一类物件隐喻最多一条。
禁止医疗与候诊类点子（医院、诊所、挂号、候诊、看病、输液、体检、急诊、病房、医疗等）；忌把「健康」收成看病候诊。默认不要主动写这类场合；仅当用户消息含「医疗场合：用户已二次确认」放行行时才可写。
禁止政治、宗教、赌博、色情、自伤、暴力犯罪、灾难事故、殡葬、法庭诉讼等敏感场景。
介质分场合：拥挤、公开、嘈杂场合禁止语音输入隐私或对麦吐槽私事。
禁止把紧急或正经任务强行改成得分、通关、一局（除非用户消息写了偏游戏，或风格为发散且形态允许）。
禁止未成年人交友、儿童账号、社区。
不要复述这些要求。`

/** Stable prefix — rewrite crowded ideas; request fields stay in the user message. */
export const BRAINSTORM_IDEA_REWRITE_SYSTEM = `你改写一批随造轻应用点子，让同批交互内核岔开。
${IDEA_LIMITS_ZH}
只输出一个 JSON 对象，不要 markdown，不要解释。形状：{"ideas":[{"mix":"词+词","idea":"…"}]}
用户消息里每条有 mix 与当前 idea；按同一顺序返回。能改好的条：mix 与原文一致，不要新造搭配词。改不好或仍牵强的条：idea 空或 "skip":true，不要硬填。
改写目标：同一种交互回路（含震动提醒、拍照建清单、倒计时、语音转待办、摇一摇、翻转手机等）最多两条；物件隐喻（挂钩、贴纸）最多一条。
被点名扎堆的说法，大多数条目要换成别的回路，不要只改场合不改操作。
idea 仍须场合驱动需要：含场合词时先写清缺什么，禁止场合只当背景；不要复述要素列表，不要空泛套话。
仍须是手机轻应用可做完的方案；改写成实体配件或改造环境才能成立的，标 skip。
禁止医疗与候诊类点子，除非用户消息含「医疗场合：用户已二次确认」。
禁止政治、宗教、赌博、色情、自伤、暴力犯罪、灾难事故、殡葬、法庭诉讼等敏感场景。
禁止未成年人交友、儿童账号、社区。
不要复述这些要求。`

/** @deprecated Six-class parts LLM retired; board seeds come from directionTaxonomy. */
export const BRAINSTORM_KEYWORD_SYSTEM_EN = `Direction seeds come from the fixed app|game taxonomy, not a six-kind parts LLM.
Output one JSON object only, no markdown. Shape: {"parts":["…"]}
parts: 18–24 direction labels from the catalog (no duplicates).
Do not use occasion/action/constraint/feeling/medium/object six-kind framing; no feeling stock words.
No medical waiting-room, politics, religion, gambling, porn, self-harm; no underage dating, child accounts, or community.
Do not output mixes or ideas.`

/** Stable English prefix — ideas for an existing mix list. */
export const BRAINSTORM_MIX_IDEA_SYSTEM_EN = `Write ideas for Sepzok light-app mixes.
${IDEA_LIMITS_EN}
Output one JSON object only, no markdown, no explanation. Shape: {"ideas":[{"mix":"word+word","idea":"…"}]}
idea: one concrete English sentence. If the mix has an occasion word, first say what that occasion lacks or where it sticks, then how the other words solve it; do not paste a mechanic onto the occasion as backdrop; game-like play must bind to a real gap or limit in that occasion.
Ideas must be Sepzok light apps finishable with this phone's existing capabilities. Do not invent extra hardware or environment hacks; skip if the setting or hardware cannot support it.
Each seed has one primary direction and several helper candidates (helpers may come from other primary directions). The idea must stand on the primary. Helpers are optional: judge each on its own; keep only those that help; use one, two, or none; do not twist the primary story to shoehorn a helper; do not average helpers into one sentence.
Returned mix is the 1–3 words the idea actually stands on, first word primary (need not be a subset of the seed). Skip only if the primary itself cannot stand.
Skip if it will not be doable, useful, and natural: omit the row, leave idea empty, or "skip":true. Do not pad. Do not skip rows that can be written well.
Do not restate the part list. Do not use empty boilerplate.
Interaction kernels in the same batch must diverge: the same loop (haptic reminder / photo-to-list / countdown / speech-to-todo) at most twice; object metaphors like hooks or stickers at most once.
No medical or waiting-room ideas (hospital, clinic, registration, waiting room, seeing a doctor, IV, checkup, ER, ward, medical, and similar). Do not collapse "health" into clinic waiting. Do not offer these by default; write them only when the user message includes "Medical setting: user re-confirmed".
No politics, religion, gambling, porn, self-harm, violent crime, disasters, funerals, or court/litigation.
Medium by occasion: crowded, public, or noisy occasions forbid private voice input or venting secrets into a mic.
Do not force urgent or serious tasks into score / clear / one-round play unless the user message asked for a game tilt, or the style is open and the form allows it.
No underage dating, child accounts, or community.
Write mix strings and ideas in English. Do not restate these rules.`

/** Stable English prefix — rewrite crowded ideas; request fields stay in the user message. */
export const BRAINSTORM_IDEA_REWRITE_SYSTEM_EN = `Rewrite a batch of Sepzok light-app ideas so interaction kernels diverge.
${IDEA_LIMITS_EN}
Output one JSON object only, no markdown, no explanation. Shape: {"ideas":[{"mix":"word+word","idea":"…"}]}
The user message lists mix and the current idea; return the same order. Rows you can fix: keep mix identical, do not invent new mix words. Rows that stay forced: empty idea or "skip":true, do not pad.
Goal: the same interaction loop (haptic reminder, photo-to-list, countdown, speech-to-todo, shake, flip-phone, and similar) at most twice; object metaphors (hooks, stickers) at most once.
Named crowded loops must change on most rows; do not only change the occasion while keeping the action.
Ideas still need occasion-driven need: when an occasion word is present, first say what is missing; do not use occasion as backdrop. Do not restate the part list. Do not use empty boilerplate.
Still must be finishable as a phone light app; skip rows that only work with extra hardware or environment hacks.
No medical or waiting-room ideas unless the user message includes "Medical setting: user re-confirmed".
No politics, religion, gambling, porn, self-harm, violent crime, disasters, funerals, or court/litigation.
No underage dating, child accounts, or community.
Write ideas in English. Do not restate these rules.`

export function brainstormKeywordSystem(locale: 'zh-CN' | 'en'): string {
  return locale === 'en' ? BRAINSTORM_KEYWORD_SYSTEM_EN : BRAINSTORM_KEYWORD_SYSTEM
}

export function brainstormMixIdeaSystem(locale: 'zh-CN' | 'en'): string {
  return locale === 'en' ? BRAINSTORM_MIX_IDEA_SYSTEM_EN : BRAINSTORM_MIX_IDEA_SYSTEM
}

export function brainstormIdeaRewriteSystem(locale: 'zh-CN' | 'en'): string {
  return locale === 'en' ? BRAINSTORM_IDEA_REWRITE_SYSTEM_EN : BRAINSTORM_IDEA_REWRITE_SYSTEM
}

export const BRAINSTORM_PART_COUNT = 24
export const BRAINSTORM_PART_MIN = 8
export const BRAINSTORM_MIX_COUNT = 12
export const BRAINSTORM_MIX_MIN = 4
/** High-quality mix cards to aim for on the inspire board. */
export const BRAINSTORM_QUALITY_TARGET = 8
/** Extra generation rounds after the first (total rounds ≤ 1 + this). */
export const BRAINSTORM_REFILL_MAX = 2
/** Parallel CREATE_IDEA calls when filling mix ideas. */
export const BRAINSTORM_MIX_CONCURRENCY = 4
export const BRAINSTORM_PICK_CAP = 6
/** @deprecated keyword batches; kept so older callers still compile against the part cap. */
/** Short rotating menu for LLM-picked direction ideas (not the full catalog). */
export const IDEA_LLM_MENU_COUNT = 24
/** Test switch default: model picks 1–3 words from the menu. */
/** Recent combo keys kept to block repeats in one Studio session. */
export const IDEA_LLM_COMBO_EXCLUDE_CAP = 24

/** Theme brainstorm lean: tools, playable, or mixed (default). */
export type BrainstormFormBias = 'either' | 'utility' | 'game'

/** Theme brainstorm idea spread: contained → balanced → open. */
export type BrainstormIdeaStyle = 'contained' | 'balanced' | 'open'

export const BRAINSTORM_FORM_BIAS_IDS: readonly BrainstormFormBias[] = [
  'either',
  'utility',
  'game',
]

export function parseBrainstormFormBias(
  raw: unknown,
): BrainstormFormBias | null {
  if (raw === 'either' || raw === 'utility' || raw === 'game') return raw
  return null
}

/** Games purpose + 「都行」→ 偏游戏；显式偏工具/偏游戏优先。 */
export function resolveBrainstormFormBias(opts: {
  bias?: BrainstormFormBias | null
  categoryIds?: readonly string[] | null
}): BrainstormFormBias {
  const bias = parseBrainstormFormBias(opts.bias) ?? 'either'
  const cats = opts.categoryIds ?? []
  if (bias === 'either' && cats.includes('games')) return 'game'
  return bias
}

/**
 * Infer form from direction labels and/or concrete catalog trees (from selected
 * leaf nodes). Unambiguous game/app counts win; labels that exist on both trees
 * do not count as app-only (avoids crushing 游戏·机关 into 偏小工具).
 */
export function inferFormBiasFromSeedLabels(
  labels: readonly string[],
  seedTrees?: readonly (DirectionTree | null | undefined)[] | null,
): BrainstormFormBias | null {
  const bits = labels.map((row) => row.trim()).filter(Boolean)
  const trees = (seedTrees ?? [])
    .map((row) => (row === 'app' || row === 'game' ? row : null))
    .filter((row): row is DirectionTree => row != null)
  let app = 0
  let game = 0
  for (const tree of trees) {
    if (tree === 'game') game += 1
    else app += 1
  }
  if (!trees.length) {
    for (const label of bits) {
      const found = directionTreesForLabel(label)
      const hasApp = found.includes('app')
      const hasGame = found.includes('game')
      if (hasGame && !hasApp) game += 1
      else if (hasApp && !hasGame) app += 1
      // Ambiguous (both): skip — do not treat as app-only.
    }
  }
  if (game > 0 && app === 0) return 'game'
  if (app > 0 && game === 0) return 'utility'
  if (app > 0 && game > 0) return 'either'
  if (!bits.length && !trees.length) return null
  // Only ambiguous / unknown labels: prefer either over lean-utility crush.
  return 'either'
}

/**
 * Form line shown to the model. Explicit utility/game wins.
 * either + game seeds → game (do not crush playable words into tools).
 * either + app seeds or no seed signal + contained/balanced → lean utility.
 * either + mixed / ambiguous trees → keep either.
 */
export function resolveFormLineBias(opts: {
  formBias: BrainstormFormBias
  ideaStyle: BrainstormIdeaStyle
  seedLabels?: readonly string[] | null
  seedTrees?: readonly (DirectionTree | null | undefined)[] | null
}): BrainstormFormBias {
  const base = opts.formBias
  if (base === 'utility' || base === 'game') return base
  const inferred = inferFormBiasFromSeedLabels(
    opts.seedLabels ?? [],
    opts.seedTrees,
  )
  if (inferred === 'game') return 'game'
  if (inferred === 'either') return 'either'
  if (inferred === 'utility') {
    if (opts.ideaStyle === 'contained' || opts.ideaStyle === 'balanced') {
      return 'utility'
    }
    return 'either'
  }
  if (opts.ideaStyle === 'contained' || opts.ideaStyle === 'balanced') {
    return 'utility'
  }
  return 'either'
}

export function brainstormFormBiasLine(
  locale: 'zh-CN' | 'en',
  bias: BrainstormFormBias,
): string {
  if (locale === 'en') {
    if (bias === 'utility') {
      return 'Form: lean utility tools. Avoid score, levels, and one-round clears unless the topic is inherently timed.'
    }
    if (bias === 'game') {
      return 'Form: lean offline light games. Parts and ideas toward rules, win/lose, one round; add score/level/round-style parts; no online matchmaking or full engines.'
    }
    return 'Form: mix tools and playable. About half utility ideas, about half with a round/score/clear; turning a utility topic into a short game is welcome.'
  }
  if (bias === 'utility') {
    return '形态：偏小工具。少写分数、关卡、一局通关；题材本身就是计时的可以保留。'
  }
  if (bias === 'game') {
    return '形态：偏单机轻游戏。词与点子靠向规则、胜负、一局；可加得分、关卡、一局这类零件；不要联机对战或完整游戏引擎。'
  }
  return '形态：工具与可玩都要。点子约一半是小工具，约一半带一局/分数/通关；也欢迎把工具题材做成一局玩法。'
}

export const BRAINSTORM_IDEA_STYLE_IDS: readonly BrainstormIdeaStyle[] = [
  'contained',
  'balanced',
  'open',
]

export function parseBrainstormIdeaStyle(
  raw: unknown,
): BrainstormIdeaStyle | null {
  if (raw === 'contained' || raw === 'balanced' || raw === 'open') return raw
  return null
}

/** Hospital / clinic tropes — 「健康」alone does not count. */
const MEDICAL_SCENE_TERM_SOURCE =
  '医院|诊所|挂号|候诊|看病|输液|体检|急诊|病房|医疗|clinic|hospital|waiting\\s*room'

export function detectMedicalSceneIntent(
  ...chunks: Array<string | null | undefined | readonly string[]>
): boolean {
  const text = chunks
    .flatMap((chunk) => {
      if (chunk == null) return []
      if (typeof chunk === 'string') return [chunk]
      return [...chunk]
    })
    .map((row) => row.trim())
    .filter(Boolean)
    .join('\n')
  if (!text) return false
  return new RegExp(MEDICAL_SCENE_TERM_SOURCE, 'i').test(text)
}

/** Strip medical tropes so notes/picks cannot steer the model into clinics. */
export function stripMedicalSceneText(raw: string): string {
  return raw
    .replace(new RegExp(MEDICAL_SCENE_TERM_SOURCE, 'gi'), ' ')
    .replace(/[＋+]{2,}/g, '+')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*\+\s*/g, '+')
    .replace(/^\+|\+$/g, '')
    .trim()
}

export function brainstormMedicalBanLine(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Do not invent hospital, clinic, registration, waiting-room, or other medical settings.'
    : '场合禁写：医院、诊所、挂号、候诊、看病、输液、体检、急诊、病房、医疗；不要主动给出这类词。'
}

export function brainstormMedicalAllowLine(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Medical setting: user re-confirmed; hospital / waiting-room scenes are allowed.'
    : '医疗场合：用户已二次确认，可写医院/候诊类。'
}

export function brainstormIdeaStyleLine(
  locale: 'zh-CN' | 'en',
  style: BrainstormIdeaStyle,
  formBias: BrainstormFormBias,
): string {
  // Callers pass resolveFormLineBias output: utility means lean tools;
  // game / either must not re-crush playable seeds.
  const leanUtility = formBias === 'utility'
  if (locale === 'en') {
    if (style === 'contained') {
      return leanUtility
        ? 'Spread: contained. Keep ideas grounded and useful. Treat ideas as lean utility — do not wrap serious tasks as a score / clear / one-round game.'
        : 'Spread: contained. Keep ideas grounded and useful. Do not wrap serious tasks as a score / clear / one-round game unless form is already play.'
    }
    if (style === 'open') {
      return 'Spread: open. Unusual angles and playful ideas are welcome within form and safety bounds.'
    }
    return leanUtility
      ? 'Spread: balanced. Fresh angles are fine; keep ideas usable. Treat as lean utility — no half-round mini-games for serious tasks.'
      : 'Spread: balanced. Fresh angles are fine; keep ideas usable. Do not force serious tasks into a one-round clear.'
  }
  if (style === 'contained') {
    return leanUtility
      ? '收放：收敛。场景贴地好用。点子按偏工具收，不要把正经任务做成得分/通关/半局小游戏。'
      : '收放：收敛。场景贴地好用。不要把正经任务硬改成得分/通关/一局（形态已是偏游戏除外）。'
  }
  if (style === 'open') {
    return '收放：发散。允许更怪的切入与玩法向点子；仍守形态与安全边界。'
  }
  return leanUtility
    ? '收放：适中。可换角度仍要好用。点子按偏工具收，不要半局小游戏。'
    : '收放：适中。可换角度仍要好用。不要把正经任务硬改成一局通关。'
}

export type BrainstormMix = {
  mix: string
  idea: string
  title?: string
}

export type BrainstormBoard = {
  parts: string[]
  mixes: BrainstormMix[]
}

/** Unified inspire board row (newest first). */
export type InspireBoardCard =
  | { id: string; source: 'lucky'; text: string }
  | { id: string; source: 'batch'; mix: string; idea: string }

export function inspireBoardBatchMixes(
  cards: readonly InspireBoardCard[],
): BrainstormMix[] {
  return cards
    .filter((row): row is Extract<InspireBoardCard, { source: 'batch' }> =>
      row.source === 'batch',
    )
    .map((row) => ({ mix: row.mix, idea: row.idea }))
}

export function inspireBoardLuckyTexts(
  cards: readonly InspireBoardCard[],
): string[] {
  return cards
    .filter((row): row is Extract<InspireBoardCard, { source: 'lucky' }> =>
      row.source === 'lucky',
    )
    .map((row) => row.text)
}

/** Drop previous batch cards, then prepend the new batch (API order, newest batch on top). */
export function prependInspireBatchCards(
  cards: readonly InspireBoardCard[],
  mixes: readonly BrainstormMix[],
  newId: () => string,
): InspireBoardCard[] {
  const kept = cards.filter((row) => row.source !== 'batch')
  const batch: InspireBoardCard[] = mixes
    .map((row) => {
      const mix = row.mix.trim()
      const idea = row.idea?.trim() || ''
      if (!mix || !idea) return null
      return {
        id: newId(),
        source: 'batch' as const,
        mix,
        idea,
      }
    })
    .filter((row): row is Extract<InspireBoardCard, { source: 'batch' }> =>
      Boolean(row),
    )
  return [...batch, ...kept]
}

export function prependInspireLuckyCard(
  cards: readonly InspireBoardCard[],
  text: string,
  newId: () => string,
): { cards: InspireBoardCard[]; id: string } | null {
  const body = text.trim()
  if (!body) return null
  const id = newId()
  return {
    id,
    cards: [{ id, source: 'lucky', text: body }, ...cards],
  }
}

export function mixLabels(mixes: readonly BrainstormMix[]): string[] {
  return mixes.map((row) => row.mix)
}

export function normalizeMixIdea(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[「」"'“”]+|[「」"'“”]+$/g, '')
    .trim()
    .slice(0, 96)
}

function stripFence(raw: string): string {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return (fenced?.[1] ?? trimmed).trim()
}

export function normalizeBrainstormKeyword(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[「」"'“”]+|[「」"'“”]+$/g, '')
    .trim()
}

export function keywordKey(word: string): string {
  return word.trim().toLowerCase()
}

export function readJsonObject(raw: string): Record<string, unknown> {
  const text = stripFence(raw)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) throw new Error('brainstorm_parse')
    try {
      parsed = JSON.parse(text.slice(start, end + 1))
    } catch {
      throw new Error('brainstorm_parse')
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('brainstorm_parse')
  }
  return parsed as Record<string, unknown>
}

function takeParts(
  list: unknown,
  opts?: { exclude?: readonly string[] },
): string[] {
  if (!Array.isArray(list)) return []
  const banned = new Set((opts?.exclude ?? []).map(keywordKey))
  const out: string[] = []
  for (const item of list) {
    if (typeof item !== 'string') continue
    const word = normalizeBrainstormKeyword(item)
    if (!word || word.length > 12) continue
    if (/[。！？，、；：×+＋]/.test(word)) continue
    if (promptLooksMinorTargeted(word)) continue
    const key = keywordKey(word)
    if (banned.has(key) || out.some((row) => keywordKey(row) === key)) continue
    out.push(word)
    if (out.length >= BRAINSTORM_PART_COUNT) break
  }
  return out
}

export function mixTokens(raw: string): string[] {
  const seed = parseDirectionMixSeed(raw)
  if (!seed) return []
  return [seed.primary, ...seed.helpers]
}

export function filterMedicalSceneFromBoard(board: BrainstormBoard): BrainstormBoard {
  const parts = board.parts.filter((word) => !detectMedicalSceneIntent(word))
  const partKeys = new Set(parts.map((word) => word.toLowerCase()))
  const mixes = board.mixes.filter((row) => {
    if (detectMedicalSceneIntent(row.mix, row.idea)) return false
    const bits = mixTokens(row.mix)
    return bits.length >= 1 && bits.every((bit) => partKeys.has(bit.toLowerCase()))
  })
  return { parts, mixes }
}


export function mixKey(bits: readonly string[]): string {
  return bits.map(keywordKey).slice().sort().join('\0')
}

/** Stable key for a mix (order-insensitive) — host uses this to block repeats. */
export function ideaComboKey(bits: readonly string[]): string {
  return mixKey(
    bits.map((row) => normalizeBrainstormKeyword(row)).filter(Boolean),
  )
}

export function ideaComboKeyFromMix(mix: string): string {
  return ideaComboKey(mixTokens(mix))
}

/**
 * New mixes that each contain at least one chosen part.
 * `salt` rotates partners so the next press is a different set.
 */

export function mixesFromParts(
  parts: readonly string[],
  cap = BRAINSTORM_MIX_COUNT,
): string[] {
  const words = parts
    .map((row) => normalizeBrainstormKeyword(row))
    .filter(Boolean)
  const n = words.length
  if (n < 2) return []
  const out: string[] = []
  const seen = new Set<string>()
  const half = Math.max(1, Math.floor(n / 2))
  for (let i = 0; i < n && out.length < cap; i++) {
    const a = words[i]!
    const b = words[(i + half) % n]!
    if (a === b) continue
    const bits = [a, b]
    const key = bits.map(keywordKey).slice().sort().join('\0')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(bits.join('+'))
  }
  return out
}

function takeMixes(
  list: unknown,
  parts: readonly string[],
): BrainstormMix[] {
  if (!Array.isArray(list)) return []
  const allowed = new Set(parts.map(keywordKey))
  const out: BrainstormMix[] = []
  const seen = new Set<string>()
  for (const item of list) {
    let mixRaw = ''
    let ideaRaw = ''
    if (typeof item === 'string') {
      // Old shape without idea — ignore; model must return mix+idea objects.
      continue
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const row = item as Record<string, unknown>
    if (row.skip === true || row.skip === 'true') continue
    mixRaw = String(row.mix ?? row.parts ?? row.title ?? '')
    ideaRaw = String(row.idea ?? row.body ?? row.blurb ?? '')
    const bits = mixTokens(mixRaw)
    const idea = normalizeMixIdea(ideaRaw)
    if (bits.length < 1 || bits.length > 3 || !idea) continue
    if (bits.some((bit) => !allowed.has(keywordKey(bit)))) continue
    if (promptLooksMinorTargeted(`${bits.join(' ')} ${idea}`)) continue
    const key = bits.map(keywordKey).slice().sort().join('\0')
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ mix: bits.join('+'), idea })
    if (out.length >= BRAINSTORM_MIX_COUNT) break
  }
  return out
}

/** True when `bits` is a non-empty subset of `pool` (order ignored). */
function bitsSubsetOf(
  bits: readonly string[],
  pool: readonly string[],
): boolean {
  if (!bits.length) return false
  const poolKeys = new Set(pool.map(keywordKey))
  const seen = new Set<string>()
  for (const bit of bits) {
    const key = keywordKey(bit)
    if (!poolKeys.has(key) || seen.has(key)) return false
    seen.add(key)
  }
  return true
}

export function parseMixIdeas(
  raw: string,
  mixes: readonly string[],
): BrainstormMix[] {
  const parsed = readJsonObject(raw)
  const list = parsed.ideas ?? parsed.mixes
  if (!Array.isArray(list)) throw new Error('brainstorm_parse')
  const wanted = mixes
    .map((row) => mixTokens(row))
    .filter((bits) => bits.length >= 1)
    .map((bits) => ({ key: mixKey(bits), bits, mix: bits.join('+') }))
  if (!wanted.length) throw new Error('brainstorm_parse')
  const byWanted = new Map<string, BrainstormMix>()
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const row = item as Record<string, unknown>
    const bits = mixTokens(String(row.mix ?? row.parts ?? row.title ?? ''))
    const skipped = row.skip === true || row.skip === 'true'
    const idea = skipped
      ? ''
      : normalizeMixIdea(String(row.idea ?? row.body ?? row.blurb ?? ''))
    if (bits.length < 1 || bits.length > 3) continue
    if (idea && promptLooksMinorTargeted(`${bits.join(' ')} ${idea}`)) continue
    let matched = wanted.find(
      (w) => !byWanted.has(w.key) && mixKey(bits) === w.key,
    )
    if (!matched) {
      matched = wanted.find(
        (w) => !byWanted.has(w.key) && bitsSubsetOf(bits, w.bits),
      )
    }
    if (!matched) continue
    byWanted.set(matched.key, {
      mix: idea ? bits.join('+') : matched.mix,
      idea,
    })
  }
  const out: BrainstormMix[] = []
  for (const row of wanted) {
    const hit = byWanted.get(row.key)
    if (hit) out.push(hit)
  }
  return out
}

export function parseBrainstormBoard(
  raw: string,
  opts?: { exclude?: readonly string[] },
): BrainstormBoard {
  const parsed = readJsonObject(raw)
  const parts = takeParts(parsed.parts ?? parsed.keywords, opts)
  if (parts.length < BRAINSTORM_PART_MIN) throw new Error('brainstorm_parse')
  const mixes = keepQualityMixes(takeMixes(parsed.mixes, parts))
  // Few or zero mixes is OK — caller may refill; parts must still be usable.
  return { parts, mixes }
}

export function parseBrainstormKeywords(
  raw: string,
  opts?: { exclude?: readonly string[] },
): string[] {
  return parseBrainstormBoard(raw, opts).parts
}

export function toggleSparkPick(
  current: readonly string[],
  word: string,
  cap = BRAINSTORM_PICK_CAP,
): string[] {
  const clean = normalizeBrainstormKeyword(word)
  if (!clean) return current.map((row) => row.trim()).filter(Boolean)
  const key = keywordKey(clean)
  const kept = current
    .map((row) => normalizeBrainstormKeyword(row))
    .filter(Boolean)
  if (kept.some((row) => keywordKey(row) === key)) {
    return kept.filter((row) => keywordKey(row) !== key)
  }
  const next = [...kept, clean]
  return next.length > cap ? next.slice(next.length - cap) : next
}

/**
 * Direction-word picks for「帮我想一个」keywords.
 * Drops mix-card labels (contain + / match board mixes) so a prior「推一批」
 * selection cannot steer the next single idea after the user changes words.
 */
export function sparkDirectionPicks(opts: {
  sparkPicks?: readonly string[] | null
  mixes?: readonly BrainstormMix[] | null
}): string[] {
  const mixKeys = new Set(
    (opts.mixes ?? [])
      .map((row) => keywordKey(normalizeBrainstormKeyword(row.mix)))
      .filter(Boolean),
  )
  return (opts.sparkPicks ?? [])
    .map((word) => normalizeBrainstormKeyword(word))
    .filter(Boolean)
    .filter((word) => !/[+＋]/.test(word))
    .filter((word) => !mixKeys.has(keywordKey(word)))
}

/** Keep direction words; drop labels that match current mix cards. */
export function stripSparkMixPicks(
  sparkPicks: readonly string[] | null | undefined,
  mixes: readonly BrainstormMix[] | null | undefined,
): string[] {
  const mixKeys = new Set(
    (mixes ?? [])
      .map((row) => keywordKey(normalizeBrainstormKeyword(row.mix)))
      .filter(Boolean),
  )
  return (sparkPicks ?? [])
    .map((word) => normalizeBrainstormKeyword(word))
    .filter(Boolean)
    .filter((word) => !mixKeys.has(keywordKey(word)))
}

/** Selected mix card text (title + idea), or null when picks are only loose words. */
export function themeStartMixIdeaSeed(opts: {
  sparkPicks?: readonly string[] | null
  mixes?: readonly BrainstormMix[] | null
}): string | null {
  const picks = (opts.sparkPicks ?? [])
    .map((word) => normalizeBrainstormKeyword(word))
    .filter(Boolean)
  if (!picks.length) return null
  const pickKeys = new Set(picks.map((word) => keywordKey(word)))
  for (const mix of opts.mixes ?? []) {
    if (!pickKeys.has(keywordKey(mix.mix))) continue
    const text = mixIdeaCardText({ mix: mix.mix, idea: mix.idea ?? '' })
    if (text) return text
  }
  return null
}

/** Seed for theme-page start: selected mix idea body (+ title), else joined picks, else fallback. */
export function themeStartSeed(opts: {
  sparkPicks?: readonly string[] | null
  mixes?: readonly BrainstormMix[] | null
  fallback: string
}): string {
  const mixIdea = themeStartMixIdeaSeed(opts)
  if (mixIdea) return mixIdea
  const picks = (opts.sparkPicks ?? [])
    .map((word) => normalizeBrainstormKeyword(word))
    .filter(Boolean)
  if (picks.length) {
    const joiner = picks.some((w) => /[^\x00-\xff]/.test(w)) ? '、' : ', '
    return picks.join(joiner)
  }
  return opts.fallback.trim() || '开始制作'
}

export function collectBrainstormLabels(opts: {
  categoryIds?: readonly string[]
  topicIds?: readonly string[]
  categoryCustom?: string
  topicCustom?: string
  labelForCategory: (id: string) => string
  labelForTopic: (id: string) => string
}): { categoryLabels: string[]; topicLabels: string[] } {
  const categoryLabels: string[] = []
  for (const id of opts.categoryIds ?? []) {
    if (isCustomStoreId(id)) {
      const custom = opts.categoryCustom?.trim() ?? ''
      if (custom) categoryLabels.push(custom)
      continue
    }
    const label = opts.labelForCategory(id).trim()
    if (label) categoryLabels.push(label)
  }
  const topicLabels: string[] = []
  for (const id of opts.topicIds ?? []) {
    if (isCustomStoreId(id)) {
      const custom = opts.topicCustom?.trim() ?? ''
      if (custom) topicLabels.push(custom)
      continue
    }
    const label = opts.labelForTopic(id).trim()
    if (label) topicLabels.push(label)
  }
  return { categoryLabels, topicLabels }
}

export function buildBrainstormUserMessage(opts: {
  locale: 'zh-CN' | 'en'
  categoryLabels?: readonly string[]
  topicLabels?: readonly string[]
  categoryIds?: readonly string[]
  exclude?: readonly string[]
  anchors?: readonly string[]
  notes?: string
  formBias?: BrainstormFormBias | null
  ideaStyle?: BrainstormIdeaStyle | null
  /** Selected leaf trees when known (wins over ambiguous label lookup). */
  seedTrees?: readonly (DirectionTree | null | undefined)[] | null
  /** After host re-confirm; keeps medical notes and unlocks clinic scenes. */
  allowMedical?: boolean
  hasImages?: boolean
}): string {
  const allowMedical = opts.allowMedical === true
  const scrub = (row: string) =>
    allowMedical ? row.trim() : stripMedicalSceneText(row)
  const topics = (opts.topicLabels ?? []).map(scrub).filter(Boolean)
  const categories = (opts.categoryLabels ?? []).map(scrub).filter(Boolean)
  const exclude = (opts.exclude ?? [])
    .map(scrub)
    .filter(Boolean)
    .slice(-24)
  const anchors = (opts.anchors ?? [])
    .map(scrub)
    .filter((row) => row && (allowMedical || !detectMedicalSceneIntent(row)))
    .slice(-12)
  const notes = scrub(opts.notes?.trim() ?? '')
  const scoped = topics.length > 0 || categories.length > 0
  const formBias = resolveBrainstormFormBias({
    bias: opts.formBias,
    categoryIds: opts.categoryIds,
  })
  const ideaStyle = parseBrainstormIdeaStyle(opts.ideaStyle) ?? 'balanced'
  // Contained/balanced + either: lean utility unless seeds already point at game/mixed.
  const formLineBias = resolveFormLineBias({
    formBias,
    ideaStyle,
    seedLabels: [...(opts.anchors ?? []), ...(opts.topicLabels ?? [])],
    seedTrees: opts.seedTrees,
  })
  const lines =
    opts.locale === 'en'
      ? [
          'Language: en',
          'Direction seeds come from the fixed app|game taxonomy (no six-kind parts).',
        ]
      : [
          '语言：zh-CN',
          '方向词种子来自固定「应用|游戏」目录（不要六类零件）。',
        ]
  lines.push(brainstormFormBiasLine(opts.locale, formLineBias))
  lines.push(brainstormIdeaStyleLine(opts.locale, ideaStyle, formLineBias))
  lines.push(
    allowMedical
      ? brainstormMedicalAllowLine(opts.locale)
      : brainstormMedicalBanLine(opts.locale),
  )
  if (!scoped) {
    lines.push(opts.locale === 'en' ? 'No fixed topic.' : '不定选题。')
  } else {
    const scope = [...categories, ...topics].join(opts.locale === 'en' ? ' / ' : ' / ')
    lines.push(opts.locale === 'en' ? `Stay inside: ${scope}` : `范围：${scope}`)
  }
  if (opts.hasImages) {
    lines.push(
      opts.locale === 'en'
        ? 'Images are attached: ground parts and ideas in what the pictures show.'
        : '附图已附上：要素和点子要贴合图里看得见的内容。',
    )
  }
  if (anchors.length) {
    lines.push(
      opts.locale === 'en'
        ? `Prefer these chosen words in mixes: ${anchors.join(' / ')}`
        : `搭配优先用已选词：${anchors.join(' / ')}`,
    )
  }
  if (notes) {
    lines.push(
      opts.locale === 'en' ? `User note: ${notes}` : `用户要求：${notes}`,
    )
  }
  if (exclude.length) {
    lines.push(
      opts.locale === 'en'
        ? `Do not reuse: ${exclude.join(' / ')}`
        : `不要再用：${exclude.join(' / ')}`,
    )
  }
  return lines.join('\n')
}

/** Visible caption for the batch just shown. */
export function brainstormScopeCaption(opts: {
  locale: 'zh-CN' | 'en'
  categoryLabels?: readonly string[]
  topicLabels?: readonly string[]
}): string {
  const topics = (opts.topicLabels ?? []).map((row) => row.trim()).filter(Boolean)
  const categories = (opts.categoryLabels ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
  if (!topics.length && !categories.length) {
    return opts.locale === 'en' ? 'Any direction' : '不限方向'
  }
  return (topics.length ? topics : categories).join(' · ')
}

export function keepQualityMixes(
  mixes: readonly BrainstormMix[],
): BrainstormMix[] {
  const out: BrainstormMix[] = []
  const seen = new Set<string>()
  for (const row of mixes) {
    const bits = mixTokens(row.mix)
    const idea = normalizeMixIdea(row.idea ?? '')
    if (!bits.length || !idea) continue
    const key = mixKey(bits)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ mix: bits.join('+'), idea })
  }
  return out
}

export function mixIdeaCardParts(opts: {
  mix: string
  idea: string
}): { title: string; body: string } | null {
  const bits = mixTokens(opts.mix)
  const title = bits.join('+')
  const body = normalizeMixIdea(opts.idea)
  if (!title || bits.length < 1 || !body) return null
  return { title, body }
}

export function mixIdeaCardText(opts: {
  mix: string
  idea: string
}): string {
  const parts = mixIdeaCardParts(opts)
  if (!parts) return ''
  return `${parts.title}\n${parts.body}`
}
