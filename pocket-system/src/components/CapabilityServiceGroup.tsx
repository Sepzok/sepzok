import { speechOffChoiceShown } from '../lib/capability/modules/enableVisibility.ts'
import { useCallback, useState } from 'react'
import type { CapabilityModule, CapabilityModuleSlot } from '../lib/capability/modules/index.ts'
import { effectiveAiTransport } from '../lib/cloud/preferOfficialCloud.ts'
import { useT } from '../lib/i18n/react'
import { loadSettings } from '../lib/settings.ts'
import { AiSettingsRow } from './ai-settings/AiSettingsRow'
import { Button } from './Button'
import { HostModalBackdrop } from './HostModalBackdrop'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsChoiceRow } from './SettingsChoiceRow'
import { SettingsGroup } from './SettingsGroup'

export interface ServiceOption {
  mod: CapabilityModule
  selectable: boolean
  enabled: boolean
  status: string
  retryLoad?: () => void
  packAction?: { label: string; danger?: boolean; run: () => void }
}

interface Props {
  slots: CapabilityModuleSlot[]
  options: ServiceOption[]
  error: string
  confirming: boolean
  clearError?: () => void
  onOpen: (mod: CapabilityModule) => void
  onEnable: (mod: CapabilityModule, enabled: boolean) => boolean
}

export function CapabilityServiceGroup({ slots, options, error, confirming, clearError, onOpen, onEnable }: Props) {
  const t = useT()
  const [picker, setPicker] = useState<CapabilityModuleSlot>()
  const close = () => setPicker(undefined)
  // New plugins append below the fold without lifting the sheet under a finger.
  const keepSheetHeight = useCallback((body: HTMLDivElement | null) => {
    if (body) body.style.height = `${body.offsetHeight}px`
  }, [])
  const groups = slots.map((slot) => {
    const rows = options.filter(({ mod }) => mod.slot === slot)
    const active = rows.find((row) => row.enabled)
    const title = t(`settings.modules.group.${slot}`)
    const value = active ? t(active.mod.titleKey)
      : slot === 'llm' && effectiveAiTransport(loadSettings()) === 'byok'
        ? t('settings.ai.channel.byok')
        : t('settings.modules.inactive')
    return { slot, rows, active, title, value, status: active?.status || '' }
  }).filter(({ rows }) => rows.length)
  const current = groups.find(({ slot }) => slot === picker)
  if (!groups.length) return null
  return (
    <>
      <SettingsGroup title={t('settings.modules.current')}>
        {groups.map(({ slot, title, value, status }) => (
          <AiSettingsRow
            key={slot}
            icon={slot === 'asr' ? 'mic' : slot === 'tts' ? 'speech_synthesis' : 'text'}
            title={title}
            value={value}
            source={status}
            testId={`service-${slot}`}
            onClick={() => {
              clearError?.()
              setPicker(slot)
            }}
          />
        ))}
      </SettingsGroup>
      {current && !confirming ? (
        <HostModalBackdrop onDismiss={close} label="service-picker" layer="ai-model-sheet">
          <div className="modal dialogue-model-picker-modal" role="dialog" aria-modal="true"
            aria-label={current.title} onClick={(event) => event.stopPropagation()}>
            <header className="modal-header">
              <h2>{current.title}</h2>
              <Button variant="ghost" size="sm" onClick={close}>{t('settings.common.cancel')}</Button>
            </header>
            <div ref={keepSheetHeight} className="modal-body settings-stack dialogue-model-picker-body">
              <div role="radiogroup" aria-label={current.title}>
                <SettingsGroup>
                  {speechOffChoiceShown(current.slot) ? (
                    <SettingsChoiceRow
                      title={t('settings.modules.off')}
                      selected={!current.active}
                      disabled={Boolean(current.active && !current.active.selectable)}
                      onClick={() => {
                        if (!current.active || onEnable(current.active.mod, false)) close()
                      }}
                    />
                  ) : null}
                  {current.rows.map(({ mod, enabled, selectable, status, packAction, retryLoad }) => {
                    const title = t(mod.titleKey)
                    return (
                      <div key={mod.id} className={enabled ? 'service-option is-selected' : 'service-option'}>
                        {retryLoad ? (
                          <SettingsActionRow title={title} preview={t('settings.modules.retryLoad')} onClick={retryLoad} />
                        ) : (
                          <SettingsChoiceRow
                            title={title}
                            preview={status}
                            selected={enabled}
                            disabled={!selectable}
                            onClick={() => {
                              if (enabled || onEnable(mod, true)) close()
                            }}
                          />
                        )}
                        {packAction ? (
                          <button type="button" onClick={packAction.run}
                            aria-label={`${packAction.label} ${title}`}
                            className={`capability-module-install${packAction.danger ? ' is-danger' : ''}`}>
                            {packAction.label}
                          </button>
                        ) : null}
                        <button type="button" className="capability-module-open"
                          aria-label={t('settings.modules.details', { title })}
                          onClick={() => { close(); onOpen(mod) }}>
                          <span className="settings-section-chevron settings-nav-chevron" aria-hidden="true" />
                        </button>
                      </div>
                    )
                  })}
                </SettingsGroup>
              </div>
              {current.slot === 'llm' && current.active?.selectable ? (
                <Button variant="ghost" onClick={() => {
                  if (current.active && onEnable(current.active.mod, false)) close()
                }}>{t('settings.modules.disableModel')}</Button>
              ) : null}
            </div>
            {error ? <p className="settings-error" role="alert">{error}</p> : null}
          </div>
        </HostModalBackdrop>
      ) : null}
    </>
  )
}
