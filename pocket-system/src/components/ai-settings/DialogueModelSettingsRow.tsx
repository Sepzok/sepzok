import { useState } from 'react'
import { useT } from '../../lib/i18n/react.tsx'
import type { ApiSettings } from '../../types.ts'
import type { OpenSettingsPage } from '../../lib/capability/contributions.ts'
import { listRegisteredAiSources } from '../../lib/capability/contributions.ts'
import { dialogueModelHubPreview } from '../../lib/llm/dialogueModelPicker.ts'
import type { AiHubPurposeRow } from '../../lib/llm/aiHubPurposes.ts'
import { availableAiSources, sameSettingsModel, settingsModelOptions } from '../../lib/llm/aiSettingsModels.ts'
import { POCKET_OFFICIAL_PROVIDER_ID } from '../../lib/llm/aiProviders.ts'
import { ONDEVICE_MODELS } from '../../lib/llm/ondevice/catalog.ts'
import { AiSettingsRow } from './AiSettingsRow.tsx'
import { DialogueModelPickerSheet } from './DialogueModelPickerSheet.tsx'

type Props = {
  row: AiHubPurposeRow
  settings: ApiSettings
  onNavigate: OpenSettingsPage
  onPersist: (next: ApiSettings) => void
  initiallyOpen?: boolean
  onClose?: () => void
}

export function DialogueModelSettingsRow({ row, settings, onNavigate, onPersist, initiallyOpen, onClose }: Props) {
  const t = useT()
  const [open, setOpen] = useState(Boolean(initiallyOpen))
  const sources = availableAiSources(listRegisteredAiSources())
  const onDeviceTitle = (id: string) => {
    const entry = ONDEVICE_MODELS.find((model) => model.id === id)
    return entry ? t(entry.titleKey) : id
  }
  const options = settingsModelOptions(settings, row.capability, sources, onDeviceTitle)
  const current = options.models.find((model) => sameSettingsModel(row, model))
  const title = row.capability === 'text'
    ? t('settings.ai.dialogueModel.rowTitle')
    : t(`settings.ai.capability.${row.capability}`)
  const source = current?.source === 'byok' ? current.providerName
    : current?.source === 'official' ? t('settings.online.preferCloud.official')
    : current?.source === 'ondevice' ? t('settings.page.ai.ondevice') : ''
  if (row.capability === 'speech_synthesis') {
    return (
      <AiSettingsRow icon={row.capability} title={title} value={t('settings.ai.hub.speechSettings')}
        action onClick={() => onNavigate('speech')} testId="ai-model-speech_synthesis" />
    )
  }
  const unavailable = !options.models.length && !options.offerLogin && !options.setup.length
  const value = unavailable ? t('settings.ai.provider.unavailable')
    : current?.needsDownload ? t('settings.ai.dialogueModel.needDownload')
    : current ? current.label
    : options.offerLogin && row.providerId === POCKET_OFFICIAL_PROVIDER_ID && row.capability === 'text'
      ? settings.effortBindings.turbo.providerId === row.providerId
        ? dialogueModelHubPreview(settings, sources, t, onDeviceTitle)
        : t('settings.ai.dialogueModel.needLogin')
    : !options.models.length && options.offerLogin && !options.setup.length ? t('settings.online.preferCloud.officialLogin')
    : !options.models.length && !options.offerLogin && options.setup.length === 1 ? t('settings.ai.dialogueModel.setupByok')
    : t('settings.ai.hub.selectModel')
  return (
    <>
      <AiSettingsRow
        icon={row.capability}
        title={title}
        value={value}
        source={source ?? ''}
        action={!unavailable && (!current || current.needsDownload)}
        disabled={unavailable}
        onClick={() => setOpen(true)}
        testId={`ai-model-${row.capability}`}
      />
      {open ? (
        <DialogueModelPickerSheet
          row={row}
          title={title}
          options={options}
          settings={settings}
          onClose={() => { setOpen(false); onClose?.() }}
          onNavigate={onNavigate}
          onPersist={onPersist}
        />
      ) : null}
    </>
  )
}
