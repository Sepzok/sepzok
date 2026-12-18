/** Idea-scope host capabilities — picker chips, not the settings plugin catalog. */

import { listVisibleAiGenerations } from '../capability/contributions.ts'
import { CATALOGS } from '../i18n/catalog.ts'

export const IDEA_ANY_TOPIC_ID = 'any' as const
export const PROVIDE_ACTIONS_ID = 'provide_actions' as const

export const IDEA_CAPABILITY_LANES = ['device', 'network'] as const

export type IdeaCapabilityLane = (typeof IDEA_CAPABILITY_LANES)[number]

export type IdeaCapabilityId =
  | 'speech_recognize'
  | 'speech_recognize_online'
  | 'speech_synthesis'
  | 'speech_synthesis_online'
  | 'slm'
  | 'llm'
  | 'translate'
  | 'translate_online'
  | 'ocr'
  | 'detect'
  | 'decision'
  | 'media'
  | 'camera'
  | 'mic_record'
  | 'activity'
  | 'motion'
  | 'shake'
  | 'haptic'
  | 'remind'
  | 'share'
  | 'web_search'
  | 'provide_actions'

export type IdeaCapabilityGroupId =
  | 'camera'
  | 'microphone'
  | 'speaker'
  | 'look'
  | 'sensors'
  | 'intelligence'
  | 'system'

export type IdeaCapabilityComboId =
  | 'voice-chat'
  | 'voice-chat-online'
  | 'look-read'
  | 'dictate-speak'
  | 'dictate-speak-online'
  | 'steps-remind'

export type IdeaCapability = {
  id: IdeaCapabilityId
  group: IdeaCapabilityGroupId
  lane: IdeaCapabilityLane
  titleZh: string
  titleEn: string
  /** Catalog key when the chip comes from a generation plugin. */
  titleKey?: string
  /** Hidden until a visible generation row lists this id. */
  contributed?: boolean
  /** Combo-row chips sit with 语音对话, not inside a sensor group. */
  row?: 'combo' | 'group'
}

export type IdeaCapabilityGroup = {
  id: IdeaCapabilityGroupId
  titleZh: string
  titleEn: string
}

export type IdeaCapabilityCombo = {
  id: IdeaCapabilityComboId
  lane: IdeaCapabilityLane
  titleZh: string
  titleEn: string
  members: readonly IdeaCapabilityId[]
}

export const IDEA_CAPABILITY_GROUPS: readonly IdeaCapabilityGroup[] = [
  { id: 'camera', titleZh: '摄像头', titleEn: 'Camera' },
  { id: 'microphone', titleZh: '麦克风', titleEn: 'Microphone' },
  { id: 'speaker', titleZh: '扬声器', titleEn: 'Speaker' },
  { id: 'look', titleZh: '看图', titleEn: 'Vision' },
  { id: 'sensors', titleZh: '传感器', titleEn: 'Sensors' },
  { id: 'intelligence', titleZh: '智能', titleEn: 'Intelligence' },
  { id: 'system', titleZh: '系统', titleEn: 'System' },
]

export const IDEA_CAPABILITIES: readonly IdeaCapability[] = [
  {
    id: 'speech_recognize',
    group: 'microphone',
    lane: 'device',
    titleZh: '语音识别',
    titleEn: 'Speech recognition',
  },
  {
    id: 'speech_recognize_online',
    group: 'microphone',
    lane: 'network',
    titleZh: '在线听写',
    titleEn: 'Online dictation',
  },
  {
    id: 'speech_synthesis',
    group: 'speaker',
    lane: 'device',
    titleZh: '语音播放',
    titleEn: 'Speech playback',
    contributed: true,
  },
  {
    id: 'speech_synthesis_online',
    group: 'speaker',
    lane: 'network',
    titleZh: '在线朗读',
    titleEn: 'Online speech',
    contributed: true,
  },
  {
    id: 'slm',
    group: 'intelligence',
    lane: 'device',
    titleZh: '本地 AI',
    titleEn: 'On-device AI',
  },
  {
    id: 'llm',
    group: 'intelligence',
    lane: 'network',
    titleZh: '在线 AI',
    titleEn: 'Online AI',
  },
  {
    id: 'translate',
    group: 'intelligence',
    lane: 'device',
    titleZh: '本地翻译',
    titleEn: 'On-device translate',
  },
  {
    id: 'translate_online',
    group: 'intelligence',
    lane: 'network',
    titleZh: '在线翻译',
    titleEn: 'Online translate',
  },
  {
    id: 'media',
    group: 'camera',
    lane: 'device',
    titleZh: '拍照选图',
    titleEn: 'Camera and album',
  },
  {
    id: 'camera',
    group: 'camera',
    lane: 'device',
    titleZh: '实时画面',
    titleEn: 'Live view',
  },
  {
    id: 'mic_record',
    group: 'microphone',
    lane: 'device',
    titleZh: '录音',
    titleEn: 'Record audio',
  },
  {
    id: 'ocr',
    group: 'look',
    lane: 'device',
    titleZh: '文字识别',
    titleEn: 'Text recognition',
  },
  {
    id: 'detect',
    group: 'look',
    lane: 'device',
    titleZh: '找脸与物体',
    titleEn: 'Faces and objects',
  },
  {
    id: 'decision',
    group: 'look',
    lane: 'device',
    titleZh: '本机决策',
    titleEn: 'On-device decisions',
  },
  {
    id: 'activity',
    group: 'sensors',
    lane: 'device',
    titleZh: '步数',
    titleEn: 'Steps',
  },
  {
    id: 'motion',
    group: 'sensors',
    lane: 'device',
    titleZh: '体感',
    titleEn: 'Motion',
  },
  {
    id: 'shake',
    group: 'sensors',
    lane: 'device',
    titleZh: '摇动',
    titleEn: 'Shake',
    row: 'combo',
  },
  {
    id: 'haptic',
    group: 'sensors',
    lane: 'device',
    titleZh: '触感',
    titleEn: 'Haptics',
  },
  {
    id: 'remind',
    group: 'system',
    lane: 'device',
    titleZh: '提醒',
    titleEn: 'Reminders',
  },
  {
    id: 'share',
    group: 'system',
    lane: 'device',
    titleZh: '分享',
    titleEn: 'Share',
  },
  {
    id: 'web_search',
    group: 'system',
    lane: 'network',
    titleZh: '联网搜索',
    titleEn: 'Web search',
  },
  {
    id: 'provide_actions',
    group: 'system',
    lane: 'device',
    titleZh: '可供调用',
    titleEn: 'Callable',
  },
]

export const IDEA_CAPABILITY_COMBOS: readonly IdeaCapabilityCombo[] = [
  {
    id: 'voice-chat',
    lane: 'device',
    titleZh: '语音对话',
    titleEn: 'Voice chat',
    members: ['speech_recognize', 'slm', 'speech_synthesis'],
  },
  {
    id: 'voice-chat-online',
    lane: 'network',
    titleZh: '在线语音对话',
    titleEn: 'Online voice chat',
    members: ['speech_recognize_online', 'llm', 'speech_synthesis_online'],
  },
  {
    id: 'look-read',
    lane: 'device',
    titleZh: '看图识字',
    titleEn: 'Read from photo',
    members: ['ocr', 'media'],
  },
  {
    id: 'dictate-speak',
    lane: 'device',
    titleZh: '听写朗读',
    titleEn: 'Dictation and speech',
    members: ['speech_recognize', 'speech_synthesis'],
  },
  {
    id: 'dictate-speak-online',
    lane: 'network',
    titleZh: '在线听写朗读',
    titleEn: 'Online dictation and speech',
    members: ['speech_recognize_online', 'speech_synthesis_online'],
  },
  {
    id: 'steps-remind',
    lane: 'device',
    titleZh: '计步提醒',
    titleEn: 'Step reminders',
    members: ['activity', 'remind'],
  },
]

const CAPABILITY_IDS = new Set<string>(IDEA_CAPABILITIES.map((row) => row.id))
const COMBO_BY_ID = new Map(IDEA_CAPABILITY_COMBOS.map((row) => [row.id, row]))
const CAPABILITY_BY_ID = new Map(IDEA_CAPABILITIES.map((row) => [row.id, row]))
const IDEA_GROUP_IDS = new Set<string>(IDEA_CAPABILITY_GROUPS.map((row) => row.id))
const IDEA_LANES = new Set<string>(IDEA_CAPABILITY_LANES)

function visibleGenerationIdeaIds(): Set<string> {
  const ids = new Set<string>()
  for (const row of listVisibleAiGenerations()) {
    if (row.idea?.id) ids.add(row.idea.id)
    for (const idea of row.ideas ?? []) {
      if (idea?.id) ids.add(idea.id)
    }
  }
  return ids
}

function staticIdeaListed(row: IdeaCapability): boolean {
  if (!row.contributed) return true
  return visibleGenerationIdeaIds().has(row.id)
}

function generationIdeas(): IdeaCapability[] {
  const out: IdeaCapability[] = []
  const seen = new Set<string>()
  for (const row of listVisibleAiGenerations()) {
    const ideas = [row.idea, ...(row.ideas ?? [])]
    for (const idea of ideas) {
      if (!idea?.id || !idea.titleKey || seen.has(idea.id) || CAPABILITY_IDS.has(idea.id)) {
        continue
      }
      if (!IDEA_GROUP_IDS.has(idea.group) || !IDEA_LANES.has(idea.lane)) continue
      const titleZh = CATALOGS['zh-CN'][idea.titleKey]?.trim() ?? ''
      const titleEn = CATALOGS.en[idea.titleKey]?.trim() ?? ''
      if (!titleZh || !titleEn) continue
      seen.add(idea.id)
      out.push({
        id: idea.id as IdeaCapabilityId,
        group: idea.group as IdeaCapabilityGroupId,
        lane: idea.lane,
        titleZh,
        titleEn,
        titleKey: idea.titleKey,
      })
    }
  }
  return out
}

/**
 * Labels for generation-plugin ids only (picker rows that come from
 * listVisibleAiGenerations, not the static IDEA_CAPABILITIES table).
 * Native suggest_idea has no static row for these; the host hands the
 * titles over in the create hint. Only ids the plugin registry currently
 * lists (installed + capability on) get a label, so a stale draft id is dropped.
 */
export function ideaGenerationCapabilityLabels(
  ids: readonly string[] | null | undefined,
): Record<string, { zh: string; en: string }> {
  const out: Record<string, { zh: string; en: string }> = {}
  const wanted = new Set(ids ?? [])
  for (const row of generationIdeas()) {
    if (!wanted.has(row.id)) continue
    out[row.id] = { zh: row.titleZh, en: row.titleEn }
  }
  return out
}

export function listedIdeaCapabilities(): IdeaCapability[] {
  return [...IDEA_CAPABILITIES.filter(staticIdeaListed), ...generationIdeas()]
}

export function isIdeaCapabilityId(id: string): id is IdeaCapabilityId {
  const row = CAPABILITY_BY_ID.get(id as IdeaCapabilityId)
  if (row) return staticIdeaListed(row)
  return generationIdeas().some((item) => item.id === id)
}

export function ideaCapabilityById(id: string): IdeaCapability | undefined {
  const row = CAPABILITY_BY_ID.get(id as IdeaCapabilityId)
  if (row) return staticIdeaListed(row) ? row : undefined
  return generationIdeas().find((item) => item.id === id)
}

export function ideaCapabilityComboById(
  id: string,
): IdeaCapabilityCombo | undefined {
  return COMBO_BY_ID.get(id as IdeaCapabilityComboId)
}

export function ideaCapabilityLane(
  id: string,
): IdeaCapabilityLane | undefined {
  return (
    ideaCapabilityById(id)?.lane ?? ideaCapabilityComboById(id)?.lane
  )
}

export function ideaCapabilitiesForGroup(
  group: IdeaCapabilityGroupId,
  lane?: IdeaCapabilityLane,
): IdeaCapability[] {
  return listedIdeaCapabilities().filter(
    (row) =>
      row.id !== PROVIDE_ACTIONS_ID &&
      row.group === group &&
      row.row !== 'combo' &&
      (lane == null || row.lane === lane),
  )
}

export function ideaCombosForLane(lane: IdeaCapabilityLane): IdeaCapabilityCombo[] {
  const listed = new Set(listedIdeaCapabilities().map((row) => row.id))
  return IDEA_CAPABILITY_COMBOS.filter(
    (row) => row.lane === lane && row.members.every((id) => listed.has(id)),
  )
}

export function ideaCapabilityLanesForGroup(
  group: IdeaCapabilityGroupId,
): IdeaCapabilityLane[] {
  return IDEA_CAPABILITY_LANES.filter(
    (lane) => ideaCapabilitiesForGroup(group, lane).length > 0,
  )
}

export function ideaComboLanes(): IdeaCapabilityLane[] {
  return IDEA_CAPABILITY_LANES.filter(
    (lane) =>
      ideaCombosForLane(lane).length > 0 ||
      ideaComboRowCapabilities(lane).length > 0,
  )
}

export function ideaComboRowCapabilities(
  lane?: IdeaCapabilityLane,
): IdeaCapability[] {
  return IDEA_CAPABILITIES.filter(
    (row) => row.row === 'combo' && (lane == null || row.lane === lane),
  )
}

export function isIdeaComboRowCapabilityId(id: string): boolean {
  return ideaCapabilityById(id)?.row === 'combo'
}

export function ideaCapabilityIdsFromDraft(opts: {
  capabilityIds?: readonly string[] | null
}): IdeaCapabilityId[] {
  const seen = new Set<IdeaCapabilityId>()
  const out: IdeaCapabilityId[] = []
  for (const raw of opts.capabilityIds ?? []) {
    const id = raw.trim()
    if (!isIdeaCapabilityId(id) || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

export function ideaHostCapabilityIds(
  ids: readonly string[] | null | undefined,
): IdeaCapabilityId[] {
  return ideaCapabilityIdsFromDraft({ capabilityIds: ids }).filter(
    (id) => id !== PROVIDE_ACTIONS_ID,
  )
}

function withStickyProvide(
  prev: readonly IdeaCapabilityId[],
  next: readonly IdeaCapabilityId[],
): IdeaCapabilityId[] {
  if (prev.includes(PROVIDE_ACTIONS_ID) && !next.includes(PROVIDE_ACTIONS_ID)) {
    return [...next, PROVIDE_ACTIONS_ID]
  }
  return [...next]
}

export function capabilityComboPressed(
  ids: readonly string[],
  comboId: string,
): boolean {
  const combo = ideaCapabilityComboById(comboId)
  if (!combo) return false
  const selected = new Set(ideaCapabilityIdsFromDraft({ capabilityIds: ids }))
  return combo.members.every((id) => selected.has(id))
}

function matchingCapabilityCombo(
  ids: readonly IdeaCapabilityId[],
): IdeaCapabilityCombo | undefined {
  const selected = new Set<IdeaCapabilityId>(
    ids.filter((id) => id !== PROVIDE_ACTIONS_ID),
  )
  return IDEA_CAPABILITY_COMBOS.find(
    (combo) =>
      combo.members.length === selected.size &&
      combo.members.every((id) => selected.has(id)),
  )
}

export function applyCapabilityPick(
  ids: readonly string[],
  id: string,
): IdeaCapabilityId[] {
  const current = ideaCapabilityIdsFromDraft({ capabilityIds: ids })
  const combo = ideaCapabilityComboById(id)
  if (combo) {
    const selected = new Set(current)
    const allOn = combo.members.every((member) => selected.has(member))
    if (allOn) {
      return current.filter((row) => !combo.members.includes(row))
    }
    const next = [...current]
    for (const member of combo.members) {
      if (!selected.has(member)) next.push(member)
    }
    return next
  }
  if (!isIdeaCapabilityId(id)) return current
  const at = current.indexOf(id)
  if (at >= 0) {
    return current.filter((row) => row !== id)
  }
  return [...current, id]
}

/** Single-select replaces; multi-select toggles. Same as purpose chips.
 * 可供调用在联动页签上，点选其它能力时不要把它清掉。 */
export function applyCapabilityScopePick(
  ids: readonly string[],
  id: string,
  multi: boolean,
): IdeaCapabilityId[] {
  const current = ideaCapabilityIdsFromDraft({ capabilityIds: ids })
  if (id === PROVIDE_ACTIONS_ID) return applyCapabilityPick(current, id)
  if (multi) return applyCapabilityPick(current, id)
  const combo = ideaCapabilityComboById(id)
  if (combo) return withStickyProvide(current, combo.members)
  if (!isIdeaCapabilityId(id)) return current
  return withStickyProvide(current, [id])
}

/** Keep an exact combo; otherwise the last host capability. */
export function collapseCapabilitySelection(
  ids: readonly string[],
): IdeaCapabilityId[] {
  const current = ideaCapabilityIdsFromDraft({ capabilityIds: ids })
  const rest = ideaHostCapabilityIds(current)
  if (rest.length <= 1) return withStickyProvide(current, rest)
  const combo = matchingCapabilityCombo(rest)
  if (combo) return withStickyProvide(current, combo.members)
  const last = rest[rest.length - 1]
  return withStickyProvide(current, last ? [last] : [])
}

export function shouldRestoreIdeaScopeMulti(opts: {
  categoryIds: readonly string[]
  topicIds: readonly string[]
  capabilityIds?: readonly string[] | null
  invokeActionKeys?: readonly string[] | null
}): boolean {
  if (opts.categoryIds.filter(Boolean).length > 1) return true
  if (opts.topicIds.filter(Boolean).length > 1) return true
  if ((opts.invokeActionKeys ?? []).filter(Boolean).length > 1) return true
  const caps = ideaHostCapabilityIds(opts.capabilityIds)
  if (caps.length <= 1) return false
  return !matchingCapabilityCombo(caps)
}

export function ideaCapabilityLabelKey(
  cap: Pick<IdeaCapability, 'id' | 'titleKey'>,
): string {
  return cap.titleKey ?? `studio.createIm.capability.${cap.id}`
}

export function ideaCapabilityExampleId(id: string): string | null {
  for (const row of listVisibleAiGenerations()) {
    const ideas = [row.idea, ...(row.ideas ?? [])]
    for (const idea of ideas) {
      if (idea?.id !== id) continue
      return idea.exampleId ?? null
    }
  }
  return null
}

export function ideaCapabilityLabel(
  id: string,
  locale: 'zh-CN' | 'en',
): string {
  const row = ideaCapabilityById(id)
  if (!row) return ''
  return locale === 'en' ? row.titleEn : row.titleZh
}

export function ideaCapabilityComboLabel(
  id: string,
  locale: 'zh-CN' | 'en',
): string {
  const row = ideaCapabilityComboById(id)
  if (!row) return ''
  return locale === 'en' ? row.titleEn : row.titleZh
}

export function matchedIdeaCapabilityCombo(
  ids: readonly string[],
): IdeaCapabilityCombo | undefined {
  return matchingCapabilityCombo(ideaCapabilityIdsFromDraft({ capabilityIds: ids }))
}

export function ideaShakeHostHint(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Shake: use the host shake event (sepzok.shake). Do not compute shake from accelerometer readings.'
    : '摇动：用宿主摇动事件（sepzok.shake），不要自己用加速度计算。'
}

export function ideaCameraHostHint(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Live view: use sepzok.camera (host preview). Do not call getUserMedia inside the iframe. Close each transferred ImageBitmap.'
    : '实时画面：用 sepzok.camera（宿主开镜），不要在 iframe 里 getUserMedia。过户的 ImageBitmap 用完必须 close。'
}

export function ideaDetectHostHint(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Faces and objects: use sepzok.detect (boxes only). Do not send pixels or invent a face API.'
    : '找脸与物体：用 sepzok.detect（只出框），不要传像素或自造人脸接口。'
}

export function ideaDecisionHostHint(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Decisions: use sepzok.decision.systemOne (choice / score / yes-no). Do not invent a cloud decision API.'
    : '决策：用 sepzok.decision.systemOne（选择题 / 打分 / 是否），不要自造云端决策接口。'
}

export function ideaMicRecordHostHint(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Record audio: use sepzok.speech.record. For transcription also pick Speech recognition. Do not open the microphone in the iframe.'
    : '录音：用 sepzok.speech.record；要转写再点语音识别。不要在 iframe 里开麦。'
}

export function ideaSpeechOnlineHostHint(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Online dictation and speech: still use sepzok.speech. The host routes to the online engine. Do not add a cloud speech SDK.'
    : '在线听写朗读：仍用 sepzok.speech，宿主会走网上听写或朗读。不要另接云语音 SDK。'
}

export function ideaTranslateOnlineHostHint(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Online translate: still use sepzok.translate. Do not call sepzok.ai or sepzok.reply to translate.'
    : '在线翻译：仍用 sepzok.translate，不要用 sepzok.ai 或 sepzok.reply 冒充翻译。'
}

export function ideaProvideActionsHostHint(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Callable: expose set_meta quickActions (and input ports if needed). Other apps invoke via sepzok.capability.invoke with pkg:/light: after the user grants. Read light-app-action-provide.'
    : '可供调用：用 set_meta quickActions（需要时再加接收口）。其它应用经用户授权后用 sepzok.capability.invoke 打 pkg:/light:。先读 light-app-action-provide。'
}

export function isIdeaAnyTopicId(id: string | null | undefined): boolean {
  return id === IDEA_ANY_TOPIC_ID
}

export function shouldWriteBackIdeaTopic(id: string | null | undefined): boolean {
  return Boolean(id) && id !== 'custom' && !isIdeaAnyTopicId(id)
}
