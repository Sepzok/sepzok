import { createEmptyApp } from '../db.ts'
import type { AppFileMap } from '../../types'
import type {
  CreateReplayCompletion,
  CreateReplayFixture,
  CreateReplayLoopLlmTurn,
  CreateReplayNoTools,
  CreateReplayPhase,
  CreateReplayTool,
  CreateReplayToolPhase,
} from './createReplayTypes.ts'
import { sanitizePlanPhaseForEmptyStarter } from './createReplayPhases.ts'

export function starterFilesForReplay(): AppFileMap {
  return { ...createEmptyApp('新应用').files }
}

function toolArguments(tool: CreateReplayTool): string {
  if (tool.raw !== undefined) return tool.raw
  if (tool.name === 'write_file') {
    const base =
      tool.arguments && typeof tool.arguments === 'object'
        ? { ...tool.arguments }
        : {}
    if (tool.path !== undefined && !('path' in base)) base.path = tool.path
    if (!('contents' in base) && !('content' in base)) {
      base.contents = tool.contents ?? tool.content ?? ''
    }
    return JSON.stringify(base)
  }
  return JSON.stringify(tool.arguments ?? {})
}

export function completionToOpenAi(completion: CreateReplayCompletion, seq: number) {
  return {
    id: `create-replay-${seq}`,
    choices: [
      {
        finish_reason: completion.finishReason ?? ('tool_calls' as const),
        message: {
          role: 'assistant' as const,
          content: completion.content ?? '',
          tool_calls: completion.tools.map((tool, index) => ({
            id: `call_${seq}_${index}`,
            type: 'function' as const,
            function: {
              name: tool.name,
              arguments: toolArguments(tool),
            },
          })),
        },
      },
    ],
    usage: { prompt_tokens: 8, completion_tokens: 8, total_tokens: 16 },
  }
}

export function phaseToLoopLlmTurns(
  phase: CreateReplayPhase,
): CreateReplayLoopLlmTurn[] {
  return phase.completions.map((completion, index) => {
    const payload = completionToOpenAi(completion, index + 1)
    const choice = payload.choices[0]
    const message = choice?.message
    return {
      content: message?.content ?? '',
      tool_calls: message?.tool_calls ?? [],
      finish_reason: choice?.finish_reason ?? 'tool_calls',
    }
  })
}

export function buildCreateReplayLoopDocument(
  fixture: CreateReplayFixture,
  appId: string,
): {
  format: string
  version: number
  appId: string
  systemPrompt: string
  tools: string[]
  starterFiles: AppFileMap
  phases: Record<CreateReplayToolPhase, { llm: CreateReplayLoopLlmTurn[] }>
  noTools: CreateReplayNoTools
} {
  const boundAppId = String(appId || '').trim()
  if (!boundAppId) {
    throw new Error('create-replay: loop document requires appId')
  }
  return {
    format: 'sepzap-studio-loop-fixture',
    version: 1,
    appId: boundAppId,
    systemPrompt: 'You are a Studio helper. Use tools when editing files.',
    tools: [
      'read_file',
      'write_file',
      'edit_file',
      'list_files',
      'grep_file',
      'update_create_plan',
      'set_meta',
      'set_icon',
      'check_preview',
      'run_tests',
      'ask_user',
      'finish',
    ],
    starterFiles: starterFilesForReplay(),
    phases: {
      plan: {
        llm: phaseToLoopLlmTurns(
          sanitizePlanPhaseForEmptyStarter(fixture.plan, starterFilesForReplay()),
        ),
      },
      layout: { llm: phaseToLoopLlmTurns(fixture.layout) },
      layoutIterate: { llm: phaseToLoopLlmTurns(fixture.layoutIterate) },
      fill: { llm: phaseToLoopLlmTurns(fixture.fill) },
      fillIterate: { llm: phaseToLoopLlmTurns(fixture.fillIterate) },
    },
    noTools: fixture.noTools,
  }
}
