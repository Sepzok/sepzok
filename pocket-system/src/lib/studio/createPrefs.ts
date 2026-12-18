import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { getLocale } from '../i18n/runtime.ts'
import type { Locale } from '../i18n/types.ts'
/**
 * Host-owned create preferences: situation → questions → remember → settings.
 * Do not put these in the Agent system prefix; inject on the user turn.
 */

export const CREATE_PREFS_STORAGE_KEY = 'sepzok.studio.createPrefs.v1'
export const CREATE_PREFS_EVENT = 'pocket-create-prefs'
export const CUSTOM_PREF_VALUE = 'custom'

export type CreateSituation = 'utility' | 'game' | 'chat' | 'media'

export type CreatePrefCategory = 'appearance' | 'game' | 'input' | 'chrome'

export type CreatePrefId =
  | 'form'
  | 'surface'
  | 'projection'
  | 'orientation'
  | 'input'
  | 'density'
  | 'motion'

export type CreatePrefOption = {
  id: string
  /** i18n key for chip / settings label */
  labelKey: string
}

export type CreatePrefDef = {
  id: CreatePrefId
  category: CreatePrefCategory
  situations: readonly CreateSituation[]
  questionKey: string
  options: readonly CreatePrefOption[]
  defaultValue: string
}

export type CreatePrefState = {
  value: string
  /** When true, ask again on empty create. Default true until remembered. */
  ask: boolean
  /** Free text when value === 'custom'. */
  custom?: string
}

type StoredPrefs = {
  version: 1
  items: Partial<Record<CreatePrefId, CreatePrefState>>
}

const CUSTOM_OPTION: CreatePrefOption = {
  id: CUSTOM_PREF_VALUE,
  labelKey: 'studio.createPrefs.opt.custom',
}

function withCustom(options: readonly CreatePrefOption[]): CreatePrefOption[] {
  return [...options, CUSTOM_OPTION]
}

export const CREATE_PREF_DEFS: readonly CreatePrefDef[] = [
  {
    id: 'form',
    category: 'appearance',
    situations: ['utility', 'game', 'chat', 'media'],
    questionKey: 'studio.createPrefs.q.form',
    defaultValue: 'app',
    options: withCustom([
      { id: 'app', labelKey: 'studio.createPrefs.opt.form.app' },
      { id: 'game', labelKey: 'studio.createPrefs.opt.form.game' },
    ]),
  },
  {
    id: 'surface',
    category: 'appearance',
    situations: ['utility', 'game', 'chat', 'media'],
    questionKey: 'studio.createPrefs.q.surface',
    defaultValue: 'light',
    options: withCustom([
      { id: 'light', labelKey: 'studio.createPrefs.opt.surface.light' },
      { id: 'dark', labelKey: 'studio.createPrefs.opt.surface.dark' },
      { id: 'system', labelKey: 'studio.createPrefs.opt.surface.system' },
    ]),
  },
  {
    id: 'density',
    category: 'chrome',
    situations: ['utility', 'chat'],
    questionKey: 'studio.createPrefs.q.density',
    defaultValue: 'simple',
    options: withCustom([
      { id: 'simple', labelKey: 'studio.createPrefs.opt.density.simple' },
      { id: 'rich', labelKey: 'studio.createPrefs.opt.density.rich' },
    ]),
  },
  {
    id: 'input',
    category: 'input',
    situations: ['chat'],
    questionKey: 'studio.createPrefs.q.input',
    defaultValue: 'text',
    options: withCustom([
      { id: 'text', labelKey: 'studio.createPrefs.opt.input.text' },
      { id: 'voice', labelKey: 'studio.createPrefs.opt.input.voice' },
      { id: 'either', labelKey: 'studio.createPrefs.opt.input.either' },
    ]),
  },
  {
    id: 'projection',
    category: 'game',
    situations: ['game'],
    questionKey: 'studio.createPrefs.q.projection',
    defaultValue: '2d',
    options: withCustom([
      { id: '2d', labelKey: 'studio.createPrefs.opt.projection.2d' },
      { id: '3d', labelKey: 'studio.createPrefs.opt.projection.3d' },
    ]),
  },
  {
    id: 'orientation',
    category: 'game',
    situations: ['game'],
    questionKey: 'studio.createPrefs.q.orientation',
    defaultValue: 'portrait',
    options: withCustom([
      { id: 'portrait', labelKey: 'studio.createPrefs.opt.orientation.portrait' },
      { id: 'landscape', labelKey: 'studio.createPrefs.opt.orientation.landscape' },
    ]),
  },
  {
    id: 'motion',
    category: 'chrome',
    situations: ['media'],
    questionKey: 'studio.createPrefs.q.motion',
    defaultValue: 'calm',
    options: withCustom([
      { id: 'calm', labelKey: 'studio.createPrefs.opt.motion.calm' },
      { id: 'lively', labelKey: 'studio.createPrefs.opt.motion.lively' },
    ]),
  },
]

export const CREATE_PREF_CATEGORY_ORDER: readonly CreatePrefCategory[] = [
  'appearance',
  'chrome',
  'input',
  'game',
]

const DEF_BY_ID = new Map(CREATE_PREF_DEFS.map((d) => [d.id, d]))

const GAME_RE =
  /游戏|闯关|塔防|射击|对战|棋牌|消除|俄罗斯|贪吃蛇|横屏玩|three\.?js|webgl|\b3d\b|\b2d\b\s*游戏|moba|royale/i
const CHAT_RE = /聊天|对话|助手|陪聊|口信|私聊/
const MEDIA_RE = /相册|相机|拍照|录像|视频|播放器|看图/

/** Prefs-only domain hints — do not import taxonomyCore (direction catalog cold-start). */
function prefsDomainLooksLikeGame(domain: string | null | undefined): boolean {
  if (!domain) return false
  const d = String(domain)
  return (
    d === 'games' ||
    d === 'game' ||
    d.startsWith('game:') ||
    d === 'app:游戏' ||
    d.includes(':游戏')
  )
}

export function classifyCreateSituation(
  prompt: string,
  opts?: { form?: string; domain?: string | null },
): CreateSituation {
  if (opts?.form === 'game' || prefsDomainLooksLikeGame(opts?.domain)) {
    return 'game'
  }
  const domain = String(opts?.domain || '')
  if (domain === 'social' || domain === 'app:社交') return 'chat'
  if (domain === 'entertainment' || domain === 'app:娱乐') return 'media'
  const text = String(prompt || '')
  if (GAME_RE.test(text)) return 'game'
  if (CHAT_RE.test(text)) return 'chat'
  if (MEDIA_RE.test(text)) return 'media'
  return 'utility'
}

export function createPrefDef(id: CreatePrefId): CreatePrefDef {
  const def = DEF_BY_ID.get(id)
  if (!def) throw new Error(`unknown create pref: ${id}`)
  return def
}

function isKnownOptionId(def: CreatePrefDef, value: string): boolean {
  return def.options.some((o) => o.id === value)
}

export function prefsForSituation(
  situation: CreateSituation,
  opts?: { form?: string },
): CreatePrefDef[] {
  const form = opts?.form
  return CREATE_PREF_DEFS.filter((d) => {
    if (d.id === 'form' || d.id === 'surface') return true
    if (d.id === 'density' && form === 'game') return false
    return d.situations.includes(situation)
  })
}

function readStore(): StoredPrefs {
  try {
    const raw = hostStorageGet(CREATE_PREFS_STORAGE_KEY)
    if (!raw) return { version: 1, items: {} }
    const parsed = JSON.parse(raw) as StoredPrefs
    if (!parsed || parsed.version !== 1 || !parsed.items) {
      return { version: 1, items: {} }
    }
    return parsed
  } catch {
    return { version: 1, items: {} }
  }
}

function writeStore(next: StoredPrefs): void {
  try {
    hostStorageSet(CREATE_PREFS_STORAGE_KEY, JSON.stringify(next))
    window.dispatchEvent(new Event(CREATE_PREFS_EVENT))
  } catch {
    // Quota / private mode: keep in-memory ask flow; settings just won't persist.
  }
}

function normalizePrefState(
  def: CreatePrefDef,
  row: CreatePrefState | undefined,
): CreatePrefState {
  if (!row || typeof row !== 'object') {
    return { value: def.defaultValue, ask: def.id !== 'surface' }
  }
  const ask = def.id === 'surface' ? false : row.ask !== false
  const raw = String(row.value ?? '')
  const value = def.id === 'form' && raw === 'page' ? def.defaultValue : raw
  const custom =
    typeof row.custom === 'string' ? row.custom : undefined
  if (value === CUSTOM_PREF_VALUE) {
    return { value: CUSTOM_PREF_VALUE, custom: custom ?? '', ask }
  }
  if (isKnownOptionId(def, value)) {
    return { value, ask, custom }
  }
  if (value) {
    return { value: CUSTOM_PREF_VALUE, custom: value, ask }
  }
  return { value: def.defaultValue, ask }
}

export function loadCreatePref(id: CreatePrefId): CreatePrefState {
  return normalizePrefState(createPrefDef(id), readStore().items[id])
}

export function loadCreatePrefs(): Record<CreatePrefId, CreatePrefState> {
  const out = {} as Record<CreatePrefId, CreatePrefState>
  for (const def of CREATE_PREF_DEFS) {
    out[def.id] = loadCreatePref(def.id)
  }
  return out
}

export function saveCreatePref(
  id: CreatePrefId,
  patch: Partial<CreatePrefState>,
): void {
  const cur = loadCreatePref(id)
  const def = createPrefDef(id)
  const nextValue = patch.value ?? cur.value
  const nextCustom =
    patch.custom !== undefined ? patch.custom : cur.custom
  const ask = def.id === 'surface' ? false : (patch.ask ?? cur.ask)
  const items = { ...readStore().items }
  if (nextValue === CUSTOM_PREF_VALUE) {
    items[id] = {
      value: CUSTOM_PREF_VALUE,
      custom: nextCustom ?? '',
      ask,
    }
  } else if (isKnownOptionId(def, nextValue)) {
    items[id] = { value: nextValue, ask }
  } else if (nextValue) {
    items[id] = {
      value: CUSTOM_PREF_VALUE,
      custom: nextValue,
      ask,
    }
  } else {
    items[id] = { value: def.defaultValue, ask }
  }
  writeStore({ version: 1, items })
}

/** Persist a first-ask answer and stop asking (remember checkbox on). */
export function rememberCreatePref(
  id: CreatePrefId,
  value: string,
  custom?: string,
): void {
  saveCreatePref(id, { value, custom, ask: false })
}

export function subscribeCreatePrefs(fn: () => void): () => void {
  window.addEventListener(CREATE_PREFS_EVENT, fn)
  return () => window.removeEventListener(CREATE_PREFS_EVENT, fn)
}

/** Prefs that should be asked now (never answered, or settings “ask again”). */
export function listCreatePrefsToAsk(
  situation: CreateSituation,
  opts?: { form?: string },
): CreatePrefId[] {
  return prefsForSituation(situation, opts)
    .filter((def) => def.id !== 'surface' && loadCreatePref(def.id).ask)
    .map((def) => def.id)
}

export function inferCreatePrefHint(
  id: CreatePrefId,
  prompt: string,
): string | null {
  const text = String(prompt || '')
  if (id === 'form' && /游戏|闯关|塔防/.test(text)) return 'game'
  if (id === 'projection' && /3d|three|webgl|立体/i.test(text)) return '3d'
  if (id === 'projection' && /2d|平面|像素/i.test(text)) return '2d'
  if (id === 'orientation' && /横屏|landscape/i.test(text)) return 'landscape'
  if (id === 'orientation' && /竖屏|portrait/i.test(text)) return 'portrait'
  if (id === 'input' && /语音|说话|听写|语音输入/.test(text)) return 'voice'
  if (id === 'surface' && /深色|暗色|夜间/.test(text)) return 'dark'
  if (id === 'surface' && /浅色|亮色/.test(text)) return 'light'
  if (id === 'surface' && /跟随系统|系统主题/.test(text)) return 'system'
  return null
}

export function resolveCreatePrefValue(
  id: CreatePrefId,
  prompt: string,
  override?: string,
): string {
  const def = createPrefDef(id)
  if (override === CUSTOM_PREF_VALUE) return CUSTOM_PREF_VALUE
  if (override && isKnownOptionId(def, override)) return override
  const hint = inferCreatePrefHint(id, prompt)
  if (hint) return hint
  return loadCreatePref(id).value
}

function displayPrefValue(
  id: CreatePrefId,
  value: string,
  custom: string | undefined,
  locale: Locale,
): string {
  if (value === CUSTOM_PREF_VALUE) {
    const text = (custom ?? loadCreatePref(id).custom ?? '').trim()
    return text || (locale === 'en' ? 'other' : '其他')
  }
  const table = locale === 'en' ? AGENT_VALUE_EN : AGENT_VALUE_ZH
  return table[id]?.[value] ?? value
}

const AGENT_VALUE_ZH: Record<string, Record<string, string>> = {
  form: { app: '轻应用', game: '游戏' },
  surface: { light: '浅色', dark: '深色', system: '跟随系统' },
  density: { simple: '简洁明了', rich: '功能全面' },
  input: { text: '文字输入', voice: '语音输入', either: '文字和语音都可以' },
  projection: { '2d': '2D', '3d': '3D' },
  orientation: { portrait: '竖屏', landscape: '横屏' },
  motion: { calm: '少动效', lively: '活泼动效' },
}

const AGENT_VALUE_EN: Record<string, Record<string, string>> = {
  form: { app: 'light app', game: 'game' },
  surface: { light: 'light', dark: 'dark', system: 'follow system' },
  density: { simple: 'simple', rich: 'full-featured' },
  input: { text: 'text', voice: 'voice', either: 'text or voice' },
  projection: { '2d': '2D', '3d': '3D' },
  orientation: { portrait: 'portrait', landscape: 'landscape' },
  motion: { calm: 'calm motion', lively: 'lively motion' },
}

const AGENT_LABEL_ZH: Record<CreatePrefId, string> = {
  form: '形态',
  surface: '配色',
  density: '界面信息量',
  input: '输入方式',
  projection: '游戏画面',
  orientation: '游戏方向',
  motion: '动效',
}

const AGENT_LABEL_EN: Record<CreatePrefId, string> = {
  form: 'form',
  surface: 'colors',
  density: 'density',
  input: 'input',
  projection: 'game view',
  orientation: 'orientation',
  motion: 'motion',
}

function prefsLocale(locale?: Locale): Locale {
  return locale ?? (getLocale() === 'en' ? 'en' : 'zh-CN')
}

export function prefDimLabel(id: CreatePrefId, locale?: Locale): string {
  const lang = prefsLocale(locale)
  return (lang === 'en' ? AGENT_LABEL_EN : AGENT_LABEL_ZH)[id]
}

export const CREATE_PREFS_MARKER = '【制作偏好】'
export const CREATE_PREFS_MARKER_EN = '[Making preferences]'

export type CreateStoreSelection = {
  category: string
  topic?: string
}

function formatStoreLine(
  store: CreateStoreSelection | undefined,
  locale: Locale,
): string {
  const category = store?.category.trim() ?? ''
  if (!category) return ''
  const topic = store?.topic?.trim() ?? ''
  if (locale === 'en') {
    return topic
      ? `- Category: ${category} / ${topic}`
      : `- Category: ${category}`
  }
  return topic ? `- 分类：${category} / ${topic}` : `- 分类：${category}`
}

/** Appended to the user turn (not the system prefix) so prompt cache stays stable. */
export function formatCreatePrefsForAgent(
  situation: CreateSituation,
  prompt: string,
  overrides?: Partial<Record<CreatePrefId, string>>,
  customs?: Partial<Record<CreatePrefId, string>>,
  store?: CreateStoreSelection,
  locale?: Locale,
): string {
  const lang = prefsLocale(locale)
  const form = resolveCreatePrefValue('form', prompt, overrides?.form)
  const lines: string[] = []
  const storeLine = formatStoreLine(store, lang)
  if (storeLine) lines.push(storeLine)
  const labels = lang === 'en' ? AGENT_LABEL_EN : AGENT_LABEL_ZH
  const sep = lang === 'en' ? ': ' : '：'
  for (const def of prefsForSituation(situation, { form })) {
    const value = resolveCreatePrefValue(def.id, prompt, overrides?.[def.id])
    const label = displayPrefValue(def.id, value, customs?.[def.id], lang)
    lines.push(`- ${labels[def.id]}${sep}${label}`)
  }
  if (!lines.length) return ''
  const intro =
    lang === 'en'
      ? 'Write the first version with these preferences. Do not ask this batch again:'
      : '按这些偏好写第一版，不要再问同一批问题：'
  const marker = lang === 'en' ? CREATE_PREFS_MARKER_EN : CREATE_PREFS_MARKER
  return `${marker}
${intro}
${lines.join('\n')}`
}

export function matchCreatePrefAnswer(
  id: CreatePrefId,
  raw: string,
  labelOf: (optionId: string) => string,
): string | null {
  const def = createPrefDef(id)
  const trimmed = String(raw || '').trim()
  if (!trimmed) return null
  if (trimmed === CUSTOM_PREF_VALUE) return CUSTOM_PREF_VALUE
  if (isKnownOptionId(def, trimmed)) return trimmed
  for (const opt of def.options) {
    if (labelOf(opt.id) === trimmed) return opt.id
  }
  const hint = inferCreatePrefHint(id, trimmed)
  if (hint && trimmed.length <= 12) return hint
  return null
}

/** MiniCPM writes standalone HTML — drop game/3D dims from the user-turn prefs. */
export function prefsForStandaloneHtml(
  situation: CreateSituation,
  overrides?: Partial<Record<CreatePrefId, string>>,
): {
  situation: CreateSituation
  overrides: Partial<Record<CreatePrefId, string>> | undefined
} {
  const form = overrides?.form
  if (
    situation === 'utility' &&
    form !== 'game' &&
    !overrides?.projection &&
    !overrides?.orientation &&
    !overrides?.motion
  ) {
    return { situation, overrides }
  }
  const next: Partial<Record<CreatePrefId, string>> = { ...overrides }
  if (!next.form || next.form === 'game') next.form = 'app'
  delete next.projection
  delete next.orientation
  delete next.motion
  return {
    situation: 'utility',
    overrides: next,
  }
}

export function withCreatePrefsBlock(
  userPrompt: string,
  situation: CreateSituation,
  overrides?: Partial<Record<CreatePrefId, string>>,
  customs?: Partial<Record<CreatePrefId, string>>,
  store?: CreateStoreSelection,
  locale?: Locale,
): string {
  const block = formatCreatePrefsForAgent(
    situation,
    userPrompt,
    overrides,
    customs,
    store,
    locale,
  )
  if (!block) return userPrompt
  return `${userPrompt.trim()}\n\n${block}`
}

export function createPrefsNavPreview(): string {
  const lang = prefsLocale()
  const form = loadCreatePref('form')
  const surface = loadCreatePref('surface')
  const bits = [
    displayPrefValue('form', form.value, form.custom, lang),
    displayPrefValue('surface', surface.value, surface.custom, lang),
  ]
  return bits.join(' · ')
}
