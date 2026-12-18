import { getOfficialHarnessPack, localizeOfficialHarnessPack } from '../harnessPacks/index.ts'
import { getLocale } from '../../i18n/runtime.ts'
import {
  isMinicpm2bPackId,
  isMinicpmFamilyPackId,
  OFFICIAL_HARNESS_IDS,
} from '../harnessPacks/types.ts'
import type { StudioHarnessPack } from '../harnessPacks/types.ts'
import { runToolLoop } from '../kernel/runToolLoop.ts'
import {
  isMinicpmOnDeviceModel,
  nCtxForDevice,
  shortContextOnDeviceModelId,
} from '../../llm/ondevice/catalog.ts'
import { loadOnDeviceLlmPrefs } from '../../llm/ondevice/prefs.ts'
import { readOnDeviceMemoryStatus } from '../../ondevice/memory.ts'
import { stripGuideConstraintTail } from '../../createGuide/guideConstraints.ts'
import { resolveMinicpmOnDeviceToolsPrompt } from '../prompts/minicpmAgent.ts'
import { resolveMinicpm2bOnDeviceToolsPrompt } from '../prompts/minicpm2bAgent.ts'
import { minicpm2bWorkHint, minicpmWorkHint } from './hints.ts'
import type { StudioAgentRunInput } from './types.ts'

export function isMinicpmHarnessPack(pack: StudioHarnessPack): boolean {
  return isMinicpmFamilyPackId(pack.id)
}

function minicpmModelId(): string {
  const prefs = loadOnDeviceLlmPrefs()
  if (isMinicpmOnDeviceModel(prefs.activeModelId)) return prefs.activeModelId
  const installed = prefs.installedModelIds.find((id) => isMinicpmOnDeviceModel(id))
  if (installed) return installed
  return shortContextOnDeviceModelId()
}

export async function runMinicpmAgent(options: StudioAgentRunInput) {
  const raw =
    options.harnessPack ?? getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.standalone)
  if (!raw || !isMinicpmHarnessPack(raw)) {
    throw new Error('独立网页只能用 MiniCPM 创作包')
  }
  const pack = localizeOfficialHarnessPack(raw, getLocale())
  const ramMb = readOnDeviceMemoryStatus()?.totalRamMb ?? 0
  const modelId = minicpmModelId()
  const nCtx = nCtxForDevice(ramMb, modelId)
  return runToolLoop({
    settings: options.settings,
    userPrompt: stripGuideConstraintTail(options.userPrompt),
    history: options.history,
    files: options.files,
    meta: options.meta,
    signal: options.signal,
    onEvent: options.onEvent,
    pullLiveAnswers: options.pullLiveAnswers,
    effortTier: options.effortTier,
    initialUsage: options.initialUsage,
    currentAppId: options.currentAppId,
    sessionId: options.sessionId,
    attachments: options.attachments,
    policy: {
      pack,
      systemPrompt: pack.systemPrompt,
      workHint: isMinicpm2bPackId(pack.id) ? minicpm2bWorkHint : minicpmWorkHint,
      workspaceTag: 'app',
      defaultContextCharBudget: 2_400,
      defaultHistoryRecent: 2,
      forceDisableThinking: false,
      syncConstraintPack: false,
      includeGatewayTools: false,
      runEndCheck: false,
      resolveOnDeviceToolsPrompt: () =>
        isMinicpm2bPackId(pack.id)
          ? resolveMinicpm2bOnDeviceToolsPrompt()
          : resolveMinicpmOnDeviceToolsPrompt(),
      omitOpenAiToolsOnDevice: true,
      liftTextToolCalls: !isMinicpm2bPackId(pack.id),
      retryNoToolTextOnce: !isMinicpm2bPackId(pack.id),
      onDeviceNCtx: nCtx,
      onDeviceRamKnown: ramMb > 0,
      minicpmOnDevice: true,
      allowHeavyProjects: false,
      emitHostTokens: false,
      emitTheme: true,
    },
  })
}
