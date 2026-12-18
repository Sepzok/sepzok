import { getLocale } from '../../i18n/runtime.ts'
import { attachPlatformExamplePrompts } from '../platform-examples/attach.ts'
import { withHeavyProjectsAddendum } from '../prompts/heavyProjectsAddendum.ts'
import { stripGuideConstraintTail } from '../../createGuide/guideConstraints.ts'
import {
  loadAllowHeavyProjects,
  primeHeavyProjectAssetsIfNeeded,
  resolveAllowHeavyProjects,
} from '../../studio/heavyProjects.ts'
import { localizeOfficialHarnessPack, officialPackForStudioMode } from '../harnessPacks/index.ts'
import { createReplayAgentChatCompletions } from '../../studio/createSessionCompletions.ts'
import { appWorkHint } from './hints.ts'
import type { StudioAgentRunInput } from './types.ts'

export async function runAppAgent(options: StudioAgentRunInput) {
  const raw = options.harnessPack ?? officialPackForStudioMode('app', getLocale())
  const pack = raw.official
    ? localizeOfficialHarnessPack(raw, getLocale())
    : raw
  const optedIn = loadAllowHeavyProjects()
  const allowHeavy = resolveAllowHeavyProjects({
    optedIn,
    userPrompt: stripGuideConstraintTail(options.userPrompt),
    history: options.history,
    files: options.files,
  })
  primeHeavyProjectAssetsIfNeeded(allowHeavy, optedIn)
  const locale = getLocale()
  const attached = await attachPlatformExamplePrompts({
    systemPrompt: withHeavyProjectsAddendum(
      pack.systemPrompt,
      allowHeavy,
      locale,
    ),
    userPrompt: options.userPrompt,
    meta: options.meta,
    locale,
    history: options.history,
    allowHeavy,
  })
  const replayChat = createReplayAgentChatCompletions(options.currentAppId)
  const { runToolLoop } = await import('../kernel/runToolLoop.ts')
  return runToolLoop({
    settings: options.settings,
    ...(replayChat ? { chatCompletions: replayChat } : {}),
    userPrompt: attached.userPrompt,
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
      systemPrompt: attached.systemPrompt,
      workHint: appWorkHint,
      workspaceTag: 'app',
      syncConstraintPack: true,
      includeGatewayTools: false,
      runEndCheck: true,
      endCheckContinueHint:
        '任务尚未完成。写过文件后请 check_preview；做成一条就勾完成，做不到勾跳过并写 skipReason。todo/doing 未关不能 finish。需用户选择时用 ask_user。',
      allowHeavyProjects: allowHeavy,
      emitHostTokens: false,
      emitTheme: true,
    },
  })
}
