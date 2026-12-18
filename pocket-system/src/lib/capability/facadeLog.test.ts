import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  appendFacadeLog,
  clearFacadeLog,
  facadeLogRuntimeKind,
  isSlotRouterError,
  readFacadeLog,
  recordFacadeRoutingFailure,
  resetFacadeLogForTests,
  FACADE_LOG_CAP,
} from './facadeLog.ts'
import {
  clearOnDeviceRuntimeJsLogs,
  snapshotOnDeviceRuntimeJsLogs,
} from '../ondevice/runtimeLog.ts'
import { listIssues } from '../diagnostics/issueJournal.ts'

afterEach(() => {
  resetFacadeLogForTests()
  clearOnDeviceRuntimeJsLogs()
})

describe('facade log', () => {
  it('appends and reads ring entries', () => {
    appendFacadeLog({
      scope: 'routing',
      slotId: 'llm.chat',
      message: 'chatCompletions wired=llm-local',
    })
    const rows = readFacadeLog()
    assert.equal(rows.length, 1)
    assert.equal(rows[0]!.slotId, 'llm.chat')
    assert.equal(rows[0]!.message, 'chatCompletions wired=llm-local')
  })

  it('caps the ring buffer', () => {
    for (let i = 0; i < FACADE_LOG_CAP + 50; i++) {
      appendFacadeLog({ scope: 'backend', message: `row ${i}` })
    }
    const rows = readFacadeLog()
    assert.equal(rows.length, FACADE_LOG_CAP)
    assert.equal(rows[0]!.message, `row ${50}`)
  })

  it('clears entries', () => {
    appendFacadeLog({ scope: 'invoke', message: 'x' })
    clearFacadeLog()
    assert.equal(readFacadeLog().length, 0)
  })

  it('maps slots and plugin ids to runtime log kinds', () => {
    assert.equal(facadeLogRuntimeKind({ slotId: 'llm.chat' }), 'llm')
    assert.equal(facadeLogRuntimeKind({ slotId: 'chat.reply' }), 'llm')
    assert.equal(facadeLogRuntimeKind({ slotId: 'speech.asr' }), 'asr')
    assert.equal(facadeLogRuntimeKind({ slotId: 'speech.tts' }), 'tts')
    assert.equal(facadeLogRuntimeKind({ pluginId: 'speech-tts-ondevice-xiaoya' }), 'tts')
    assert.equal(facadeLogRuntimeKind({ pluginId: 'speech-asr-ondevice-zh' }), 'asr')
    assert.equal(facadeLogRuntimeKind({ pluginId: 'llm-online' }), 'llm')
    assert.equal(facadeLogRuntimeKind({ pluginId: 'cloud-official' }), null)
    assert.equal(facadeLogRuntimeKind({ slotId: 'cloud.api' }), null)
  })

  it('mirrors AI/speech rows into the on-device runtime log', () => {
    appendFacadeLog({
      scope: 'invoke',
      slotId: 'speech.asr',
      pluginId: 'speech-asr',
      message: 'recognize ok 3ms',
    })
    const rows = snapshotOnDeviceRuntimeJsLogs()
    const hit = rows.find(
      (r) => r.kind === 'asr' && r.message.includes('facade invoke recognize ok'),
    )
    assert.ok(hit, 'expected mirrored asr row in runtime log')
  })

  it('does not mirror non-AI rows', () => {
    appendFacadeLog({
      scope: 'lifecycle',
      slotId: 'cloud.api',
      pluginId: 'cloud-official',
      message: 'applied',
    })
    const rows = snapshotOnDeviceRuntimeJsLogs()
    assert.ok(!rows.some((r) => r.message.includes('facade lifecycle applied')))
  })

  it('detects slot router errors', () => {
    assert.equal(isSlotRouterError(new Error('host slot unavailable: speech.asr')), true)
    assert.equal(
      isSlotRouterError(new Error('host slot llm.chat: wired provider "llm-online" is not ready (available: llm-local)')),
      true,
    )
    assert.equal(
      isSlotRouterError(new Error('host slot llm.chat: multiple providers (a, b) — pick one in settings')),
      true,
    )
    assert.equal(isSlotRouterError(new Error('chat failed: 401')), false)
  })

  it('records routing failures into the issue journal', async () => {
    await recordFacadeRoutingFailure({
      slotId: 'speech.asr',
      method: 'recognize',
      reason: 'unavailable',
    })
    const rows = listIssues({ kind: 'host' }).filter((r) => r.tags.includes('facade'))
    assert.ok(rows.length >= 1)
    assert.match(rows[0]!.message, /speech\.asr recognize unavailable/)
    assert.equal(rows[0]!.level, 'warning')
  })
})
