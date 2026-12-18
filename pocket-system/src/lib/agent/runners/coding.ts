import { getLocale } from '../../i18n/runtime.ts'
import { getProjectRootLabel } from '../projectFs.ts'
import {
  getOfficialHarnessPack,
  localizeOfficialHarnessPack,
} from '../harnessPacks/index.ts'
import { OFFICIAL_HARNESS_IDS } from '../harnessPacks/types.ts'
import { runToolLoop } from '../kernel/runToolLoop.ts'
import type { StudioAgentRunInput } from './types.ts'

/** Standard project coding loop — no light-app preview/plan gates. */
export async function runCodingAgent(options: StudioAgentRunInput) {
  const raw =
    options.harnessPack ??
    getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.coding)!
  const pack = raw.official
    ? localizeOfficialHarnessPack(raw, getLocale())
    : raw
  const rootLabel = getProjectRootLabel()
  if (!rootLabel) {
    throw new Error('还没有选择项目文件夹')
  }
  return runToolLoop({
    settings: options.settings,
    userPrompt: options.userPrompt,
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
      workHint: () =>
        `在项目根「${rootLabel}」内搜索、改文件、跑命令。根外路径与命令会失败。`,
      workspaceTag: 'app',
      projectRootLabel: rootLabel,
      syncConstraintPack: false,
      includeGatewayTools: false,
      runEndCheck: false,
      allowHeavyProjects: false,
      emitHostTokens: false,
      emitTheme: false,
    },
  })
}
