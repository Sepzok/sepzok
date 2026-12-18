import { useEffect, useRef, useState } from 'react'
import { useT } from '../lib/i18n/react'
import { callImageRpc } from '../lib/image/ondevice/infer.ts'
import { callLlmRpc, subscribeOnDeviceLlmNative } from '../lib/llm/ondevice/infer.ts'
import { inspectWeightHeader } from '../lib/modelSlots/inspect.ts'
import {
  createSlotId,
  listModelSlots,
  normalizeSlotName,
  normalizeSlotPrompt,
  removeModelSlot,
  setCurrentModelSlot,
  upsertModelSlot,
} from '../lib/modelSlots/store.ts'
import {
  MODEL_SLOT_TYPES,
  isModelSlotType,
  slotTypeLabelKey,
  type ModelSlotRecord,
  type ModelSlotType,
} from '../lib/modelSlots/types.ts'
import { hasNativeHostRpc } from '../lib/nativeHostBridge.ts'
import { callSpeechInferRpc } from '../lib/speech/speechBridge.generated.ts'
import { SettingsActionRow } from './SettingsActionRow.tsx'
import { SettingsGroup } from './SettingsGroup.tsx'

type Draft = {
  id: string
  type: ModelSlotType
  role: 'weight' | 'mmproj'
}

export function ModelSlotsSection() {
  const t = useT()
  const fileRef = useRef<HTMLInputElement>(null)
  const draftRef = useRef<Draft | null>(null)
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [slots, setSlots] = useState<ModelSlotRecord[]>(() => listModelSlots())
  const [notice, setNotice] = useState<{
    text: string
    kind: 'error' | 'status'
  } | null>(null)
  const native = hasNativeHostRpc('llmRpc')

  function refresh() {
    setSlots(listModelSlots())
  }

  useEffect(() => {
    return subscribeOnDeviceLlmNative((event) => {
      if (event.event === 'slotError') {
        setNotice({
          text: event.error || t('settings.modelSlots.needName'),
          kind: 'error',
        })
        return
      }
      if (event.event !== 'slotInstalled' || !event.slot) return
      const row = event.slot
      const id = String(row.id || '')
      const type = String(row.type || '')
      if (!id.startsWith('user-slot-') || !isModelSlotType(type)) return
      const existing = listModelSlots().find((slot) => slot.id === id)
      upsertModelSlot({
        id,
        name: String(row.name || existing?.name || ''),
        type,
        prompt: String(row.prompt || existing?.prompt || ''),
        arch: String(row.arch || existing?.arch || ''),
        bytes: Number(row.bytes || existing?.bytes || 0),
        fileName: existing?.fileName || '',
        mmproj: Boolean(row.mmproj),
        createdAt: existing?.createdAt || new Date().toISOString(),
      })
      setNotice(null)
      refresh()
    })
  }, [t])

  function begin(type: ModelSlotType, role: 'weight' | 'mmproj', id = createSlotId()) {
    let slotName = name.trim()
    let slotPrompt = prompt
    if (role === 'mmproj') {
      const existing = listModelSlots().find((slot) => slot.id === id)
      slotName = existing?.name || slotName
      slotPrompt = existing?.prompt || ''
    }
    try {
      slotName = normalizeSlotName(slotName)
      slotPrompt = normalizeSlotPrompt(slotPrompt)
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : t('settings.modelSlots.needName'),
        kind: 'error',
      })
      return
    }
    const draft: Draft = { id, type, role }
    draftRef.current = draft
    if (!native && role === 'mmproj') {
      setNotice({ text: t('settings.modelSlots.desktopOnly'), kind: 'status' })
      return
    }
    if (native) {
      const env = callLlmRpc('installUserSlot', {
        id,
        type,
        name: slotName,
        prompt: slotPrompt,
        role,
      })
      if (!env.ok) {
        setNotice({
          text: String(env.body.error || t('settings.modelSlots.needName')),
          kind: 'error',
        })
      }
      return
    }
    fileRef.current?.click()
  }

  async function onDesktopFile(file: File) {
    const draft = draftRef.current
    if (!draft || draft.role !== 'weight') return
    const bytes = new Uint8Array(await file.slice(0, 2 * 1024 * 1024).arrayBuffer())
    try {
      const inspected = inspectWeightHeader(bytes, draft.type)
      upsertModelSlot({
        id: draft.id,
        name: normalizeSlotName(name),
        type: draft.type,
        prompt: normalizeSlotPrompt(prompt),
        arch: inspected.arch,
        bytes: file.size,
        fileName: file.name,
        mmproj: !inspected.needsMmproj,
        createdAt: new Date().toISOString(),
      })
      setNotice({ text: t('settings.modelSlots.desktopOnly'), kind: 'status' })
      refresh()
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : t('settings.modelSlots.needName'),
        kind: 'error',
      })
    }
  }

  return (
    <SettingsGroup
      title={t('settings.modelSlots.title')}
      footer={t('settings.modelSlots.hint')}
    >
      {notice ? (
        <div className="settings-status-block">
          <p className={notice.kind === 'error' ? 'settings-error' : 'settings-section-preview'}>
            {notice.text}
          </p>
        </div>
      ) : null}
      <label className="model-slot-field">
        <span>{t('settings.modelSlots.name')}</span>
        <input value={name} maxLength={40} onChange={(ev) => setName(ev.target.value)} />
      </label>
      <label className="model-slot-field">
        <span>{t('settings.modelSlots.prompt')}</span>
        <textarea value={prompt} maxLength={2000} rows={3} onChange={(ev) => setPrompt(ev.target.value)} />
      </label>
      <input
        ref={fileRef}
        type="file"
        className="model-slot-file"
        onChange={(ev) => {
          const file = ev.target.files?.[0]
          ev.target.value = ''
          if (file) void onDesktopFile(file)
        }}
      />
      {MODEL_SLOT_TYPES.map((type) => (
        <SettingsActionRow
          key={type}
          title={t(slotTypeLabelKey(type))}
          onClick={() => begin(type, 'weight')}
        />
      ))}
      {slots.map((slot) => (
        <div key={slot.id} className="model-slot-row">
          <div>
            <div className="settings-section-title">{slot.name}</div>
            <div className="settings-section-preview">
              {t(slotTypeLabelKey(slot.type))}
              {slot.type === 'image-text-to-text' && !slot.mmproj
                ? ` · ${t('settings.modelSlots.needMmproj')}`
                : ''}
            </div>
          </div>
          <button type="button" className="model-slot-mini" onClick={() => { setCurrentModelSlot(slot.id); refresh() }}>
            {t('settings.modelSlots.makeCurrent')}
          </button>
          {slot.type === 'image-text-to-text' && !slot.mmproj ? (
            <button type="button" className="model-slot-mini" onClick={() => begin(slot.type, 'mmproj', slot.id)}>
              {t('settings.modelSlots.mmproj')}
            </button>
          ) : null}
          <button
            type="button"
            className="model-slot-mini"
            onClick={() => {
              removeModelSlot(slot.id)
              if (native) {
                if (slot.type === 'text-to-text' || slot.type === 'image-text-to-text') {
                  callLlmRpc('unload', { modelId: slot.id })
                }
                if (slot.type === 'text-to-image') callImageRpc('unload', { packId: slot.id })
                if (slot.type === 'audio-to-text' || slot.type === 'text-to-audio') {
                  callSpeechInferRpc('unload', { packId: slot.id })
                }
                callLlmRpc('removeUserSlot', { id: slot.id })
              }
              refresh()
            }}
          >
            {t('settings.modelSlots.remove')}
          </button>
        </div>
      ))}
    </SettingsGroup>
  )
}
