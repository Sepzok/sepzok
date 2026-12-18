import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { CreatePlan } from './studio/createPlan.ts'
import { diffAppFiles, diffCreatePlans } from './versionDiff.ts'

function makePlan(goal: string, labels: string[]): CreatePlan {
  return {
    goal,
    items: labels.map((label, i) => ({
      id: `i${i + 1}`,
      label,
      status: 'todo',
    })),
    revision: 1,
    updatedAt: 1,
  }
}

describe('versionDiff', () => {
  it('diffs create plan goal and items', () => {
    const older = makePlan('记花销', ['加一笔', '看合计'])
    const current = makePlan('记花销与预算', ['加一笔', '月度预算'])
    const diff = diffCreatePlans(older, current)
    assert.equal(diff.goalChanged, true)
    assert.equal(diff.olderGoal, '记花销')
    assert.equal(diff.currentGoal, '记花销与预算')
    assert.deepEqual(diff.addedItems, ['月度预算'])
    assert.deepEqual(diff.removedItems, ['看合计'])
    assert.deepEqual(diff.keptItems, ['加一笔'])
  })

  it('diffs app code files and ignores plan docs', () => {
    const diff = diffAppFiles(
      {
        'index.html': '<h1>v1</h1>\n<p>old</p>',
        'legacy.js': 'const a = 1',
        'plan.md': 'old blueprint',
        'plans/1.md': 'old plan',
      },
      {
        'index.html': '<h1>v1</h1>\n<p>new</p>\n<footer>ok</footer>',
        'app.js': 'const b = 2\nconst c = 3',
        'plan.md': 'new blueprint',
        'plans/2.md': 'new plan',
      },
    )
    assert.deepEqual(diff, [
      { path: 'app.js', status: 'added', addedLines: 2, removedLines: 0 },
      { path: 'index.html', status: 'modified', addedLines: 2, removedLines: 1 },
      { path: 'legacy.js', status: 'removed', addedLines: 0, removedLines: 1 },
    ])
  })
})
