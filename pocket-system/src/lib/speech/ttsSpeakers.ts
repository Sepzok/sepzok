import { t } from '../i18n/runtime.ts'
import { SPEECH_PACK_ROWS, type SpeechPackRow } from './ondevice/packs.generated.ts'
import { getSpeechPack, type SpeechPack } from './speechBridge.generated.ts'
import { soleRowWhenCatalogPresent } from '../ondevice/catalogPresence.ts'
import {
  loadSpeechOnDevicePrefs,
  saveSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from './speechBridge.generated.ts'
import type { SpeechCatalogView } from './voiceComposer.ts'

export type TtsSpeakerGroupId = 'zh-female' | 'zh-male' | 'en' | 'cloud' | 'prompt'

export type TtsSpeakerOption = {
  id: string
  label: string
  group: TtsSpeakerGroupId
  /** Integer sid for Piper / Kokoro native infer. */
  sid?: number
}

export type TtsSpeakersView = {
  pluginId: string
  selectedId: string
  groups: { id: TtsSpeakerGroupId; label: string }[]
  options: TtsSpeakerOption[]
}

export function kokoroSpeakerIds(
  rows: readonly Pick<SpeechPackRow, 'nativeLayout' | 'speakers'>[],
): string[] {
  const matches = rows.filter((row) => row.nativeLayout === 'kokoro')
  const row = soleRowWhenCatalogPresent(rows, matches, 'speech kokoro layout is not unique')
  return row?.speakers.map((speaker) => speaker.id) ?? []
}

/** Kokoro voice ids in catalog sid order. */
export const KOKORO_V11_NAMES = kokoroSpeakerIds(SPEECH_PACK_ROWS)

export function kokoroGroupForName(name: string): TtsSpeakerGroupId {
  if (name.startsWith('zf_')) return 'zh-female'
  if (name.startsWith('zm_')) return 'zh-male'
  return 'en'
}

export function speakerGroupLabel(group: TtsSpeakerGroupId): string {
  if (group === 'zh-female') return t('settings.speech.voice.groupZhFemale')
  if (group === 'zh-male') return t('settings.speech.voice.groupZhMale')
  if (group === 'en') return t('settings.speech.voice.groupEn')
  if (group === 'prompt') return t('settings.speech.voice.groupPrompt')
  return t('settings.speech.voice.groupCloud')
}

function titleCaseVoice(name: string): string {
  const raw = name.includes('_') ? name.slice(name.indexOf('_') + 1) : name
  if (!raw) return name
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

export function kokoroSpeakerLabel(name: string): string {
  const group = kokoroGroupForName(name)
  if (group === 'en') {
    return t('settings.speech.voice.enNamed', { name: titleCaseVoice(name) })
  }
  const num = name.replace(/^[a-z]+_/, '')
  return group === 'zh-male'
    ? t('settings.speech.voice.zhMale', { name: num })
    : t('settings.speech.voice.zhFemale', { name: num })
}

function speakersFromPack(pack: SpeechPack): TtsSpeakerOption[] {
  return pack.speakers.map((speaker) => {
    const group = (speaker.group || kokoroGroupForName(speaker.id)) as TtsSpeakerGroupId
    return {
      id: speaker.id,
      group,
      sid: speaker.sid,
      label: speaker.labelKey ? t(speaker.labelKey) : kokoroSpeakerLabel(speaker.id),
    }
  })
}

function cloudSpeakerLabel(id: string, label?: string): string {
  const trimmed = String(label || '').trim()
  if (trimmed && trimmed !== id) return trimmed
  const parts = id.split('_').filter(Boolean)
  if (parts.length >= 3 && (parts[0] === 'zh' || parts[0] === 'en')) {
    return parts.slice(1, 3).join(' ')
  }
  return id
}

// Lazy for cyclic module evaluation (speech units declare at import time);
// see ttsEmotions.ts.
var cloudSpeakerPluginIds: Set<string> | undefined
function cloudSpeakerIds(): Set<string> {
  return (cloudSpeakerPluginIds ??= new Set<string>())
}

/** A speech unit whose speakers come from the cloud catalog registers its own id. */
export function declareCloudTtsSpeakers(pluginId: string): void {
  const id = pluginId.trim()
  if (!id) throw new Error('tts speaker plugin id missing')
  cloudSpeakerIds().add(id)
}

function cloudOptions(catalog: SpeechCatalogView | null): TtsSpeakerOption[] {
  const listed = catalog?.speakers?.filter((s) => s.id.trim()) || []
  if (listed.length) {
    return listed.map((s) => ({
      id: s.id,
      label: cloudSpeakerLabel(s.id, s.label),
      group: 'cloud' as const,
    }))
  }
  const fallback = String(catalog?.defaultSpeaker || '').trim()
  if (!fallback) return []
  return [{ id: fallback, label: cloudSpeakerLabel(fallback), group: 'cloud' }]
}

export function listTtsSpeakerOptions(
  pluginId: string,
  catalog: SpeechCatalogView | null = null,
): TtsSpeakerOption[] {
  const pack = getSpeechPack(pluginId)
  if (pack) return speakersFromPack(pack)
  if (cloudSpeakerIds().has(pluginId)) return cloudOptions(catalog)
  return []
}

export function defaultTtsSpeakerId(
  pluginId: string,
  catalog: SpeechCatalogView | null = null,
): string {
  const pack = getSpeechPack(pluginId)
  if (pack) return pack.defaultSpeaker
  const cloud = String(catalog?.defaultSpeaker || '').trim()
  if (cloud) return cloud
  return listTtsSpeakerOptions(pluginId, catalog)[0]?.id || ''
}

export function findTtsSpeakerOption(
  pluginId: string,
  raw: string,
  catalog: SpeechCatalogView | null = null,
): TtsSpeakerOption | undefined {
  const speaker = String(raw || '').trim()
  if (!speaker) return undefined
  const options = listTtsSpeakerOptions(pluginId, catalog)
  const exact = options.find((o) => o.id === speaker)
  if (exact) return exact
  const pack = getSpeechPack(pluginId)
  if (pack?.nativeLayout === 'kokoro') {
    const sid = Number.parseInt(speaker, 10)
    if (String(sid) === speaker) return options.find((o) => o.sid === sid)
  }
  if (pack?.nativeLayout === 'piper' && speaker === '0') {
    return options.find((o) => o.sid === 0)
  }
  if (cloudSpeakerIds().has(pluginId)) {
    return {
      id: speaker,
      label: cloudSpeakerLabel(speaker),
      group: 'cloud',
    }
  }
  return undefined
}

export function selectedTtsSpeakerId(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  catalog: SpeechCatalogView | null = null,
  pluginId: string = prefs.speechTtsPluginId,
): string {
  const stored = prefs.speechTtsSpeakerByPlugin?.[pluginId]?.trim() || ''
  if (stored && findTtsSpeakerOption(pluginId, stored, catalog)) return stored
  return defaultTtsSpeakerId(pluginId, catalog)
}

export function buildTtsSpeakersView(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  catalog: SpeechCatalogView | null = null,
): TtsSpeakersView {
  const pluginId = prefs.speechTtsPluginId
  const options = listTtsSpeakerOptions(pluginId, catalog)
  const selectedId = selectedTtsSpeakerId(prefs, catalog)
  const groupIds = [...new Set(options.map((o) => o.group))]
  return {
    pluginId,
    selectedId,
    groups: groupIds.map((id) => ({ id, label: speakerGroupLabel(id) })),
    options,
  }
}

export async function resolveTtsSpeakersView(
  deps: {
    loadCatalog?: () => Promise<SpeechCatalogView | null>
    prefs?: SpeechOnDevicePrefs
  } = {},
): Promise<TtsSpeakersView> {
  const catalog = deps.loadCatalog ? await deps.loadCatalog() : null
  return buildTtsSpeakersView(deps.prefs ?? loadSpeechOnDevicePrefs(), catalog)
}

export function selectTtsSpeaker(
  speakerId: string,
  deps: {
    prefs?: SpeechOnDevicePrefs
    catalog?: SpeechCatalogView | null
  } = {},
): TtsSpeakersView {
  const prefs = deps.prefs ?? loadSpeechOnDevicePrefs()
  const pluginId = prefs.speechTtsPluginId
  const catalog = deps.catalog ?? null
  const found = findTtsSpeakerOption(pluginId, speakerId, catalog)
  if (!found) {
    throw new Error(t('settings.speech.voice.unknown'))
  }
  saveSpeechOnDevicePrefs({
    speechTtsSpeakerByPlugin: {
      ...(prefs.speechTtsSpeakerByPlugin || {}),
      [pluginId]: found.id,
    },
  })
  return buildTtsSpeakersView(loadSpeechOnDevicePrefs(), catalog)
}

/** Sid string for on-device infer; Doubao id otherwise. */
export function speakerArgForTtsInvoke(
  speaker: string | undefined,
  pluginId: string = loadSpeechOnDevicePrefs().speechTtsPluginId,
  catalog: SpeechCatalogView | null = null,
): string | undefined {
  const explicit = String(speaker || '').trim()
  const resolved =
    explicit || selectedTtsSpeakerId(loadSpeechOnDevicePrefs(), catalog, pluginId)
  if (!resolved) return undefined
  const found = findTtsSpeakerOption(pluginId, resolved, catalog)
  if (found?.sid != null) return String(found.sid)
  if (found) return found.id
  if (explicit) throw new Error(t('settings.speech.voice.unknown'))
  return undefined
}

export function previewTextForSpeaker(option: TtsSpeakerOption | undefined): string {
  if (option?.group === 'en') return t('settings.speech.voice.previewEn')
  return t('settings.speech.voice.previewZh')
}
