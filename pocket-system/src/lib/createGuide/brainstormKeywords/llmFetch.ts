/** Topic-scope brainstorm: combinable pieces, plus mixes of those pieces. */

import { loadEffortPreference } from '../../agent/effortTier.ts'
import { assertPointsAvailable } from '../../cloud/pointsSpendGuard.ts'
import { completeForCreateSession } from '../../studio/createSessionCompletions.ts'
import { withResolvedModel } from '../../llm/resolveEffortModel.ts'
import { studioWriteTier } from '../../llm/slotPrefs.ts'
import { loadSettings } from '../../settings.ts'
import type { ApiSettings, EffortModelTier } from '../../../types.ts'
import { promptLooksMinorTargeted } from '../catalog.ts'
import {
  formatDirectionMixSeedLine,
  sampleDirectionMixSeeds,
  sampleDirectionNodes,
  sampleDirectionParts,
  type DirectionTree,
} from '../directionTaxonomy/index.ts'
import {
  IDEA_ANY_TOPIC,
  buildIdeaUserMessage,
  createIdeaSystemForModel,
  ideaTemperature,
  settingsForCreateIdeaOneshot,
  type IdeaComplete,
} from '../generateIdea.ts'

import type {
  BrainstormBoard,
  BrainstormMix,
  BrainstormFormBias,
  BrainstormIdeaStyle,
} from './core.ts'
import {
  BRAINSTORM_MIX_CONCURRENCY,
  BRAINSTORM_MIX_COUNT,
  BRAINSTORM_MIX_MIN,
  BRAINSTORM_PART_COUNT,
  BRAINSTORM_PART_MIN,
  BRAINSTORM_QUALITY_TARGET,
  BRAINSTORM_REFILL_MAX,
  IDEA_LLM_COMBO_EXCLUDE_CAP,
  IDEA_LLM_MENU_COUNT,
  brainstormFormBiasLine,
  brainstormIdeaStyleLine,
  brainstormMedicalAllowLine,
  brainstormMedicalBanLine,
  brainstormUserContent,
  detectMedicalSceneIntent,
  ideaComboKey,
  ideaComboKeyFromMix,
  keywordKey,
  mixKey,
  mixLabels,
  mixTokens,
  normalizeBrainstormImages,
  normalizeBrainstormKeyword,
  normalizeMixIdea,
  parseBrainstormIdeaStyle,
  resolveBrainstormFormBias,
  resolveFormLineBias,
  stripMedicalSceneText,
} from './core.ts'
import {
  brainstormFeasibleLightAppLine,
  brainstormIdeaDiversityLine,
  brainstormIdeaStandLine,
  brainstormMixSkipLine,
  brainstormOccasionNeedLine,
  diversifyMixKernels,
  keepQualityMixes,
  remixAnchoredMixes,
  rewriteCrowdedMixIdeasInternal,
  weaveMixContext,
} from './mixLogic.ts'

export async function fetchBrainstormKeywords(opts: {
  locale: 'zh-CN' | 'en'
  categoryLabels?: readonly string[]
  topicLabels?: readonly string[]
  categoryIds?: readonly string[]
  exclude?: readonly string[]
  anchors?: readonly string[]
  notes?: string
  formBias?: BrainstormFormBias | null
  ideaStyle?: BrainstormIdeaStyle | null
  allowMedical?: boolean
  images?: readonly string[] | null
  signal?: AbortSignal
  complete?: IdeaComplete
  settings?: ApiSettings
  writeTier?: EffortModelTier
  /** Fired as each mix idea lands (before diversify/rewrite), with current parts. */
  onMixProgress?: (board: BrainstormBoard) => void
  /** Stable salt for reproducible direction sampling (tests / demos). */
  sampleSalt?: number
  createSessionAppId?: string
}): Promise<BrainstormBoard> {
  const allowMedical = opts.allowMedical === true
  const formBias = resolveBrainstormFormBias({
    bias: opts.formBias,
    categoryIds: opts.categoryIds,
  })
  let parts = sampleDirectionParts({
    locale: opts.locale,
    treeBias: formBias,
    categoryIds: opts.categoryIds,
    exclude: opts.exclude,
    count: BRAINSTORM_PART_COUNT,
    salt: opts.sampleSalt ?? Date.now(),
  })
  if (!allowMedical) {
    parts = parts.filter((word) => !detectMedicalSceneIntent(word))
  }
  if (parts.length < BRAINSTORM_PART_MIN) throw new Error('brainstorm_parse')
  const anchors = (opts.anchors ?? [])
    .map((row) => normalizeBrainstormKeyword(row))
    .filter(Boolean)
  const mixStrings = anchors.length
    ? remixAnchoredMixes({
        parts,
        anchors,
        exclude: opts.exclude,
        salt: opts.sampleSalt ?? 0,
        cap: BRAINSTORM_MIX_COUNT,
      })
    : sampleDirectionMixSeeds(
        parts,
        BRAINSTORM_MIX_COUNT,
        opts.sampleSalt ?? 0,
      )
  const mixes = await fetchMixIdeas({
    locale: opts.locale,
    mixes: mixStrings,
    categoryLabels: opts.categoryLabels,
    topicLabels: opts.topicLabels,
    categoryIds: opts.categoryIds,
    anchors: opts.anchors,
    notes: opts.notes,
    formBias: opts.formBias,
    ideaStyle: opts.ideaStyle,
    allowMedical,
    images: opts.images,
    signal: opts.signal,
    complete: opts.complete,
    settings: opts.settings,
    writeTier: opts.writeTier,
    createSessionAppId: opts.createSessionAppId,
    onProgress: opts.onMixProgress
      ? (mixes) => opts.onMixProgress!({ parts, mixes })
      : undefined,
  })
  return { parts, mixes: keepQualityMixes(mixes) }
}

function defaultBrainstormComplete(opts: {
  settings?: ApiSettings
  writeTier?: EffortModelTier
  createSessionAppId?: string
}): IdeaComplete {
  return async (call) => {
    const settings = settingsForCreateIdeaOneshot({
      settings: opts.settings,
      writeTier: opts.writeTier ?? studioWriteTier(loadEffortPreference()),
    })
    // Prefer write-slot model resolution while keeping oneshot turbo budget.
    const write = withResolvedModel(
      opts.settings ?? loadSettings(),
      opts.writeTier ?? studioWriteTier(loadEffortPreference()),
    )
    assertPointsAvailable({ surface: 'create' })
    const response = await completeForCreateSession({
      settings: { ...settings, model: write.model },
      messages: call.messages,
      signal: call.signal,
      maxTokens: 1024,
      thinking: 'disabled',
      temperature: call.temperature,
      capability: 'text',
      createSessionAppId: call.appId ?? opts.createSessionAppId,
    })
    return String(response.message.content || '').trim()
  }
}

/** Run async work over items with a fixed concurrency pool. */
export async function mapPool<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!items.length) return []
  const out = new Array<R>(items.length)
  let next = 0
  const workers = Array.from(
    { length: Math.min(Math.max(1, concurrency), items.length) },
    async () => {
      while (true) {
        const i = next++
        if (i >= items.length) return
        out[i] = await fn(items[i]!, i)
      }
    },
  )
  await Promise.all(workers)
  return out
}

function mixBitsWithPrimaryFirst(
  bits: readonly string[],
  seedBits: readonly string[],
): string[] {
  if (!bits.length) return []
  if (!seedBits.length) return [...bits]
  const primaryKey = keywordKey(seedBits[0]!)
  const primary = bits.find((bit) => keywordKey(bit) === primaryKey)
  if (!primary) return [...bits]
  return [primary, ...bits.filter((bit) => keywordKey(bit) !== primaryKey)]
}

/** Parse one per-mix CREATE_IDEA response; seeds may be rewritten; skip → null. */
export function parseBrainstormMixIdeaResponse(
  raw: string,
  seedBits: readonly string[],
): BrainstormMix | null {
  const text = String(raw || '').trim()
  if (!text) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      parsed = JSON.parse(text.slice(start, end + 1))
    } catch {
      return null
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const row = parsed as Record<string, unknown>
  if (row.skip === true || row.skip === 'true') return null
  const idea = normalizeMixIdea(
    String(row.goal ?? row.idea ?? row.body ?? row.blurb ?? ''),
  )
  if (!idea) return null
  const title = normalizeMixIdea(String(row.title ?? ''))
  const fromMix = mixTokens(String(row.mix ?? ''))
  const trimmed = fromMix.length > 3 ? fromMix.slice(0, 3) : fromMix
  const bits = mixBitsWithPrimaryFirst(
    trimmed.length >= 1 ? trimmed : seedBits.slice(0, 1),
    seedBits,
  )
  if (!bits.length) return null
  if (promptLooksMinorTargeted(`${bits.join(' ')} ${idea}`)) return null
  return title
    ? { mix: bits.join('+'), idea, title }
    : { mix: bits.join('+'), idea }
}

function brainstormSeedWordsLine(
  locale: 'zh-CN' | 'en',
  bits: readonly string[],
  anchors?: readonly string[],
): string {
  const primary = bits[0] ?? ''
  const helpers = bits.slice(1)
  const helperText =
    helpers.length === 0
      ? locale === 'en'
        ? 'none'
        : '无'
      : locale === 'en'
        ? helpers.join(', ')
        : helpers.join('、')
  const lines =
    locale === 'en'
      ? [
          `Primary direction: ${primary}`,
          `Helper candidates: ${helperText} (may be from other directions; judge each; drop any or all that do not fit).`,
          'Invent one light-app idea that stands on the primary. Helpers are optional. Do not twist the primary to use a helper.',
          'Output JSON: {"title":"…","goal":"…","mix":"word+word"} with mix = 1–3 words the idea stands on, first word primary; or {"skip":true}.',
        ]
      : [
          `主方向：${primary}`,
          `候选辅方向：${helperText}（可跨方向；各自取舍，用不上就丢掉；可以一个都不用）`,
          '想一条轻应用点子。主方向必须站住。辅不是义务，不要为了用上辅去改主故事。',
          '输出 JSON：{"title":"…","goal":"…","mix":"词+词"}，mix 为点子实际站在的 1～3 个词，第一个是主；做不到则 {"skip":true}。',
        ]
  const anchorBits = (anchors ?? [])
    .map((row) => normalizeBrainstormKeyword(row))
    .filter(Boolean)
  if (anchorBits.length) {
    lines.push(
      locale === 'en'
        ? `User-picked anchors (prefer keep when helpful): ${anchorBits.join(', ')}`
        : `已选词（优先体现，留着别扭可换）：${anchorBits.join('、')}`,
    )
  }
  return lines.join('\n')
}

/** Rotating L4 menu for model-picked ideas (app|game by form bias). */
export function sampleIdeaLlmMenu(opts: {
  locale: 'zh-CN' | 'en'
  formBias?: BrainstormFormBias | null
  categoryIds?: readonly string[] | null
  salt?: number
  count?: number
  exclude?: readonly string[] | null
}): { labels: string[]; trees: DirectionTree[] } {
  const formBias = resolveBrainstormFormBias({
    bias: opts.formBias,
    categoryIds: opts.categoryIds,
  })
  const nodes = sampleDirectionNodes({
    locale: opts.locale,
    treeBias: formBias === 'utility' ? 'utility' : formBias,
    categoryIds: opts.categoryIds,
    count: opts.count ?? IDEA_LLM_MENU_COUNT,
    minDepth: 4,
    maxDepth: 4,
    salt: opts.salt ?? Date.now(),
    exclude: opts.exclude ?? undefined,
  })
  const labels: string[] = []
  const trees: DirectionTree[] = []
  const seen = new Set<string>()
  for (const node of nodes) {
    const label = (opts.locale === 'en' ? node.labelEn : node.labelZh).trim()
    const key = keywordKey(label)
    if (!label || seen.has(key)) continue
    seen.add(key)
    labels.push(label)
    trees.push(node.tree)
  }
  return { labels, trees }
}

export function buildLlmPickIdeaUserMessage(opts: {
  locale: 'zh-CN' | 'en'
  menu: readonly string[]
  /** User-fixed L4 words that must appear in mix (subset of menu). */
  anchors?: readonly string[] | null
  excludeCombos?: readonly string[] | null
  notes?: string
  formBias?: BrainstormFormBias | null
  ideaStyle?: BrainstormIdeaStyle | null
  categoryIds?: readonly string[] | null
  seedTrees?: readonly (DirectionTree | null | undefined)[] | null
  allowMedical?: boolean
}): string {
  const menu = opts.menu
    .map((row) => normalizeBrainstormKeyword(row))
    .filter(Boolean)
  const menuKeys = new Set(menu.map(keywordKey))
  const anchors = (opts.anchors ?? [])
    .map((row) => normalizeBrainstormKeyword(row))
    .filter((row) => row && menuKeys.has(keywordKey(row)))
  const formBias = resolveBrainstormFormBias({
    bias: opts.formBias,
    categoryIds: opts.categoryIds,
  })
  const ideaStyle = parseBrainstormIdeaStyle(opts.ideaStyle) ?? 'balanced'
  const formLineBias = resolveFormLineBias({
    formBias,
    ideaStyle,
    seedLabels: [...anchors, ...menu],
    seedTrees: opts.seedTrees,
  })
  const joiner = opts.locale === 'en' ? ', ' : '、'
  const maxPick = Math.max(3, anchors.length)
  const lines =
    opts.locale === 'en'
      ? [
          'Language: en',
          `Candidate direction words (pick only from this list; do not invent words): ${menu.join(joiner)}`,
          maxPick > 3
            ? `Choose up to ${maxPick} words from the candidates and invent one concrete light-app idea. Include every fixed word. Do not twist the story just to use more words.`
            : 'Choose 1–3 words from the candidates and invent one concrete light-app idea. One word is fine. Do not twist the story just to use more words.',
          'Output JSON: {"title":"…","goal":"…","mix":"word+word"} — mix uses + between the chosen words, first word primary; or {"skip":true}.',
        ]
      : [
          '语言：zh-CN',
          `候选方向词（只能从这里选，不要编新词）：${menu.join(joiner)}`,
          maxPick > 3
            ? `从候选里选最多 ${maxPick} 个词写一条具体点子，且固定词必须全用上。禁止为了用上更多词去改故事。`
            : '从候选里选 1～3 个词写一条具体点子。可以只用一个词。禁止为了用上更多词去改故事。',
          '输出 JSON：{"title":"…","goal":"…","mix":"词+词"}，mix 用 + 连接所选词，第一个是主；做不到则 {"skip":true}。',
        ]
  if (anchors.length) {
    lines.push(
      opts.locale === 'en'
        ? `Fixed direction words (must appear in mix): ${anchors.join(joiner)}`
        : `固定方向词（必须出现在 mix 里）：${anchors.join(joiner)}`,
    )
  }
  lines.push(brainstormFormBiasLine(opts.locale, formLineBias))
  lines.push(brainstormIdeaStyleLine(opts.locale, ideaStyle, formLineBias))
  lines.push(brainstormIdeaStandLine(opts.locale))
  lines.push(brainstormFeasibleLightAppLine(opts.locale))
  lines.push(
    opts.allowMedical === true
      ? brainstormMedicalAllowLine(opts.locale)
      : brainstormMedicalBanLine(opts.locale),
  )
  const excluded = (opts.excludeCombos ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
    .slice(-IDEA_LLM_COMBO_EXCLUDE_CAP)
  if (excluded.length) {
    lines.push(
      opts.locale === 'en'
        ? `Do not reuse these mixes (same words in any order): ${excluded.join(' / ')}`
        : `不要再用这些搭配（词相同即算重复，顺序不论）：${excluded.join(' / ')}`,
    )
  }
  const notes = opts.notes?.trim()
  if (notes) {
    lines.push(
      opts.locale === 'en' ? `User note: ${notes}` : `用户要求：${notes}`,
    )
  }
  return lines.join('\n')
}

/** Parse model pick: every mix word must appear in the menu; anchors must be used. */
export function parseLlmPickIdeaResponse(
  raw: string,
  menu: readonly string[],
  anchors?: readonly string[] | null,
): BrainstormMix | null {
  const menuBits = menu
    .map((row) => normalizeBrainstormKeyword(row))
    .filter(Boolean)
  const menuKeys = new Set(menuBits.map(keywordKey))
  if (!menuKeys.size) return null
  const anchorKeys = new Set(
    (anchors ?? [])
      .map((row) => normalizeBrainstormKeyword(row))
      .filter((row) => row && menuKeys.has(keywordKey(row)))
      .map(keywordKey),
  )
  const text = String(raw || '').trim()
  if (!text) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      parsed = JSON.parse(text.slice(start, end + 1))
    } catch {
      return null
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const row = parsed as Record<string, unknown>
  if (row.skip === true || row.skip === 'true') return null
  const idea = normalizeMixIdea(
    String(row.goal ?? row.idea ?? row.body ?? row.blurb ?? ''),
  )
  if (!idea) return null
  const title = normalizeMixIdea(String(row.title ?? ''))
  const bits = mixTokens(String(row.mix ?? ''))
    .map((bit) => normalizeBrainstormKeyword(bit))
    .filter(Boolean)
  const maxBits = Math.max(3, anchorKeys.size)
  if (bits.length < 1 || bits.length > maxBits) return null
  if (new Set(bits.map(keywordKey)).size !== bits.length) return null
  if (!bits.every((bit) => menuKeys.has(keywordKey(bit)))) return null
  const bitKeys = new Set(bits.map(keywordKey))
  for (const key of anchorKeys) {
    if (!bitKeys.has(key)) return null
  }
  const canon = bits.map((bit) => {
    const key = keywordKey(bit)
    return menuBits.find((row) => keywordKey(row) === key) ?? bit
  })
  if (promptLooksMinorTargeted(`${canon.join(' ')} ${idea}`)) return null
  return title
    ? { mix: canon.join('+'), idea, title }
    : { mix: canon.join('+'), idea }
}

/**
 * Model picks 1–3 words from a short menu and writes one idea.
 * Host blocks repeat combos; same menu retry once, then one fresh menu.
 */
export async function generateLlmPickIdea(opts: {
  locale: 'zh-CN' | 'en'
  menu?: readonly string[] | null
  /** User-fixed L4 words; must appear in mix when present. */
  anchors?: readonly string[] | null
  seedTrees?: readonly (DirectionTree | null | undefined)[] | null
  excludeCombos?: readonly string[] | null
  categoryLabels?: readonly string[]
  topicLabels?: readonly string[]
  categoryIds?: readonly string[]
  notes?: string
  formBias?: BrainstormFormBias | null
  ideaStyle?: BrainstormIdeaStyle | null
  allowMedical?: boolean
  images?: readonly string[] | null
  signal?: AbortSignal
  complete?: IdeaComplete
  settings?: ApiSettings
  writeTier?: EffortModelTier
  excludeGoals?: readonly string[]
  sampleSalt?: number
  /** When true, do not replace a short caller menu with a system sample. */
  lockMenu?: boolean
  createSessionAppId?: string
}): Promise<BrainstormMix | null> {
  const complete = opts.complete ?? defaultBrainstormComplete(opts)
  const writeTier = opts.writeTier ?? studioWriteTier(loadEffortPreference())
  const write = withResolvedModel(opts.settings ?? loadSettings(), writeTier)
  const banned = new Set(
    (opts.excludeCombos ?? [])
      .map((row) => {
        const fromMix = ideaComboKeyFromMix(row)
        if (fromMix) return fromMix
        return ideaComboKey(row.split(/[+/＋]/))
      })
      .filter(Boolean),
  )
  const displayBanned = (opts.excludeCombos ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
    .slice(-IDEA_LLM_COMBO_EXCLUDE_CAP)
  const anchors = (opts.anchors ?? [])
    .map((row) => normalizeBrainstormKeyword(row))
    .filter(Boolean)

  const runOnce = async (
    menu: readonly string[],
    trees: readonly (DirectionTree | null | undefined)[] | null | undefined,
    excludeDisplay: readonly string[],
    fixed: readonly string[],
  ): Promise<BrainstormMix | null> => {
    const minMenu = fixed.length ? Math.max(1, fixed.length) : 4
    if (menu.length < minMenu) return null
    const categoryTitle =
      (opts.categoryLabels ?? []).map((r) => r.trim()).filter(Boolean)[0] ||
      undefined
    const baseUser = buildIdeaUserMessage({
      topic: IDEA_ANY_TOPIC,
      locale: opts.locale,
      categoryTitle,
      opinion: opts.notes,
      excludeGoals: opts.excludeGoals,
    })
    const pickUser = buildLlmPickIdeaUserMessage({
      locale: opts.locale,
      menu,
      anchors: fixed,
      excludeCombos: excludeDisplay,
      notes: undefined,
      formBias: opts.formBias,
      ideaStyle: opts.ideaStyle,
      categoryIds: opts.categoryIds,
      seedTrees: trees,
      allowMedical: opts.allowMedical,
    })
    const extra: string[] = []
    if (normalizeBrainstormImages(opts.images).length > 0) {
      extra.push(
        opts.locale === 'en'
          ? 'Images are attached: ground the idea in what the pictures show.'
          : '附图已附上：点子要贴合图里看得见的内容。',
      )
    }
    const messages = [
      {
        role: 'system' as const,
        content: createIdeaSystemForModel(write.model, opts.locale),
      },
      {
        role: 'user' as const,
        content: brainstormUserContent(
          `${baseUser}\n${pickUser}${extra.length ? `\n${extra.join('\n')}` : ''}`,
          opts.images,
        ),
      },
    ]
    try {
      const raw = await complete({
        messages,
        signal: opts.signal,
        temperature: ideaTemperature(0),
        appId: opts.createSessionAppId,
      })
      const row = parseLlmPickIdeaResponse(raw, menu, fixed)
      if (!row) return null
      if (
        opts.allowMedical !== true &&
        detectMedicalSceneIntent(row.mix, row.idea)
      ) {
        return null
      }
      const key = ideaComboKeyFromMix(row.mix)
      if (key && banned.has(key)) return null
      return row
    } catch {
      return null
    }
  }

  let menuLabels = (opts.menu ?? [])
    .map((row) => normalizeBrainstormKeyword(row))
    .filter(Boolean)
  let menuTrees = [...(opts.seedTrees ?? [])]
  let fixedAnchors = anchors.filter((row) =>
    menuLabels.some((m) => keywordKey(m) === keywordKey(row)),
  )
  if (!opts.lockMenu && menuLabels.length < 4) {
    const sampled = sampleIdeaLlmMenu({
      locale: opts.locale,
      formBias: opts.formBias,
      categoryIds: opts.categoryIds,
      salt: opts.sampleSalt ?? Date.now(),
    })
    menuLabels = sampled.labels
    menuTrees = sampled.trees
    fixedAnchors = anchors.filter((row) =>
      menuLabels.some((m) => keywordKey(m) === keywordKey(row)),
    )
  }

  let row = await runOnce(menuLabels, menuTrees, displayBanned, fixedAnchors)
  if (row) return row

  const excludeRetry = [
    ...displayBanned,
    ...[...banned].map((key) => key.split('\0').join('+')).filter(Boolean),
  ]
  row = await runOnce(menuLabels, menuTrees, excludeRetry, fixedAnchors)
  if (row) return row

  if (opts.lockMenu) return null

  const fresh = sampleIdeaLlmMenu({
    locale: opts.locale,
    formBias: opts.formBias,
    categoryIds: opts.categoryIds,
    salt: ((opts.sampleSalt ?? Date.now()) + 17) >>> 0,
    exclude: menuLabels,
  })
  // Fresh menu drops user scope — clear fixed anchors for this last retry.
  return runOnce(fresh.labels, fresh.trees, excludeRetry, [])
}

/** One mix → one lucky-style idea (CREATE_IDEA_SYSTEM; seeds are optional). */
export async function generateBrainstormMixIdea(opts: {
  locale: 'zh-CN' | 'en'
  mix: string
  categoryLabels?: readonly string[]
  topicLabels?: readonly string[]
  categoryIds?: readonly string[]
  anchors?: readonly string[]
  /** Trees for selected leaves (primary then helpers); disambiguates labels. */
  seedTrees?: readonly (DirectionTree | null | undefined)[] | null
  notes?: string
  formBias?: BrainstormFormBias | null
  ideaStyle?: BrainstormIdeaStyle | null
  allowMedical?: boolean
  images?: readonly string[] | null
  signal?: AbortSignal
  complete?: IdeaComplete
  settings?: ApiSettings
  writeTier?: EffortModelTier
  excludeGoals?: readonly string[]
  createSessionAppId?: string
}): Promise<BrainstormMix | null> {
  const bits = mixTokens(opts.mix)
  if (!bits.length) return null
  if (
    opts.allowMedical !== true &&
    detectMedicalSceneIntent(opts.mix)
  ) {
    return null
  }
  const formBias = resolveBrainstormFormBias({
    bias: opts.formBias,
    categoryIds: opts.categoryIds,
  })
  const ideaStyle = parseBrainstormIdeaStyle(opts.ideaStyle) ?? 'balanced'
  const formLineBias = resolveFormLineBias({
    formBias,
    ideaStyle,
    seedLabels: [...bits, ...(opts.anchors ?? [])],
    seedTrees: opts.seedTrees,
  })
  const writeTier = opts.writeTier ?? studioWriteTier(loadEffortPreference())
  const write = withResolvedModel(opts.settings ?? loadSettings(), writeTier)
  const categoryTitle =
    (opts.categoryLabels ?? []).map((r) => r.trim()).filter(Boolean)[0] ||
    undefined
  // Do not pass seeds as sparkKeywords — that forces "must land on these words".
  const baseUser = buildIdeaUserMessage({
    topic: IDEA_ANY_TOPIC,
    locale: opts.locale,
    categoryTitle,
    opinion: opts.notes,
    excludeGoals: opts.excludeGoals,
  })
  const extra = [
    brainstormSeedWordsLine(opts.locale, bits, opts.anchors),
    brainstormFormBiasLine(opts.locale, formLineBias),
    brainstormIdeaStyleLine(opts.locale, ideaStyle, formLineBias),
    brainstormOccasionNeedLine(opts.locale),
    brainstormMixSkipLine(opts.locale),
    brainstormIdeaStandLine(opts.locale),
    brainstormFeasibleLightAppLine(opts.locale),
    opts.allowMedical === true
      ? brainstormMedicalAllowLine(opts.locale)
      : brainstormMedicalBanLine(opts.locale),
  ]
  if (normalizeBrainstormImages(opts.images).length > 0) {
    extra.push(
      opts.locale === 'en'
        ? 'Images are attached: ground the idea in what the pictures show.'
        : '附图已附上：点子要贴合图里看得见的内容。',
    )
  }
  const messages = [
    {
      role: 'system' as const,
      content: createIdeaSystemForModel(write.model, opts.locale),
    },
    {
      role: 'user' as const,
      content: brainstormUserContent(`${baseUser}\n${extra.join('\n')}`, opts.images),
    },
  ]
  const complete = opts.complete ?? defaultBrainstormComplete(opts)
  const temperature = ideaTemperature(0)
  try {
    const raw = await complete({
      messages,
      signal: opts.signal,
      temperature,
      appId: opts.createSessionAppId,
    })
    const row = parseBrainstormMixIdeaResponse(raw, bits)
    if (!row) return null
    if (
      opts.allowMedical !== true &&
      detectMedicalSceneIntent(row.mix, row.idea)
    ) {
      return null
    }
    return row
  } catch {
    return null
  }
}

export function buildMixIdeaUserMessage(opts: {
  locale: 'zh-CN' | 'en'
  mixes: readonly string[]
  categoryLabels?: readonly string[]
  topicLabels?: readonly string[]
  categoryIds?: readonly string[]
  anchors?: readonly string[]
  seedTrees?: readonly (DirectionTree | null | undefined)[] | null
  notes?: string
  formBias?: BrainstormFormBias | null
  ideaStyle?: BrainstormIdeaStyle | null
  allowMedical?: boolean
  hasImages?: boolean
}): string {
  const allowMedical = opts.allowMedical === true
  const scrub = (row: string) =>
    allowMedical ? row.trim() : stripMedicalSceneText(row)
  const topics = (opts.topicLabels ?? []).map(scrub).filter(Boolean)
  const categories = (opts.categoryLabels ?? []).map(scrub).filter(Boolean)
  const anchors = (opts.anchors ?? [])
    .map(scrub)
    .filter((row) => row && (allowMedical || !detectMedicalSceneIntent(row)))
    .slice(-12)
  const notes = scrub(opts.notes?.trim() ?? '')
  const formBias = resolveBrainstormFormBias({
    bias: opts.formBias,
    categoryIds: opts.categoryIds,
  })
  const ideaStyle = parseBrainstormIdeaStyle(opts.ideaStyle) ?? 'balanced'
  const seedLabels = [
    ...opts.mixes.flatMap((mix) => mixTokens(mix)),
    ...anchors,
  ]
  const formLineBias = resolveFormLineBias({
    formBias,
    ideaStyle,
    seedLabels,
    seedTrees: opts.seedTrees,
  })
  const lines =
    opts.locale === 'en'
      ? ['Language: en', 'Write one idea for each mix, same order:']
      : ['语言：zh-CN', '按顺序为每条搭配写一句点子：']
  lines.push(brainstormFormBiasLine(opts.locale, formLineBias))
  lines.push(brainstormIdeaStyleLine(opts.locale, ideaStyle, formLineBias))
  lines.push(brainstormIdeaDiversityLine(opts.locale))
  lines.push(brainstormOccasionNeedLine(opts.locale))
  lines.push(brainstormMixSkipLine(opts.locale))
  lines.push(brainstormIdeaStandLine(opts.locale))
  lines.push(brainstormFeasibleLightAppLine(opts.locale))
  lines.push(
    allowMedical
      ? brainstormMedicalAllowLine(opts.locale)
      : brainstormMedicalBanLine(opts.locale),
  )
  if (categories.length || topics.length) {
    const scope = [...categories, ...topics].join(opts.locale === 'en' ? ' / ' : ' / ')
    lines.push(opts.locale === 'en' ? `Stay inside: ${scope}` : `范围：${scope}`)
  }
  if (opts.hasImages) {
    lines.push(
      opts.locale === 'en'
        ? 'Images are attached: ground each idea in what the pictures show.'
        : '附图已附上：每条点子要贴合图里看得见的内容。',
    )
  }
  if (anchors.length) {
    lines.push(
      opts.locale === 'en'
        ? `User-picked anchors (prefer keep when helpful): ${anchors.join(' / ')}`
        : `已选词（优先体现，留着别扭可换）：${anchors.join(' / ')}`,
    )
  }
  if (notes) {
    lines.push(
      opts.locale === 'en' ? `User note: ${notes}` : `用户要求：${notes}`,
    )
  }
  for (const mix of opts.mixes) {
    const bits = mixTokens(mix)
    if (bits.length < 1) continue
    const line = formatDirectionMixSeedLine(mix, opts.locale)
    lines.push(`- mix: ${line || bits.join('+')}`)
  }
  return lines.join('\n')
}

export async function fetchMixIdeas(opts: {
  locale: 'zh-CN' | 'en'
  mixes: readonly string[]
  categoryLabels?: readonly string[]
  topicLabels?: readonly string[]
  categoryIds?: readonly string[]
  anchors?: readonly string[]
  notes?: string
  formBias?: BrainstormFormBias | null
  ideaStyle?: BrainstormIdeaStyle | null
  allowMedical?: boolean
  images?: readonly string[] | null
  signal?: AbortSignal
  complete?: IdeaComplete
  settings?: ApiSettings
  writeTier?: EffortModelTier
  onProgress?: (mixes: BrainstormMix[]) => void
  createSessionAppId?: string
}): Promise<BrainstormMix[]> {
  const allowMedical = opts.allowMedical === true
  const wanted = opts.mixes
    .map((row) => mixTokens(row))
    .filter((bits) => bits.length >= 1)
    .map((bits) => bits.join('+'))
    .filter((mix) => allowMedical || !detectMedicalSceneIntent(mix))
  if (!wanted.length) return []
  const excludeGoals: string[] = []
  const progressing: BrainstormMix[] = []
  const filled = await mapPool(
    wanted,
    BRAINSTORM_MIX_CONCURRENCY,
    async (mix) => {
      if (opts.signal?.aborted) return null
      const row = await generateBrainstormMixIdea({
        locale: opts.locale,
        mix,
        categoryLabels: opts.categoryLabels,
        topicLabels: opts.topicLabels,
        categoryIds: opts.categoryIds,
        anchors: opts.anchors,
        notes: opts.notes,
        formBias: opts.formBias,
        ideaStyle: opts.ideaStyle,
        allowMedical,
        images: opts.images,
        signal: opts.signal,
        complete: opts.complete,
        settings: opts.settings,
        writeTier: opts.writeTier,
        excludeGoals,
        createSessionAppId: opts.createSessionAppId,
      })
      if (row?.idea) {
        excludeGoals.push(row.idea)
        progressing.push(row)
        opts.onProgress?.(keepQualityMixes(progressing))
      }
      return row
    },
  )
  const kept = keepQualityMixes(
    filled.filter((row): row is BrainstormMix => Boolean(row)),
  )
  const complete = opts.complete ?? defaultBrainstormComplete(opts)
  const rewritten = await rewriteCrowdedMixIdeasInternal({
    locale: opts.locale,
    mixes: kept,
    allowMedical,
    signal: opts.signal,
    complete,
    createSessionAppId: opts.createSessionAppId,
  })
  return keepQualityMixes(diversifyMixKernels(rewritten))
}

function mergeUniqueMixes(
  kept: readonly BrainstormMix[],
  more: readonly BrainstormMix[],
): BrainstormMix[] {
  const out = keepQualityMixes(kept)
  const seen = new Set(out.map((row) => mixKey(mixTokens(row.mix))))
  for (const row of keepQualityMixes(more)) {
    const key = mixKey(mixTokens(row.mix))
    if (seen.has(key)) continue
    seen.add(key)
    out.push(row)
    if (out.length >= BRAINSTORM_MIX_COUNT) break
  }
  return out
}

export type BrainstormRefillOpts = {
  locale: 'zh-CN' | 'en'
  categoryLabels?: readonly string[]
  topicLabels?: readonly string[]
  categoryIds?: readonly string[]
  exclude?: readonly string[]
  anchors?: readonly string[]
  /** Capability / connection labels woven into refill mix candidates. */
  context?: readonly string[]
  notes?: string
  formBias?: BrainstormFormBias | null
  ideaStyle?: BrainstormIdeaStyle | null
  allowMedical?: boolean
  images?: readonly string[] | null
  signal?: AbortSignal
  complete?: IdeaComplete
  settings?: ApiSettings
  writeTier?: EffortModelTier
  qualityTarget?: number
  refillMax?: number
  /** Called after each round with the cumulative quality board (busy may still be true). */
  onPartial?: (board: BrainstormBoard) => void
  createSessionAppId?: string
}

/** First keyword board, then refill mix ideas until quality target or refill cap. */
export async function fetchBrainstormBoardWithRefill(
  opts: BrainstormRefillOpts,
): Promise<BrainstormBoard> {
  const target = opts.qualityTarget ?? BRAINSTORM_QUALITY_TARGET
  const refillMax = opts.refillMax ?? BRAINSTORM_REFILL_MAX
  const emit = (snapshot: BrainstormBoard) => {
    opts.onPartial?.(snapshot)
  }
  const board = await fetchBrainstormKeywords({
    ...opts,
    onMixProgress: emit,
  })
  let mixes = keepQualityMixes(board.mixes)
  const context = opts.context ?? []
  if (context.length) {
    const woven = weaveMixContext(mixes, context)
    if (woven.some((row) => !row.idea)) {
      const filled = await fetchMixIdeas({
        locale: opts.locale,
        mixes: mixLabels(woven),
        categoryLabels: opts.categoryLabels,
        topicLabels: opts.topicLabels,
        categoryIds: opts.categoryIds,
        anchors: opts.anchors,
        notes: opts.notes,
        formBias: opts.formBias,
        ideaStyle: opts.ideaStyle,
        allowMedical: opts.allowMedical,
        images: opts.images,
        signal: opts.signal,
        complete: opts.complete,
        settings: opts.settings,
        writeTier: opts.writeTier,
      })
      mixes = keepQualityMixes(filled)
    } else {
      mixes = keepQualityMixes(woven)
    }
  }
  emit({ parts: board.parts, mixes })
  let salt = 0
  for (let round = 0; round < refillMax && mixes.length < target; round++) {
    if (opts.signal?.aborted) break
    salt += 1
    const remixed = remixAnchoredMixes({
      parts: board.parts,
      anchors: (opts.anchors?.length ? opts.anchors : board.parts) ?? board.parts,
      context,
      exclude: [...(opts.exclude ?? []), ...mixLabels(mixes)],
      salt,
      cap: Math.max(target - mixes.length + 2, BRAINSTORM_MIX_MIN),
    })
    if (!remixed.length) break
    const more = await fetchMixIdeas({
      locale: opts.locale,
      mixes: remixed,
      categoryLabels: opts.categoryLabels,
      topicLabels: opts.topicLabels,
      categoryIds: opts.categoryIds,
      anchors: opts.anchors,
      notes: opts.notes,
      formBias: opts.formBias,
      ideaStyle: opts.ideaStyle,
      allowMedical: opts.allowMedical,
      images: opts.images,
      signal: opts.signal,
      complete: opts.complete,
      settings: opts.settings,
      writeTier: opts.writeTier,
      onProgress: (partial) => {
        emit({
          parts: board.parts,
          mixes: mergeUniqueMixes(mixes, partial),
        })
      },
    })
    const before = mixes.length
    mixes = mergeUniqueMixes(mixes, more)
    if (mixes.length === before) break
    emit({ parts: board.parts, mixes })
  }
  return { parts: board.parts, mixes: keepQualityMixes(mixes) }
}

/** Fill ideas for an initial mix list, then remix+refill until quality target. */
export async function fetchMixIdeasWithRefill(
  opts: BrainstormRefillOpts & {
    parts: readonly string[]
    mixes: readonly string[]
  },
): Promise<BrainstormMix[]> {
  const target = opts.qualityTarget ?? BRAINSTORM_QUALITY_TARGET
  const refillMax = opts.refillMax ?? BRAINSTORM_REFILL_MAX
  let mixes = keepQualityMixes(
    await fetchMixIdeas({
      locale: opts.locale,
      mixes: opts.mixes,
      categoryLabels: opts.categoryLabels,
      topicLabels: opts.topicLabels,
      categoryIds: opts.categoryIds,
      anchors: opts.anchors,
      notes: opts.notes,
      formBias: opts.formBias,
      ideaStyle: opts.ideaStyle,
      allowMedical: opts.allowMedical,
      images: opts.images,
      signal: opts.signal,
      complete: opts.complete,
      settings: opts.settings,
      writeTier: opts.writeTier,
    }),
  )
  const emit = (next: BrainstormMix[]) => {
    opts.onPartial?.({ parts: [...opts.parts], mixes: next })
  }
  emit(mixes)
  let salt = 0
  for (let round = 0; round < refillMax && mixes.length < target; round++) {
    if (opts.signal?.aborted) break
    salt += 1
    const remixed = remixAnchoredMixes({
      parts: opts.parts,
      anchors: (opts.anchors?.length ? opts.anchors : opts.parts) ?? opts.parts,
      context: opts.context,
      exclude: [...(opts.exclude ?? []), ...mixLabels(mixes), ...opts.mixes],
      salt,
      cap: Math.max(target - mixes.length + 2, BRAINSTORM_MIX_MIN),
    })
    if (!remixed.length) break
    const more = await fetchMixIdeas({
      locale: opts.locale,
      mixes: remixed,
      categoryLabels: opts.categoryLabels,
      topicLabels: opts.topicLabels,
      categoryIds: opts.categoryIds,
      anchors: opts.anchors,
      notes: opts.notes,
      formBias: opts.formBias,
      ideaStyle: opts.ideaStyle,
      allowMedical: opts.allowMedical,
      images: opts.images,
      signal: opts.signal,
      complete: opts.complete,
      settings: opts.settings,
      writeTier: opts.writeTier,
    })
    const before = mixes.length
    mixes = mergeUniqueMixes(mixes, more)
    if (mixes.length === before) break
    emit(mixes)
  }
  return keepQualityMixes(mixes)
}
