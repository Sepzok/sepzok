import type { ReactNode } from 'react'
import { moduleEnableSwitchShown } from '../lib/capability/modules/enableVisibility.ts'

interface Props {
  title: ReactNode
  status?: ReactNode
  installed: boolean
  enabled: boolean
  showInstall: boolean
  showEnable?: boolean
  downloading?: boolean
  onOpen: () => void
  onInstall: () => void
  onUninstall?: () => void
  onCancelDownload?: () => void
  onEnableChange?: (enabled: boolean) => void
  installLabel: string
  uninstallLabel?: string
  cancelLabel?: string
  enableLabel: string
}

export function CapabilityModuleRow({
  title,
  status,
  installed,
  enabled,
  showInstall,
  showEnable = true,
  downloading = false,
  onOpen,
  onInstall,
  onUninstall,
  onCancelDownload,
  onEnableChange,
  installLabel,
  uninstallLabel,
  cancelLabel,
  enableLabel,
}: Props) {
  const canEnable = moduleEnableSwitchShown({ showEnable, showInstall, installed, downloading })
  const showInstallAction = showInstall && !installed && !downloading
  const showCancelAction = showInstall && downloading
  const showUninstallAction = showInstall && installed && !downloading
  return (
    <div className="capability-module-row">
      <button type="button" className="capability-module-row-main" onClick={onOpen}>
        <span className="capability-module-row-title">{title}</span>
      </button>
      <div className="capability-module-row-trailing">
        {status ? <span className="capability-module-row-status">{status}</span> : null}
        {showInstallAction ? (
          <button type="button" className="capability-module-install" onClick={onInstall}>
            {installLabel}
          </button>
        ) : null}
        {showCancelAction && onCancelDownload ? (
          <button type="button" className="capability-module-install" onClick={onCancelDownload}>
            {cancelLabel}
          </button>
        ) : null}
        {canEnable ? (
          <button
            type="button"
            className={`capability-module-choice${enabled ? ' is-selected' : ''}`}
            role="switch"
            aria-checked={enabled}
            aria-label={enableLabel}
            onClick={() => onEnableChange?.(!enabled)}
          >
            <span className="capability-module-choice-label">{enableLabel}</span>
            {enabled ? (
              <span className="settings-nav-check" aria-hidden="true">
                ✓
              </span>
            ) : (
              <span className="capability-module-choice-mark" aria-hidden="true" />
            )}
          </button>
        ) : null}
        {showUninstallAction && onUninstall ? (
          <button
            type="button"
            className="capability-module-install is-danger"
            onClick={onUninstall}
          >
            {uninstallLabel}
          </button>
        ) : null}
        <button
          type="button"
          className="capability-module-open"
          onClick={onOpen}
          tabIndex={-1}
          aria-hidden="true"
        >
          <span className="settings-section-chevron settings-nav-chevron" />
        </button>
      </div>
    </div>
  )
}
