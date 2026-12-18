import { readCreateReplaySource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  buildCreateReplayLoopDocument,
  CREATE_REPLAY_PLUGIN_ID,
  CREATE_REPLAY_QUERY,
  loadCreateReplayFixture,
  phaseToLoopLlmTurns,
} from './createReplay.ts'

const here = dirname(fileURLToPath(import.meta.url))
const loopPath = join(here, 'fixtures', 'create-expense-loop.json')
const androidPath = join(
  here,
  '../../../apps/mobile-shell/android/app/src/test/resources/studio/create-expense-loop.json',
)

describe('create replay shared tool queue', () => {
  it('keeps ScriptedLlm JSON in lockstep with expense-v1 phases', () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    const doc = buildCreateReplayLoopDocument(fixture, 'create-replay-loop-test')
    const disk = JSON.parse(readFileSync(loopPath, 'utf8'))
    assert.deepEqual(disk.phases.plan.llm, phaseToLoopLlmTurns(fixture.plan))
    assert.deepEqual(disk.phases.layout.llm, phaseToLoopLlmTurns(fixture.layout))
    assert.deepEqual(disk.phases.layoutIterate.llm, phaseToLoopLlmTurns(fixture.layoutIterate))
    assert.deepEqual(disk.phases.fill.llm, phaseToLoopLlmTurns(fixture.fill))
    assert.deepEqual(disk.phases.fillIterate.llm, phaseToLoopLlmTurns(fixture.fillIterate))
    assert.deepEqual(disk.phases, doc.phases)
    assert.deepEqual(disk.noTools, doc.noTools)
    assert.equal(disk.noTools.ideas[0]?.title, '记花销')
    assert.deepEqual(
      JSON.parse(readFileSync(androidPath, 'utf8')).phases,
      disk.phases,
    )
    assert.deepEqual(
      JSON.parse(readFileSync(androidPath, 'utf8')).noTools,
      disk.noTools,
    )
  })

  it('locks read_file and write_file dirty targets instead of chat copy', () => {
    const fixture = loadCreateReplayFixture('expense-v1')
    const plan = phaseToLoopLlmTurns(fixture.plan)
    assert.ok(
      plan.some((row) =>
        row.tool_calls.some((c) => c.function.name === 'update_create_plan'),
      ),
    )
    assert.ok(
      plan.every((row) =>
        row.tool_calls.every(
          (c) => c.function.name !== 'write_file' && c.function.name !== 'finish',
        ),
      ),
    )
    const layout = phaseToLoopLlmTurns(fixture.layout)
    const names = layout.flatMap((row) => row.tool_calls.map((c) => c.function.name))
    assert.ok(names.includes('read_file'))
    assert.ok(names.includes('write_file'))
    assert.equal(names.includes('set_icon'), false)
    assert.ok(
      layout.some((row) =>
        row.tool_calls.some(
          (c) =>
            c.function.name === 'write_file' &&
            /"path":"index.html"/.test(c.function.arguments),
        ),
      ),
    )
    const iterate = phaseToLoopLlmTurns(fixture.layoutIterate)
    assert.ok(
      iterate.every((row) =>
        row.tool_calls.every(
          (c) =>
            c.function.name !== 'write_file' ||
            !/localStorage/.test(c.function.arguments),
        ),
      ),
    )
  })

  it('does not treat an event log as create replay', () => {
    const replay = readCreateReplaySource()
    assert.match(replay, new RegExp(CREATE_REPLAY_QUERY))
    assert.match(replay, new RegExp(CREATE_REPLAY_PLUGIN_ID))
    assert.match(replay, /ScriptedLlm|phaseToLoopLlmTurns|dirtyPaths/)
    assert.doesNotMatch(replay, /Does not drive Android/)
    assert.doesNotMatch(replay, /native-official-counter/)
  })
})
