import type { SettingsPageBodyProps } from '../../../src/lib/settings/settingsPageBody.ts'
import type { SettingsPage } from '../../../src/lib/settingsNav.ts'
import type { ToolSettingsPageContext } from '../../../src/lib/toolSettingsPageContext.ts'
import {
  HarnessSettingsPanel,
  type HarnessSettingsSection,
} from './HarnessSettingsPanel.tsx'

const HARNESS_PAGE_TO_SECTION: Partial<
  Record<SettingsPage, HarnessSettingsSection>
> = {
  harness: 'hub',
  'harness-rules': 'rules',
  'harness-sessions': 'sessions',
}

export function renderHarnessSettingsBody({ page, ctx }: SettingsPageBodyProps) {
  const tool = ctx as ToolSettingsPageContext
  const section = HARNESS_PAGE_TO_SECTION[page] ?? 'hub'
  return (
    <HarnessSettingsPanel
      section={section}
      onNavigate={
        section === 'hub'
          ? (next) =>
              tool.openSettingsPage(
                next === 'rules' ? 'harness-rules' : 'harness-sessions',
              )
          : undefined
      }
    />
  )
}