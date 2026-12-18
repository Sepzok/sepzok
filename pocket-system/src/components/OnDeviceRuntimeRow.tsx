import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroupItem } from './SettingsGroupItem'

export function OnDeviceRuntimeRow(props: {
  title: string
  detail: string
  stuck?: boolean
  busy?: boolean
  canLoad: boolean
  canUnload: boolean
  loadBusy?: boolean
  loadLabel: string
  loadingLabel: string
  unloadLabel: string
  stuckHint?: string
  onLoad: () => void
  onUnload: () => void
}) {
  return (
    <SettingsGroupItem>
      <div className="settings-status-block">
        <span className="settings-section-title">{props.title}</span>
        {props.detail ? (
          <span className="settings-section-preview">{props.detail}</span>
        ) : null}
        {props.stuck && props.stuckHint ? (
          <span className="settings-speech-error">{props.stuckHint}</span>
        ) : null}
      </div>
      {props.canUnload ? (
        <SettingsActionRow
          title={props.unloadLabel}
          disabled={props.loadBusy || props.busy}
          onClick={props.onUnload}
        />
      ) : (
        <SettingsActionRow
          title={props.loadBusy ? props.loadingLabel : props.loadLabel}
          disabled={!props.canLoad || props.loadBusy || props.stuck}
          onClick={props.onLoad}
        />
      )}
    </SettingsGroupItem>
  )
}
