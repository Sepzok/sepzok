/** MiniCPM family short-context switches. Other packs must ignore these. */

import { onDeviceMinicpmOutputCap } from '../llm/ondevice/catalog.ts'
import { dropOldestToolTurns, type BudgetMessage } from './contextBudget.ts'
import { isSuiteHarnessId, type StudioHarnessPack } from './harnessPacks/types.ts'
import type { AgentToolName } from './tools/types.ts'

export const MINICPM_SHORT_CTX_KEYS = [
  'fitBudgetToNctx',
  'capToolReceipts',
  'pairTrimHistory',
  'compactOnPressure',
  'discloseToolsByTurn',
] as const

export type MinicpmShortCtxKey = (typeof MINICPM_SHORT_CTX_KEYS)[number]

export type MinicpmShortCtxFlags = Record<MinicpmShortCtxKey, boolean>

export type MinicpmShortCtxLoop = Partial<MinicpmShortCtxFlags>

export const MINICPM_SHORT_CTX_ON: MinicpmShortCtxFlags = {
  fitBudgetToNctx: true,
  capToolReceipts: true,
  pairTrimHistory: true,
  compactOnPressure: true,
  discloseToolsByTurn: true,
}

export const MINICPM_NCTX_RESERVE_RATIO = 0.3
export const MINICPM_TOOL_RECEIPT_MAX_CHARS = 200
export const MINICPM_PRESSURE_RATIO = 0.75
export const MINICPM_CHAR_BUDGET_MIN = 400
export const MINICPM_CHAR_BUDGET_MAX = 8_000

export const MINICPM_DISCLOSE_EARLY: AgentToolName[] = [
  'read_file',
  'write_file',
  'set_meta',
  'check_preview',
]

export const MINICPM_DISCLOSE_AFTER_PREVIEW: AgentToolName[] = [
  ...MINICPM_DISCLOSE_EARLY,
  'ask_user',
  'finish',
]

export function isOfficialMinicpmPackId(id: string | undefined): boolean {
  return isSuiteHarnessId(id)
}

export function resolveMinicpmShortCtx(
  pack: Pick<StudioHarnessPack, 'id' | 'loop'> | null | undefined,
  overlay?: Partial<MinicpmShortCtxFlags> | null,
): MinicpmShortCtxFlags | null {
  if (!pack || !isSuiteHarnessId(pack.id)) return null
  const raw = pack.loop.shortCtx
  const base: MinicpmShortCtxFlags = {
    fitBudgetToNctx: raw?.fitBudgetToNctx !== false,
    capToolReceipts: raw?.capToolReceipts !== false,
    pairTrimHistory: raw?.pairTrimHistory !== false,
    compactOnPressure: raw?.compactOnPressure !== false,
    discloseToolsByTurn: raw?.discloseToolsByTurn !== false,
  }
  if (!overlay) return base
  return {
    fitBudgetToNctx:
      typeof overlay.fitBudgetToNctx === 'boolean'
        ? overlay.fitBudgetToNctx
        : base.fitBudgetToNctx,
    capToolReceipts:
      typeof overlay.capToolReceipts === 'boolean'
        ? overlay.capToolReceipts
        : base.capToolReceipts,
    pairTrimHistory:
      typeof overlay.pairTrimHistory === 'boolean'
        ? overlay.pairTrimHistory
        : base.pairTrimHistory,
    compactOnPressure:
      typeof overlay.compactOnPressure === 'boolean'
        ? overlay.compactOnPressure
        : base.compactOnPressure,
    discloseToolsByTurn:
      typeof overlay.discloseToolsByTurn === 'boolean'
        ? overlay.discloseToolsByTurn
        : base.discloseToolsByTurn,
  }
}

export function harnessPlusSwitchKeys(
  packId: string | undefined,
): MinicpmShortCtxKey[] {
  return isSuiteHarnessId(packId) ? [...MINICPM_SHORT_CTX_KEYS] : []
}

/** Char budget from n_ctx minus reserved output (30% or the gen cap). */
export function fitMinicpmCharBudget(nCtx: number): number {
  const ctx = Math.max(0, Math.floor(nCtx))
  const output = onDeviceMinicpmOutputCap(ctx)
  const reserve = Math.max(output, Math.ceil(ctx * MINICPM_NCTX_RESERVE_RATIO))
  const prompt = Math.max(256, ctx - reserve - 32)
  return Math.max(
    MINICPM_CHAR_BUDGET_MIN,
    Math.min(MINICPM_CHAR_BUDGET_MAX, prompt),
  )
}

export function minicpmPressureBudget(hard: number): number {
  return Math.max(1, Math.floor(hard * MINICPM_PRESSURE_RATIO))
}

export function capMinicpmToolReceipt(content: string): string {
  if (content.length <= MINICPM_TOOL_RECEIPT_MAX_CHARS) return content
  return `${content.slice(0, MINICPM_TOOL_RECEIPT_MAX_CHARS - 1)}…`
}

export function discloseMinicpmTools(previewReady: boolean): AgentToolName[] {
  return previewReady
    ? MINICPM_DISCLOSE_AFTER_PREVIEW
    : MINICPM_DISCLOSE_EARLY
}

export function isMinicpmDisclosedTool(
  name: string,
  previewReady: boolean,
): boolean {
  return discloseMinicpmTools(previewReady).includes(name as AgentToolName)
}

export function minicpmDiscloseToolsPrompt(names: string[]): string {
  const list = names.filter(Boolean).join('、')
  if (!list) return ''
  return `本轮只用：${list}。不要调用未列出的工具。`
}

export function minicpmDiscloseBlockedReceipt(name: string): string {
  return `本轮不能用 ${name}。先 write_file / check_preview。`
}

export function hasOpenWriteFile(messages: BudgetMessage[]): boolean {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role === 'tool') return false
    if (m.role === 'assistant' && m.tool_calls?.length) {
      return m.tool_calls.some((tc) => tc.function?.name === 'write_file')
    }
    break
  }
  return false
}

export function pairTrimMinicpmHistory(
  messages: BudgetMessage[],
  options: { hard: number; keepRecentTurns: number; atPressure: boolean },
): BudgetMessage[] {
  const budget = options.atPressure
    ? minicpmPressureBudget(options.hard)
    : options.hard
  return dropOldestToolTurns(messages, {
    keepRecentTurns: Math.max(1, options.keepRecentTurns),
    budget,
  })
}
