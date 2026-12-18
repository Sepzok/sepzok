import { useState } from 'react'
import { HostModalBackdrop } from '../HostModalBackdrop.tsx'
import { Button } from '../Button.tsx'
import { SettingsChoiceRow } from '../SettingsChoiceRow.tsx'
import { SettingsGroup } from '../SettingsGroup.tsx'
import { SettingsNavRow } from '../SettingsNavRow.tsx'
import { useT } from '../../lib/i18n/react.tsx'
import type { OpenSettingsPage } from '../../lib/capability/contributions.ts'
import type { ApiSettings } from '../../types.ts'
import type { AiHubPurposeRow } from '../../lib/llm/aiHubPurposes.ts'
import {
  sameSettingsModel, saveSettingsModel, type SettingsModel, type settingsModelOptions,
} from '../../lib/llm/aiSettingsModels.ts'
import { cloudPutLlmPreferences } from '../../lib/cloud/index.ts'
import { loadSettings } from '../../lib/settings.ts'
import { findProvider } from '../../lib/llm/aiProviders.ts'
import { requestSettingsNavigateConfirm } from '../../lib/firstRun/settingsNavigateConfirm.ts'

type Props = {
  row: AiHubPurposeRow
  title: string
  options: ReturnType<typeof settingsModelOptions>
  settings: ApiSettings
  onClose: () => void
  onNavigate: OpenSettingsPage
  onPersist: (next: ApiSettings) => void
}

export function DialogueModelPickerSheet({
  row, title, options, settings, onClose, onNavigate, onPersist,
}: Props) {
  const t = useT()
  const [pending, setPending] = useState<SettingsModel>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const heading = row.capability === 'text'
    ? t('settings.ai.dialogueModel.pickerTitle')
    : t('settings.ai.hub.chooseFor', { title })
  const cost = (model: SettingsModel) => {
    if (model.source === 'official') return t('settings.ai.hub.officialCost')
    if (model.source === 'ondevice') return t('settings.ai.hub.localCost')
    return t('settings.ai.hub.ownCost', { provider: model.providerName ?? '' })
  }
  const save = async (model: SettingsModel) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await saveSettingsModel(row.capability, model, {
        read: loadSettings, persist: onPersist, putOfficial: cloudPutLlmPreferences,
      })
      onClose()
    } catch {
      setError(t('settings.ai.hub.saveFailed'))
      setBusy(false)
    }
  }
  const select = async (model: SettingsModel) => {
    if (model.needsDownload) {
      if (!await requestSettingsNavigateConfirm(t, 'downloadOnDeviceModel')) return
      onClose()
      onNavigate('speech')
      return
    }
    if (sameSettingsModel(row, model)) {
      onClose()
      return
    }
    if (row.providerId !== model.providerId) {
      setError('')
      setPending(model)
      return
    }
    await save(model)
  }
  const close = () => { if (!busy) onClose() }
  const { models, setup, offerLogin } = options
  return (
    <HostModalBackdrop onDismiss={close} label="dialogue-model-picker" layer="ai-model-sheet">
      <div
        className={pending ? 'modal decision-surface' : 'modal dialogue-model-picker-modal'}
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        aria-busy={busy}
        onClick={(event) => event.stopPropagation()}
      >
        {pending ? (
          <>
            <h2>{t('settings.ai.hub.confirmTitle', { title })}</h2>
            <p className="modal-body">{pending.label} · {cost(pending)}</p>
            <div className="modal-actions">
              <Button autoFocus disabled={busy} onClick={close}>{t('settings.common.cancel')}</Button>
              <Button variant="primary" loading={busy} onClick={() => void save(pending)}>
                {t('chrome.common.confirm')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <header className="modal-header">
              <h2>{heading}</h2>
              <Button variant="ghost" size="sm" disabled={busy} onClick={close}>
                {t('settings.common.cancel')}
              </Button>
            </header>
            <div className="modal-body settings-stack dialogue-model-picker-body">
              {models.length > 0 ? (
                <SettingsGroup ariaLabel={heading}>
                  {models.map((model) => (
                    <SettingsChoiceRow
                      key={JSON.stringify([model.providerId, model.catalogProviderId, model.modelId])}
                      title={model.label}
                      preview={model.needsDownload ? t('settings.ai.dialogueModel.needDownload') : cost(model)}
                      selected={!model.needsDownload && sameSettingsModel(row, model)}
                      disabled={busy}
                      onClick={() => void select(model)}
                    />
                  ))}
                </SettingsGroup>
              ) : null}
              {offerLogin || setup.length ? (
                <SettingsGroup>
                  {offerLogin ? (
                    <SettingsNavRow
                      title={t('settings.ai.dialogueModel.setupOfficial')}
                      disabled={busy}
                      onClick={() => { onClose(); onNavigate('online-account') }}
                    />
                  ) : null}
                  {setup.map((providerId) => (
                    <SettingsNavRow
                      key={providerId}
                      title={t('settings.ai.dialogueModel.setupByok')}
                      preview={findProvider(settings.providers, providerId)?.name}
                      disabled={busy}
                      onClick={() => { onClose(); onNavigate('ai-provider', { providerId }) }}
                    />
                  ))}
                </SettingsGroup>
              ) : !models.length ? (
                <p role="status">{t('settings.ai.provider.unavailable')}</p>
              ) : null}
            </div>
          </>
        )}
        {error ? <p role="alert">{error}</p> : null}
      </div>
    </HostModalBackdrop>
  )
}
