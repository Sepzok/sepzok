import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { feedbackDisplayStatus } from './feedbackWorkStatus.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('feedbackDisplayStatus', () => {
  it('hides status when there is no cloud row', () => {
    assert.equal(feedbackDisplayStatus(null), null)
  })

  it('treats a locked thread as closed', () => {
    assert.equal(
      feedbackDisplayStatus({ threadLocked: true, workStatus: 'in_progress' }),
      'closed',
    )
  })

  it('keeps an explicit work status', () => {
    assert.equal(feedbackDisplayStatus({ workStatus: 'in_progress' }), 'in_progress')
    assert.equal(feedbackDisplayStatus({ workStatus: 'done' }), 'done')
  })

  it('defaults an open cloud row to queued', () => {
    assert.equal(feedbackDisplayStatus({ threadLocked: false }), 'queued')
  })

  it('infers done from an ops reply when the cloud row has no workStatus', () => {
    assert.equal(
      feedbackDisplayStatus({
        receivedAt: 1000,
        thread: [{ role: 'ops', at: 2000 }],
      }),
      'done',
    )
    assert.equal(
      feedbackDisplayStatus({
        receivedAt: 1000,
        thread: [
          { role: 'ops', at: 2000 },
          { role: 'user', at: 3000 },
        ],
      }),
      'queued',
    )
  })

  it('does not keep a stale done chip after a user follow-up', () => {
    assert.equal(
      feedbackDisplayStatus({
        workStatus: 'done',
        receivedAt: 1000,
        thread: [
          { role: 'ops', at: 2000 },
          { role: 'user', at: 3000 },
        ],
      }),
      'queued',
    )
  })

  it('keeps in_progress when ops is already working the follow-up', () => {
    assert.equal(
      feedbackDisplayStatus({
        workStatus: 'in_progress',
        receivedAt: 1000,
        thread: [
          { role: 'ops', at: 2000 },
          { role: 'user', at: 3000 },
        ],
      }),
      'in_progress',
    )
  })

  it('returns done after ops replies to the follow-up', () => {
    assert.equal(
      feedbackDisplayStatus({
        workStatus: 'done',
        receivedAt: 1000,
        thread: [
          { role: 'ops', at: 2000 },
          { role: 'user', at: 3000 },
          { role: 'ops', at: 4000 },
        ],
      }),
      'done',
    )
  })
})
