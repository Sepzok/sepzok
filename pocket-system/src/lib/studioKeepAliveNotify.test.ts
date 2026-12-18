import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  presentStudioRunEndNotice,
  resolveStudioRunEndKind,
  shouldPresentStudioRunEndNotice,
  studioKeepAliveUpdateMeta,
  studioRunEndNoticePayload,
  STUDIO_RUN_NOTIFY_TAG,
} from './studioKeepAliveNotify.ts'
import { clampKeepAliveProgress } from './taskKeepAlive.ts'

const tr = (key: string) => `t:${key}`

describe('studioKeepAliveNotify', () => {
  it('classifies awaiting before a successful pause', () => {
    assert.equal(
      resolveStudioRunEndKind({ awaitingUser: true, completedOk: true }),
      'awaiting',
    )
    assert.equal(
      resolveStudioRunEndKind({ awaitingUser: false, completedOk: true }),
      'done',
    )
    assert.equal(
      resolveStudioRunEndKind({ awaitingUser: false, completedOk: false }),
      'stopped',
    )
  })

  it('pings only when the document is hidden', () => {
    assert.equal(shouldPresentStudioRunEndNotice(true), true)
    assert.equal(shouldPresentStudioRunEndNotice(false), false)
  })

  it('joins HUD line with ETA and always sends a 0–100 progress', () => {
    const meta = studioKeepAliveUpdateMeta({
      awaitingUser: false,
      hudLine: '正在改文件',
      waitEtaLabel: '大约还需 1–2 分钟',
      progressPercent: 45.4,
    })
    assert.equal(meta.text, '正在改文件 · 大约还需 1–2 分钟')
    assert.equal(meta.progress, 45)
    assert.equal(meta.appId, undefined)
  })

  it('drops ETA while waiting for the user', () => {
    const meta = studioKeepAliveUpdateMeta({
      awaitingUser: true,
      hudLine: '等你选一下…',
      waitEtaLabel: '大约还需 1–2 分钟',
      progressPercent: 92,
    })
    assert.equal(meta.text, '等你选一下…')
    assert.equal(meta.progress, 92)
  })

  it('omits no progress field — Studio updates always include percent', () => {
    const meta = studioKeepAliveUpdateMeta({
      awaitingUser: false,
      hudLine: '',
      waitEtaLabel: '大约还需不到 1 分钟',
      progressPercent: 8,
    })
    assert.equal(typeof meta.progress, 'number')
    assert.ok('progress' in meta)
  })

  it('clamps non-finite and out-of-range percents', () => {
    assert.equal(clampKeepAliveProgress(Number.NaN), 0)
    assert.equal(clampKeepAliveProgress(-4), 0)
    assert.equal(clampKeepAliveProgress(140), 100)
  })

  it('end notice is persist, tagged, and has no appId', () => {
    const payload = studioRunEndNoticePayload('done', tr)
    assert.equal(payload.tag, STUDIO_RUN_NOTIFY_TAG)
    assert.equal(payload.mode, 'persist')
    assert.equal(payload.title, 't:studio.notify.run.title')
    assert.equal(payload.body, 't:studio.notify.run.done')
    assert.equal(payload.vibrate, true)
    assert.equal(
      Object.prototype.hasOwnProperty.call(payload, 'appId'),
      false,
    )
    const awaiting = studioRunEndNoticePayload('awaiting', tr)
    assert.equal(awaiting.body, 't:studio.notify.run.awaiting')
    const stopped = studioRunEndNoticePayload('stopped', tr)
    assert.equal(stopped.body, 't:studio.notify.run.stopped')
  })

  it('swallows deliver failures so teardown continues', () => {
    presentStudioRunEndNotice('done', tr, () => {
      throw new Error('no shade')
    })
  })
})
