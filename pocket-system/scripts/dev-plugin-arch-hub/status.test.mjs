import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PHASE_META,
  buildPluginArchStatus,
  parsePlanTodos,
  resolvePlanPath,
} from './status.mjs'

test('parsePlanTodos reads frontmatter statuses', () => {
  const md = `---
name: demo
todos:
  - id: p1-contract
    content: 合同
    status: completed
  - id: p2-kernel
    content: 内核
    status: in_progress
  - id: guards
    content: 守卫
    status: pending
isProject: false
---

# body
`
  const todos = parsePlanTodos(md)
  assert.equal(todos.length, 3)
  assert.equal(todos[0].status, 'completed')
  assert.equal(todos[1].id, 'p2-kernel')
  assert.equal(todos[2].status, 'pending')
})

test('resolvePlanPath uses env override', () => {
  assert.equal(resolvePlanPath('/tmp/plan.md'), '/tmp/plan.md')
  assert.match(resolvePlanPath('', '/home/x'), /渠道插件化开源_309ea272\.plan\.md$/)
})

test('plan progress reads statuses; a missing plan reports unread, not done', () => {
  const missing = buildPluginArchStatus({
    planPath: '/nonexistent/plan.md',
    now: '2026-01-01T00:00:00.000Z',
  })
  assert.equal(missing.plan.found, false)
  assert.equal(missing.phases.length, PHASE_META.length)
  assert.equal(missing.phases[0].status, 'unread')
  assert.equal(missing.counts.completed, 0)

  const md = `---
todos:
  - id: p1-contract
    content: done
    status: completed
  - id: p6-channels
    content: channels
    status: completed
---
`
  const live = buildPluginArchStatus({
    planPath: '/tmp/plan.md',
    planMarkdown: md,
    now: '2026-01-01T00:00:00.000Z',
  })
  assert.equal(live.plan.found, true)
  assert.equal(live.counts.completed, 2)
  assert.equal(live.phases.find((p) => p.id === 'p2-kernel')?.status, 'unknown')
})
