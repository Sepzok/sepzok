import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { mergeSentAndCloud, preferFresherCloudRows } from './mergeFeedbackList.ts'
import type { SentFeedbackRecord } from './sentFeedback.ts'

function sent(partial: Partial<SentFeedbackRecord> = {}): SentFeedbackRecord {
  return {
    id: 'fb_local',
    sentAt: 1_000,
    category: 'problem',
    message: '按钮溢出',
    source: 'settings',
    path: 'official',
    imageCount: 0,
    ...partial,
  }
}

describe('mergeSentAndCloud', () => {
  it('matches by official id and keeps unmatched cloud rows', () => {
    const local = sent({ cloudId: 'diag_a' })
    const remotes = [
      { id: 'diag_a', receivedAt: 1_000, message: '按钮溢出', category: 'problem', source: 'settings' },
      { id: 'diag_b', receivedAt: 2_000, message: '换机仍能看到', category: 'idea', source: 'settings' },
    ]
    const items = mergeSentAndCloud([local], remotes)
    assert.equal(items.length, 2)
    assert.equal(items[0]?.remote?.id, 'diag_b')
    assert.equal(items[0]?.row.cloudId, 'diag_b')
    assert.equal(items[1]?.row.id, 'fb_local')
    assert.equal(items[1]?.remote?.id, 'diag_a')
  })
})

describe('preferFresherCloudRows', () => {
  it('keeps a newer local follow-up when the list snapshot is older', () => {
    const prev = [{ id: 'diag_a', threadUpdatedAt: 5000, workStatus: 'queued' }]
    const incoming = [{ id: 'diag_a', threadUpdatedAt: 2000, workStatus: 'done' }]
    assert.deepEqual(preferFresherCloudRows(prev, incoming), prev)
  })

  it('takes the list row when ops activity is newer', () => {
    const prev = [{ id: 'diag_a', threadUpdatedAt: 5000, workStatus: 'queued' }]
    const incoming = [{ id: 'diag_a', threadUpdatedAt: 8000, workStatus: 'done' }]
    assert.deepEqual(preferFresherCloudRows(prev, incoming), incoming)
  })
})
