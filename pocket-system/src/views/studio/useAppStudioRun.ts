import { loadEffortPreference } from '../../lib/agent/effortTier.ts'
import { studioWriteTier } from '../../lib/llm/slotPrefs.ts'
import { ApiConfigError } from '../../lib/chatClient.ts'
import {
  resolveAppStudioRunSettings,
  StudioNeedLoginError,
} from '../../lib/studio/createOffline.ts'
import {
  createReplaySettings,
  isCreateReplayBoundTo,
} from '../../lib/studio/createReplay.ts'
import {
  useStudioAgentRun,
  type StudioAgentHost,
  type StudioAgentRun,
} from './useStudioAgentRun.ts'

export function useAppStudioRun(
  host: Omit<StudioAgentHost, 'surface' | 'resolveAgentSettings'>,
): StudioAgentRun {
  return useStudioAgentRun({
    ...host,
    surface: 'app',
    resolveAgentSettings: (settings) => {
      if (isCreateReplayBoundTo(host.app.id)) return createReplaySettings()
      const resolved = resolveAppStudioRunSettings(
        settings,
        studioWriteTier(loadEffortPreference()),
      )
      if (resolved.ok) return resolved.settings
      if (resolved.ok === false && resolved.reason === 'need-login') {
        throw new StudioNeedLoginError()
      }
      throw new ApiConfigError(host.tr('studio.error.apiKeyRequired'))
    },
  })
}
