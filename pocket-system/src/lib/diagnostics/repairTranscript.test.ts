import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import type { ChatMessage, PocketApp } from '../../types.ts'
import { historyToLlm, historyToNativeRows } from '../agent/history.ts'
import { findLastUserTaskPrompt } from '../agent/continueResume.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { isLiveStudioApp, setLiveStudioAppId } from '../studioPersist.ts'
import {
  appendRepairMessages,
  buildRepairInstalledMessages,
  buildRepairSentMessages,
  buildRepairThreadMessages,
  hasRepairDetail,
  isRepairTranscriptMessage,
  persistRepairTranscriptToApp,
  repairSentDetail,
  summarizeRepairFileChanges,
} from './repairTranscript.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

function app(partial: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'app_repair',
    name: '试一试',
    description: '',
    files: { 'index.html': '<p>old</p>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('repairTranscript', () => {
  it('builds sent turns as chat that history feeds and continue skips', () => {
    const messages = buildRepairSentMessages({
      message: '保存后预览空白',
      imageCount: 1,
      cloudId: 'diag_abc',
    })
    assert.equal(messages.length, 2)
    assert.equal(messages[0]?.role, 'user')
    assert.equal(messages[0]?.kind, 'chat')
    assert.match(messages[0]?.content || '', /送修：保存后预览空白/)
    assert.equal(messages[0]?.detail, repairSentDetail('diag_abc'))
    assert.equal(isRepairTranscriptMessage(messages[0]!), true)
    assert.doesNotMatch(messages[0]?.content || '', /data:image/)
    assert.match(messages[1]?.content || '', /已送修，附图 1 张/)

    const prior: ChatMessage = {
      id: 'u1',
      role: 'user',
      content: '做一个记账',
      createdAt: 1,
      kind: 'chat',
    }
    const history = historyToLlm([prior, ...messages]).map((m) =>
      String(m.content),
    )
    assert.ok(history.includes('做一个记账'))
    assert.ok(history.some((line) => line.includes('保存后预览空白')))
    assert.ok(history.some((line) => line.includes('已送修，附图 1 张')))

    const native = historyToNativeRows([prior, ...messages])
    assert.ok(native.some((row) => row.content.includes('保存后预览空白')))

    assert.equal(
      findLastUserTaskPrompt([prior, ...messages]),
      '做一个记账',
    )
  })

  it('does not treat a lone repair send as the current Studio task', () => {
    const messages = buildRepairSentMessages({
      message: '点保存白屏',
      cloudId: 'diag_only',
    })
    assert.equal(findLastUserTaskPrompt(messages), '')
    assert.equal(
      messages.some((m) => m.kind === 'status'),
      false,
    )
  })

  it('skips duplicate details when appending', () => {
    const sent = buildRepairSentMessages({
      message: '卡住了',
      cloudId: 'diag_dup',
    })
    const first = appendRepairMessages(app(), sent)
    assert.equal(first.added.length, 2)
    const second = appendRepairMessages(first.app, sent)
    assert.equal(second.added.length, 0)
    assert.equal(second.app, first.app)
    assert.equal(hasRepairDetail(first.app.messages, repairSentDetail('diag_dup')), true)
  })

  it('summarizes file changes and writes an install chat turn', () => {
    const changes = summarizeRepairFileChanges(
      { 'index.html': '<p>old</p>', 'gone.js': '1' },
      { 'index.html': '<p>new</p>', 'main.js': '2' },
    )
    assert.deepEqual(changes.changed, ['index.html'])
    assert.deepEqual(changes.added, ['main.js'])
    assert.deepEqual(changes.removed, ['gone.js'])
    const notes = buildRepairInstalledMessages({
      previousFiles: { 'index.html': '<p>old</p>' },
      nextFiles: { 'index.html': '<p>new</p>', 'main.js': 'ok' },
      diagnosticId: 'diag_fix',
      at: 9,
    })
    assert.equal(notes[0]?.kind, 'chat')
    assert.equal(notes[0]?.role, 'assistant')
    assert.match(notes[0]?.content || '', /已安装修复后的版本/)
    assert.match(notes[0]?.content || '', /index\.html/)
    assert.match(notes[0]?.content || '', /main\.js/)
    assert.ok(historyToLlm(notes).some((m) => String(m.content).includes('index.html')))
  })

  it('maps official thread replies and follow-ups, not the original pack message', () => {
    const mapped = buildRepairThreadMessages([
      { id: 't1', role: 'ops', kind: 'reply', message: '已经改好保存后的空白页' },
      { id: 't2', role: 'user', kind: 'followup', message: '列表还是空的' },
      { id: 't3', role: 'ops', kind: 'note', message: '内部备注' },
    ])
    assert.equal(mapped.length, 2)
    assert.equal(mapped[0]?.role, 'assistant')
    assert.match(mapped[0]?.content || '', /官方回复：已经改好保存后的空白页/)
    assert.equal(mapped[1]?.role, 'user')
    assert.match(mapped[1]?.content || '', /送修补充：列表还是空的/)
    assert.equal(
      findLastUserTaskPrompt([
        {
          role: 'user',
          content: '做一个记账',
        },
        ...mapped,
      ]),
      '做一个记账',
    )
  })

  it('does not putApp when Studio is live for that app', async () => {
    setLiveStudioAppId('app_repair')
    assert.equal(isLiveStudioApp('app_repair'), true)
    const sent = buildRepairSentMessages({
      message: '在创作里',
      cloudId: 'diag_live',
    })
    const wrote = await persistRepairTranscriptToApp('app_repair', sent)
    assert.equal(wrote, null)
    setLiveStudioAppId(null)
    assert.equal(isLiveStudioApp('app_repair'), false)
  })
})
