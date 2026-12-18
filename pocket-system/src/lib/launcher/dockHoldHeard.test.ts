import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  clearDockHoldHeard,
  publishDockHoldHeard,
  readDockHoldHeard,
  subscribeDockHoldHeard,
} from './dockHoldHeard.ts'

describe('dockHoldHeard', () => {
  it('notifies only when heard lines, busy, or active change', () => {
    clearDockHoldHeard()
    const seen: string[] = []
    const stop = subscribeDockHoldHeard(() => {
      const row = readDockHoldHeard()
      seen.push(`${row.userText}|${row.assistantText}|${row.active ? 1 : 0}`)
    })
    publishDockHoldHeard({
      userText: '今天',
      assistantText: '我在听',
      recognizing: false,
      active: true,
    })
    publishDockHoldHeard({
      userText: '今天',
      assistantText: '我在听',
      recognizing: false,
      active: true,
    })
    publishDockHoldHeard({
      userText: '今天天气',
      assistantText: '我在听',
      recognizing: true,
      active: true,
    })
    publishDockHoldHeard({
      userText: '今天天气',
      assistantText: '带把伞。',
      recognizing: false,
      active: true,
    })
    clearDockHoldHeard()
    stop()
    assert.deepEqual(seen, [
      '今天|我在听|1',
      '今天天气|我在听|1',
      '今天天气|带把伞。|1',
      '||0',
    ])
    assert.deepEqual(readDockHoldHeard(), {
      userText: '',
      assistantText: '',
      recognizing: false,
      active: false,
    })
  })
})
