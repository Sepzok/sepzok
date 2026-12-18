import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  bindMineDevicePick,
  completeMineDevicePick,
  requestMineDevicePick,
} from './mineDevicePick.ts'
import { capabilityVerdictText, minePickFailureText } from './capabilityVerdictText.ts'

describe('capability verdict sentences', () => {
  it('maps share_disabled away from the code', () => {
    assert.equal(capabilityVerdictText('share_disabled'), '对方没有开放这项能力')
    assert.equal(minePickFailureText('cancelled'), '已取消')
    assert.equal(minePickFailureText('empty'), '还没有可选用的设备')
    assert.notEqual(minePickFailureText('cancelled'), minePickFailureText('empty'))
  })

  it('splits an empty roster from a dismissed list', async () => {
    bindMineDevicePick(null)
    const empty = await requestMineDevicePick('chat.reply', [])
    assert.equal(empty.status, 'empty')
    const cancelled = await requestMineDevicePick(
      'chat.reply',
      [
        { origin: 'http://a', deviceName: '甲' },
        { origin: 'http://b', deviceName: '乙' },
      ],
      { force: true },
    )
    assert.equal(cancelled.status, 'cancelled')

    let shown = 0
    bindMineDevicePick(() => {
      shown += 1
      completeMineDevicePick(null)
    })
    const dismissed = await requestMineDevicePick(
      'chat.reply',
      [
        { origin: 'http://a', deviceName: '甲' },
        { origin: 'http://b', deviceName: '乙' },
      ],
      { force: true },
    )
    assert.equal(shown, 1)
    assert.equal(dismissed.status, 'cancelled')
    bindMineDevicePick(null)
  })
})
