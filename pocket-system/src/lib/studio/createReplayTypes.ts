import type { PocketApp } from '../../types.ts'
import type { PromoReplayTotals, PromoTurnRecord } from './promoReplayCapture.ts'

export type CreateReplayEntry = 'empty-brief' | 'empty-idea' | 'remix'

export type CreateReplayToolPhase =
  | 'plan'
  | 'layout'
  | 'layoutIterate'
  | 'fill'
  | 'fillIterate'

export type CreateReplayTool = {
  name: string
  path?: string
  content?: string
  contents?: string
  arguments?: Record<string, unknown>
  /**
   * The model's arguments exactly as sent, when they were not valid JSON (a cut-off write).
   * Replayed byte for byte so the host rejects the call the way the recording did.
   */
  raw?: string
}

export type CreateReplayCompletion = {
  tools: CreateReplayTool[]
  content?: string
  /**
   * The finish reason as recorded. The host branches on `length` (it asks the model to continue),
   * so replay must send it. Absent on older fixtures, which replay as `tool_calls`.
   */
  finishReason?: 'tool_calls' | 'length' | 'stop'
}

export type CreateReplayPhase = {
  completions: CreateReplayCompletion[]
}

export type CreateReplayIdea = {
  title: string
  goal: string
}

export type CreateReplayBrainstormBoard = {
  parts: string[]
  mixes: Array<{ mix: string; idea: string }>
}

export type CreateReplayNoTools = {
  intent: Record<string, unknown>
  ideas: CreateReplayIdea[]
  brief: {
    recap: string
    followUps: unknown[]
    minutes: number
  }
  /** Theme spark board for `fetchBrainstormKeywords` / mix rewrite rounds. */
  brainstorm?: CreateReplayBrainstormBoard
}

export type CreateReplayFixture = {
  id: string
  entry: CreateReplayEntry
  brief: {
    prompt: string
    form: string
    surface: string
  }
  noTools: CreateReplayNoTools
  plan: CreateReplayPhase
  layout: CreateReplayPhase
  layoutIterate: CreateReplayPhase
  fill: CreateReplayPhase
  fillIterate: CreateReplayPhase
  remix?: { exampleId: string }
  /** Real DeepSeek run. Playback does not send this back to a model. */
  promo?: {
    edits: string[]
    turns: PromoTurnRecord[]
    totals: PromoReplayTotals
    upstream: string
    /**
     * The phone state the recording ran on: the light apps its list returned and the gateway
     * that let the model list them. Replay installs the same, or a replayed call finds nothing.
     */
    hostEnvironment?: {
      lightApps: Array<Pick<PocketApp, 'id' | 'name' | 'packageKey' | 'quickActions' | 'ports'>>
    }
  }
}

export type CreateReplayLoopLlmTurn = {
  content: string
  tool_calls: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
  finish_reason: string
}

export type InstallCreateReplayLabOpts = {
  dev?: boolean
  provideConnectionId?: string
}