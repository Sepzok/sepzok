import { SpeechSettingsPanel } from './SpeechSettingsPanel.tsx'
import type { SettingsPageBodyProps } from '../../../src/lib/settings/settingsPageBody.ts'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'
import type { ToolSettingsPageContext } from '../../../src/lib/toolSettingsPageContext.ts'

function speechSection(
  page: SettingsPage,
): 'mic' | 'engine' | 'emotion-engine' {
  if (page === 'speech-mic') return 'mic'
  if (page === 'speech-engine') return 'engine'
  return 'emotion-engine'
}

export function renderSpeechSettingsBody({
  page,
  ctx,
}: SettingsPageBodyProps) {
  const tool = ctx as ToolSettingsPageContext
  return (
    <SpeechSettingsPanel
      section={speechSection(page)}
      speechItemId={tool.speechItemId}
      onNavigate={tool.openSettingsPage}
      onBack={tool.goBack}
      onMessage={tool.setMessage}
    />
  )
}