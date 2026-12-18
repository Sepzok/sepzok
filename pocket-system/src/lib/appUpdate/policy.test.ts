import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { decideAppUpdatePrompt, rolloutBucket } from './policy.ts'

describe('rolloutBucket', () => {
  it('is the install unit modulo 100', () => {
    assert.equal(rolloutBucket(0), 0)
    assert.equal(rolloutBucket(42), 42)
    assert.equal(rolloutBucket(100), 0)
    assert.equal(rolloutBucket(199), 99)
    assert.equal(rolloutBucket(-1), 99)
  })
})

describe('decideAppUpdatePrompt', () => {
  it('matches a plain newer-version check when policy fields are absent', () => {
    assert.deepEqual(
      decideAppUpdatePrompt({ localVersionCode: 5, remoteVersionCode: 6 }),
      { show: true, required: false, reason: 'newer' },
    )
    assert.deepEqual(
      decideAppUpdatePrompt({ localVersionCode: 6, remoteVersionCode: 6 }),
      { show: false, required: false, reason: 'none' },
    )
    assert.deepEqual(
      decideAppUpdatePrompt({ localVersionCode: 7, remoteVersionCode: 6 }),
      { show: false, required: false, reason: 'none' },
    )
  })

  it('rollout 0 shows nobody and rollout 100 shows everyone', () => {
    for (const bucket of [0, 42, 99]) {
      assert.equal(
        decideAppUpdatePrompt({
          localVersionCode: 1,
          remoteVersionCode: 2,
          rollout: 0,
          rolloutBucket: bucket,
        }).show,
        false,
      )
      const everyone = decideAppUpdatePrompt({
        localVersionCode: 1,
        remoteVersionCode: 2,
        rollout: 100,
        rolloutBucket: bucket,
      })
      assert.equal(everyone.show, true)
      assert.equal(everyone.required, false)
      assert.equal(everyone.reason, 'newer')
    }
  })

  it('uses bucket < rollout for a partial percent', () => {
    assert.equal(
      decideAppUpdatePrompt({
        localVersionCode: 1,
        remoteVersionCode: 2,
        rollout: 40,
        rolloutBucket: 39,
      }).show,
      true,
    )
    assert.equal(
      decideAppUpdatePrompt({
        localVersionCode: 1,
        remoteVersionCode: 2,
        rollout: 40,
        rolloutBucket: 40,
      }).show,
      false,
    )
  })

  it('prompts when the installed version is revoked and a newer package exists', () => {
    const hit = decideAppUpdatePrompt({
      localVersionCode: 5,
      remoteVersionCode: 6,
      rollout: 0,
      rolloutBucket: 0,
      revoked: [5, 9],
    })
    assert.deepEqual(hit, { show: true, required: true, reason: 'revoked' })
    assert.equal(
      decideAppUpdatePrompt({
        localVersionCode: 4,
        remoteVersionCode: 6,
        revoked: [5, 9],
      }).reason,
      'newer',
    )
    assert.equal(
      decideAppUpdatePrompt({
        localVersionCode: 5,
        remoteVersionCode: 5,
        revoked: [5],
      }).show,
      false,
    )
  })

  it('prompts below minVersionCode without hiding the app', () => {
    const below = decideAppUpdatePrompt({
      localVersionCode: 4,
      remoteVersionCode: 8,
      rollout: 0,
      rolloutBucket: 99,
      minVersionCode: 5,
    })
    assert.deepEqual(below, {
      show: true,
      required: true,
      reason: 'minVersion',
    })
    assert.equal(below.required, true)
    assert.equal(
      decideAppUpdatePrompt({
        localVersionCode: 5,
        remoteVersionCode: 8,
        minVersionCode: 5,
      }).reason,
      'newer',
    )
    assert.equal(
      decideAppUpdatePrompt({
        localVersionCode: 4,
        remoteVersionCode: 4,
        minVersionCode: 9,
      }).show,
      false,
    )
  })
})
