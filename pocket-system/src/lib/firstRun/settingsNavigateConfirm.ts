import { requestHostConfirm } from '../hostDialog.ts'

/**
 * Before a feature silently dumps the user into Settings, explain why.
 * Use only when the tap target does not already look like “go to settings”.
 */
export type SettingsNavigateExplainKind =
  | 'createMissingAi'
  | 'downloadOnDeviceModel'

const COPY: Record<
  SettingsNavigateExplainKind,
  { title: string; body: string; confirm: string }
> = {
  createMissingAi: {
    title: 'studio.connectGate.title',
    body: 'studio.connectGate.body',
    confirm: 'studio.connectGate.confirm',
  },
  downloadOnDeviceModel: {
    title: 'chrome.settingsJump.downloadModel.title',
    body: 'chrome.settingsJump.downloadModel.body',
    confirm: 'chrome.settingsJump.downloadModel.confirm',
  },
}

export function requestSettingsNavigateConfirm(
  t: (key: string) => string,
  kind: SettingsNavigateExplainKind,
): Promise<boolean> {
  const keys = COPY[kind]
  return requestHostConfirm({
    title: t(keys.title),
    body: t(keys.body),
    confirmLabel: t(keys.confirm),
  })
}

/** Create flow: no usable AI yet. */
export function requestMissingAiNavigateConfirm(
  t: (key: string) => string,
): Promise<boolean> {
  return requestSettingsNavigateConfirm(t, 'createMissingAi')
}
