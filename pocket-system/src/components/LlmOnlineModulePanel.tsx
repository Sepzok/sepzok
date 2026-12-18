import type { EnginePanelProps } from '../lib/capability/contributions.ts'
import { LLM_ONLINE_MODULE_ID } from '../lib/capability/modules/ids.ts'
import {
  getCapabilityModule,
  isCapabilityModuleEnabled,
} from '../lib/capability/modules/index.ts'
import { POCKET_OFFICIAL_PROVIDER_ID } from '../lib/llm/aiProviders.ts'
import { loadSettings } from '../lib/settings.ts'
import { AiProviderQuickTestButton } from './AiProviderQuickTestButton.tsx'
import { SettingsGroup } from './SettingsGroup.tsx'

export function LlmOnlineModulePanel({ onMessage, t }: EnginePanelProps) {
  const mod = getCapabilityModule(LLM_ONLINE_MODULE_ID)
  if (!mod || !isCapabilityModuleEnabled(mod)) {
    return null
  }
  return (
    <SettingsGroup title={t('settings.modules.test')}>
      <AiProviderQuickTestButton
        settings={loadSettings()}
        providerId={POCKET_OFFICIAL_PROVIDER_ID}
        onMessage={onMessage}
      />
    </SettingsGroup>
  )
}
