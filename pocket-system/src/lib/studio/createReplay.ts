import { setPreviewCheckRunner } from '../agent/previewCheck.ts'
import { setAppTestRunner } from '../agent/appTestRunner.ts'
import type { AgentRunResult } from '../agent/kernel/types.ts'
import {
  applyCreatePlanUpdate,
  createPlanPatchFromToolArgs,
  hasUsableCreatePlan,
  markCreatePlanConfirmed,
  type CreatePlan,
  type CreatePlanToolArgs,
} from './createPlan.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import { hydrateCreatePlanFromFiles } from './planSync.ts'
import {
  CREATE_FILL_ITERATE_INSTRUCTION_ZH,
  formatCreateNotesFollowUp,
  wrapCreateFillIterateAgentPrompt,
} from './createNoteQueue.ts'
import { withCreatePrefsBlock } from './createPrefs.ts'
import type { AppFileMap } from '../../types'
import type { StudioHarnessPack } from '../agent/harnessPacks/types.ts'
import type {
  CreateReplayFixture,
  CreateReplayToolPhase,
} from './createReplayTypes.ts'
import { pickCreateReplayToolPhase } from './createReplayPhases.ts'
import {
  REPLAY_APP_TEST_RUNNER,
  createReplaySettings,
  installCreateReplayLlm,
} from './createReplayCassette.ts'

export type {
  CreateReplayBrainstormBoard,
  CreateReplayCompletion,
  CreateReplayEntry,
  CreateReplayFixture,
  CreateReplayIdea,
  CreateReplayLoopLlmTurn,
  CreateReplayNoTools,
  CreateReplayPhase,
  CreateReplayTool,
  CreateReplayToolPhase,
  InstallCreateReplayLabOpts,
} from './createReplayTypes.ts'

export {
  buildCreateReplayLoopDocument,
  completionToOpenAi,
  phaseToLoopLlmTurns,
  starterFilesForReplay,
} from './createReplayLoopDoc.ts'

/**
 * Create-session replay cassette (client-scoped VCR).
 * Binds scripted completions for Studio create/remix only — not host llm.chat transport.
 * DEV query. Installs a scripted OpenAI-shaped LLM; loops and chrome stay real.
 */
export {
  ACTION_PROVIDE_CONNECTION_PLACEHOLDER,
  CREATE_REPLAY_PLUGIN_ID,
  CREATE_REPLAY_QUERY,
  fixtureNeedsProvideConnection,
  listCreateReplayIds,
  loadCreateReplayFixture,
  loadPromoReplayFixture,
  readCreateReplayQuery,
  withActionInvokeProvideConnection,
} from './createReplayFixtureRegistry.ts'

export {
  armCreateReplayLabScopeForTests,
  assertProductRemixReplayReady,
  applyNativeProductRemix,
  createReplayLabAllowed,
  createReplayRemainingTurns,
  createReplaySettings,
  ensureProductRemixReplayForApp,
  installCreateReplayLab,
  installCreateReplayLlm,
  installProductRemixReplayForApp,
  isPromoRemixEligibleForContinue,
  isProductRemixReplayInstalled,
  nativeCreateReplayLabAllowed,
  reconcileCreateReplayForStudioOpen,
  startCreateReplayFromQuery,
  takePromoRemixContinue,
  uninstallCreateReplay,
  uninstallLingeringProductCassetteUnlessApp,
} from './createReplayCassette.ts'

export {
  bindCreateReplayApp,
  clearCreateReplayBind,
  createReplayBoundAppId,
  createReplayChatFacade,
  isCreateReplayActive,
  isCreateReplayBoundTo,
} from './replayChatRegistry.ts'

export {
  assertBuildPhase,
  assertLayoutPhase,
  assertLayoutIteratePhase,
  assertFillPhase,
  assertFillIteratePhase,
  replayUserIntent,
  isCreateReplayAutofixUserPrompt,
  pickCreateReplayToolPhase,
} from './createReplayPhases.ts'

const FILL_ITERATE_INSTRUCTION = CREATE_FILL_ITERATE_INSTRUCTION_ZH

export function agentPromptForReplay(fixture: CreateReplayFixture): string {
  return withCreatePrefsBlock(fixture.brief.prompt, 'utility', {
    form: fixture.brief.form,
    surface: fixture.brief.surface,
  })
}

/**
 * The prompt the product sends for a recorded follow-up edit. A note that lands in the plan
 * phase goes through the fill-iterate wrapper. The recorder and the replay test both use this,
 * so a recorded edit is filed under the same phase it is replayed in.
 */
export function promoEditPromptForReplay(edit: string, locale: 'zh-CN' | 'en'): string {
  return pickCreateReplayToolPhase(edit) === 'plan'
    ? wrapCreateFillIterateAgentPrompt(edit, locale)
    : edit
}

export function toolPhaseUserPrompt(
  fixture: CreateReplayFixture,
  phase: CreateReplayToolPhase,
): string {
  if (phase === 'plan') return agentPromptForReplay(fixture)
  if (phase === 'layout') return '按这份计划开始做'
  if (phase === 'layoutIterate') {
    return (
      formatCreateNotesFollowUp([
        { text: '标题大一点', at: 0 },
      ]) || '请按这些意见改：\n标题大一点'
    )
  }
  if (phase === 'fill') return agentPromptForReplay(fixture)
  return `${FILL_ITERATE_INSTRUCTION}，不要当作全新需求。合计大一点。`
}

export function fixturePlanToolArgs(
  fixture: CreateReplayFixture,
): CreatePlanToolArgs | null {
  const tools = fixture.plan?.completions.flatMap((row) => row.tools) ?? []
  const row = tools.find((tool) => tool.name === 'update_create_plan')
  const args = row?.arguments
  if (!args || typeof args !== 'object') return null
  return args as CreatePlanToolArgs
}

/** Layout/fill replay continues the same send after the plan queue. */
export function replayCreatePlanForPhase(
  fixture: CreateReplayFixture,
  phase: CreateReplayToolPhase,
  files: AppFileMap,
): CreatePlan | undefined {
  const fromFiles = hydrateCreatePlanFromFiles(files)
  if (phase === 'plan') return fromFiles
  let plan = fromFiles
  if (!hasUsableCreatePlan(plan)) {
    const args = fixturePlanToolArgs(fixture)
    if (args) {
      plan = applyCreatePlanUpdate(plan ?? null, createPlanPatchFromToolArgs(args))
    }
  }
  if (!hasUsableCreatePlan(plan) || !plan) return plan
  return markCreatePlanConfirmed(plan)
}

export async function runCreateReplayPhase(opts: {
  fixture: CreateReplayFixture
  phase: CreateReplayToolPhase
  files: AppFileMap
  userPrompt?: string
  harnessPack?: StudioHarnessPack
}): Promise<AgentRunResult> {
  const uninstall = installCreateReplayLlm(opts.fixture, { forcePhase: opts.phase })
  setPreviewCheckRunner(async ({ waitMs }) => ({
    ok: true,
    waitMs,
    errors: [],
    consoles: [],
  }))
  setAppTestRunner(REPLAY_APP_TEST_RUNNER)
  const createPlan = replayCreatePlanForPhase(opts.fixture, opts.phase, opts.files)
  try {
    const { runAppAgent } = await import('../agent/runners/app.ts')
    return await runAppAgent({
      settings: createReplaySettings(),
      userPrompt:
        opts.userPrompt ?? toolPhaseUserPrompt(opts.fixture, opts.phase),
      history: [],
      files: opts.files,
      meta: {
        name: createPlan?.name || '新应用',
        description: createPlan?.description || '',
        entry: 'index.html',
        createPlan,
        icon: createPlan?.icon ?? undefined,
      },
      harnessPack: opts.harnessPack,
    })
  } finally {
    setPreviewCheckRunner(null)
    uninstall()
  }
}

export function assertEmptyStarter(files: AppFileMap): void {
  if (!isEmptyStarterApp(files)) {
    throw new Error('replay must start from an empty starter')
  }
}
