import { KeyboardSettingsSection } from '../../components/KeyboardSettingsSection.tsx'
import type { SettingsPageBodyProps } from './settingsPageBody.ts'
import type { ToolSettingsPageContext } from '../../views/settings/toolPages.tsx'

export function renderKeyboardSettingsBody({ ctx }: SettingsPageBodyProps) {
  const tool = ctx as ToolSettingsPageContext
  return (
    <KeyboardSettingsSection
      onOpenSpeech={() => tool.openSettingsPage('modules')}
    />
  )
}