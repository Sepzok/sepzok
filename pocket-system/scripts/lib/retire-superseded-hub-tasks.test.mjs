import assert from 'node:assert/strict'
import test from 'node:test'
import { SUPERSEDED_HUB_TASK_IDS } from './retire-superseded-hub-tasks.mjs'
import { OPS_HUB_TASK_ID } from './dsh-hub-registry.mjs'

test('superseded hub tasks never include the ops gateway id', () => {
  assert.ok(!SUPERSEDED_HUB_TASK_IDS.includes(OPS_HUB_TASK_ID))
  assert.ok(SUPERSEDED_HUB_TASK_IDS.includes('dev-worktree-hub'))
  assert.ok(SUPERSEDED_HUB_TASK_IDS.includes('local-paths-hub'))
})
