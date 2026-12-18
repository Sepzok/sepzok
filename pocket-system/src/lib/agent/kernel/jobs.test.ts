import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AgentJobBoard,
  BACKGROUND_JOB_TOOLS,
  MAX_OWNER_JOBS,
  fileIndexForJob,
  formatJobStarted,
  formatJobsDoneUserContent,
  jobPayloadHasFileBody,
} from './jobs.ts'

describe('AgentJobBoard', () => {
  it('returns an id immediately and injects after wait', async () => {
    const board = new AgentJobBoard('s1')
    let finished = false
    const started = board.tryStart('check_preview', async () => {
      finished = true
      return { content: 'preview ok' }
    })
    assert.equal(started.ok, true)
    if (!started.ok) return
    assert.match(started.content, /已开始/)
    assert.match(started.content, new RegExp(started.id))
    assert.equal(finished, false)
    const done = await board.waitAndTakeCompleted()
    assert.equal(finished, true)
    assert.equal(done.length, 1)
    assert.match(formatJobsDoneUserContent(done), /preview ok/)
    assert.match(formatJobStarted('check_preview', 'job_1'), /job_1/)
  })

  it('keeps screenshot urls on completed job results', async () => {
    const board = new AgentJobBoard('s1')
    const shot = 'data:image/png;base64,aaa'
    board.tryStart('run_tests', async () => ({
      content: '应用测试失败',
      isError: true,
      images: [shot],
    }))
    const done = await board.waitAndTakeCompleted()
    assert.equal(done.length, 1)
    assert.deepEqual(done[0]?.result?.images, [shot])
    assert.equal(done[0]?.result?.isError, true)
  })

  it('caps two live jobs per owner', async () => {
    const board = new AgentJobBoard('s1')
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const a = board.tryStart('run_tests', () => gate.then(() => ({ content: 'a' })))
    const b = board.tryStart('fetch_web_page', () =>
      gate.then(() => ({ content: 'b' })),
    )
    const c = board.tryStart('check_preview', async () => ({ content: 'c' }))
    assert.equal(a.ok, true)
    assert.equal(b.ok, true)
    assert.equal(c.ok, false)
    assert.equal(MAX_OWNER_JOBS, 2)
    release()
    await board.waitAndTakeCompleted()
  })

  it('abort unblocks wait before the tool finishes', async () => {
    const board = new AgentJobBoard('s1')
    const ac = new AbortController()
    board.tryStart(
      'check_preview',
      () => new Promise(() => {}),
    )
    const pending = board.waitAndTakeCompleted(ac.signal)
    ac.abort()
    const done = await pending
    assert.equal(done.length, 0)
  })

  it('cancel drops unfinished jobs', async () => {
    const board = new AgentJobBoard('s1')
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    board.tryStart('check_preview', () => gate.then(() => ({ content: 'late' })))
    board.cancelAll()
    release()
    const done = await board.waitAndTakeCompleted()
    assert.equal(done.length, 0)
  })

  it('fails overdue jobs instead of waiting forever', async () => {
    const board = new AgentJobBoard('s1')
    board.tryStart('check_preview', () => new Promise(() => {}))
    assert.equal(board.activeCount(), 1)
    const failed = board.failOverdue(Date.now() + 120_000)
    assert.equal(failed.length, 1)
    assert.equal(failed[0]?.result?.isError, true)
    assert.match(failed[0]?.result?.content || '', /超时/)
    assert.equal(board.activeCount(), 0)
    const done = await board.waitAndTakeCompleted()
    assert.equal(done.length, 1)
    assert.match(done[0]?.result?.content || '', /超时/)
  })

  it('returns the first finished job without waiting for a hung sibling', async () => {
    const board = new AgentJobBoard('s1')
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    board.tryStart('run_tests', () => gate.then(() => ({ content: 'fast-ok' })))
    board.tryStart('check_preview', () => new Promise(() => {}))
    release()
    const done = await board.waitAndTakeCompleted()
    assert.equal(done.length, 1)
    assert.match(done[0]?.result?.content || '', /fast-ok/)
    assert.equal(board.activeCount(), 1)
  })

  it('job index never carries file bodies', () => {
    const body = '<p>secret-fixture-body</p>'
    const index = fileIndexForJob({ 'index.html': body })
    assert.equal(jobPayloadHasFileBody(index, body), false)
    assert.equal(index[0]?.path, 'index.html')
    assert.ok(BACKGROUND_JOB_TOOLS.has('check_preview'))
    assert.equal(BACKGROUND_JOB_TOOLS.has('job_list'), false)
  })
})
