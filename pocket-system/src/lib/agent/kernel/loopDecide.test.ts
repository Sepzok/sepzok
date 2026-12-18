import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  canNudgeFinish,
  decideAfterTools,
  decideNoToolCalls,
  decideSuiteChatAfterReply,
  deriveRetryNoToolTextOnce,
  deriveRunEndCheck,
  looksLikeUserQuestion,
  type AfterToolsInput,
  type LoopDecision,
  type NoToolCallsInput,
} from './loopDecide.ts'

const here = dirname(fileURLToPath(import.meta.url))
const casesPath = join(here, 'loopDecide.cases.json')
const androidPath = join(
  here,
  '../../../../apps/mobile-shell/android/app/src/test/resources/studio/loopDecide.cases.json',
)

type CaseFile = {
  format: string
  version: number
  cases: Array<{
    id: string
    fn: string
    input: Record<string, unknown>
    expectAction?: string
    expectEndReason?: string
    expectKind?: string
    expectHintContains?: string
    expectBool?: boolean
    forbidAction?: string
  }>
}

const doc = JSON.parse(readFileSync(casesPath, 'utf8')) as CaseFile

function runCase(row: CaseFile['cases'][number]): LoopDecision | boolean {
  if (row.fn === 'looksLikeUserQuestion') {
    return looksLikeUserQuestion(String(row.input.text ?? ''))
  }
  if (row.fn === 'canNudgeFinish') {
    return canNudgeFinish({
      mutated: row.input.mutated === true,
      workspaceTag: String(row.input.workspaceTag ?? ''),
      awaiting: row.input.awaiting === true,
      finished: row.input.finished === true,
    })
  }
  if (row.fn === 'deriveRetryNoToolTextOnce') {
    return deriveRetryNoToolTextOnce({
      packId: String(row.input.packId ?? ''),
      workspace: String(row.input.workspace ?? ''),
      domain: String(row.input.domain ?? ''),
    })
  }
  if (row.fn === 'deriveRunEndCheck') {
    return deriveRunEndCheck({
      packId: String(row.input.packId ?? ''),
      workspace: String(row.input.workspace ?? ''),
      domain: String(row.input.domain ?? ''),
    })
  }
  if (row.fn === 'decideAfterTools') {
    return decideAfterTools(row.input as AfterToolsInput)
  }
  if (row.fn === 'decideSuiteChatAfterReply') {
    return decideSuiteChatAfterReply({
      locale: row.input.locale === 'en' ? 'en' : 'zh-CN',
      salvaged: row.input.salvaged === true,
      emptyStarter: row.input.emptyStarter === true,
      truncated: row.input.truncated === true,
      lengthContinues: Number(row.input.lengthContinues ?? 0),
    }) as LoopDecision
  }
  const input = { ...row.input } as NoToolCallsInput
  if (typeof input.finishReady !== 'boolean') {
    input.finishReady = input.previewOk === true
  }
  return decideNoToolCalls(input)
}

describe('loopDecide shared cases', () => {
  it('keeps Android test copy in lockstep', () => {
    const web = readFileSync(casesPath, 'utf8')
    const android = readFileSync(androidPath, 'utf8')
    assert.equal(android, web)
  })

  for (const row of doc.cases) {
    it(row.id, () => {
      const got = runCase(row)
      if (typeof row.expectBool === 'boolean') {
        assert.equal(got, row.expectBool)
        return
      }
      assert.equal(typeof got, 'object')
      const decision = got as LoopDecision
      if (row.forbidAction) {
        assert.notEqual(decision.action, row.forbidAction)
      }
      if (row.expectAction) {
        assert.equal(decision.action, row.expectAction)
      }
      if (row.expectEndReason && decision.action === 'done') {
        assert.equal(decision.endReason, row.expectEndReason)
      }
      if (row.expectKind && decision.action === 'error') {
        assert.equal(decision.kind, row.expectKind)
      }
      if (row.expectHintContains) {
        assert.ok(
          decision.action === 'nudge_finish' ||
            decision.action === 'force_finish' ||
            decision.action === 'page_retry',
          `hint on ${decision.action}`,
        )
        if (
          decision.action === 'nudge_finish' ||
          decision.action === 'force_finish' ||
          decision.action === 'page_retry'
        ) {
          assert.match(decision.hint, new RegExp(row.expectHintContains))
        }
      }
    })
  }
})
