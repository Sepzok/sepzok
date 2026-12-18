import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createPlanChapters,
  createPlanGoalLead,
  nextPlanChapterIndex,
  planChapterIndexForItemId,
  planChapterIndexForVisibleCount,
  planChaptersLineCount,
  enqueueShowcase,
  peekShowcase,
  planRevealDurationMs,
  previewRevealDurationMs,
  resolveShowcaseAnchor,
  shiftShowcase,
  shouldBlockLeaveDuringShowcase,
  peekSeamlessPreviewHandoff,
  shouldSeamlessHandoffPlanToPreview,
  showcaseKindForPage,
  SHOWCASE_PLAN_DWELL_MS,
  SHOWCASE_PLAN_LINE_MS,
  SHOWCASE_PREVIEW_SCAN_MS,
} from './companionShowcase.ts'
import {
  isManualCreatePageOpenPending,
  peekCreatePageOpenSource,
  resetCreatePageOpenSourceForTests,
  setCreatePageOpenSource,
  takeCreatePageOpenSource,
} from './createPageOpenSource.ts'
import type { CreatePlan } from './createPlanTypes.ts'

function samplePlan(labels: string[]): CreatePlan {
  return {
    revision: 1,
    updatedAt: 1,
    goal: '',
    items: labels.map((label, i) => ({
      id: `i${i}`,
      label,
      status: 'todo' as const,
    })),
  }
}

describe('companionShowcase', () => {
  it('splits the plan into one chapter per region with every line', () => {
    const chapters = createPlanChapters({
      ...samplePlan([]),
      groups: [
        {
          id: 'g1',
          kind: 'region',
          title: '记账',
          items: ['一', '二', '三', '四', '五'].map((label, i) => ({
            id: `a${i}`,
            label,
            status: 'todo' as const,
          })),
        },
        {
          id: 'g2',
          kind: 'region',
          title: '统计',
          items: [{ id: 'b0', label: '月报', status: 'todo' as const }],
        },
      ],
    })
    assert.deepEqual(
      chapters.map((chapter) => [chapter.title, chapter.lines.length]),
      [
        ['记账', 5],
        ['统计', 1],
      ],
    )
    assert.equal(planChaptersLineCount(chapters), 6)
  })

  it('pages to the next chapter start, even mid-chapter', () => {
    // One screen per chapter: tops are 0, 520, 1040, 1560 with 512px screens.
    const tops = [0, 520, 1040, 1560]
    assert.equal(nextPlanChapterIndex(tops, 0), 1)
    assert.equal(nextPlanChapterIndex(tops, 512), 1)
    // Scrolled inside a chapter taller than its screen: still the next start.
    assert.equal(nextPlanChapterIndex(tops, 700), 2)
    assert.equal(nextPlanChapterIndex(tops, 1560), -1)
    assert.equal(nextPlanChapterIndex([], 0), -1)
    // The arrow (8px slack) hides once the next start is within the fold.
    assert.equal(nextPlanChapterIndex(tops, 513, 8), 2)
  })

  it('maps reveal count and item id to the immersion chapter index', () => {
    const chapters = createPlanChapters({
      ...samplePlan([]),
      groups: [
        {
          id: 'g1',
          kind: 'region',
          title: '画布',
          items: ['一', '二', '三', '四'].map((label, i) => ({
            id: `a${i}`,
            label,
            status: 'todo' as const,
          })),
        },
        {
          id: 'g2',
          kind: 'region',
          title: '装饰',
          items: ['五', '六'].map((label, i) => ({
            id: `b${i}`,
            label,
            status: 'todo' as const,
          })),
        },
        {
          id: 'g3',
          kind: 'region',
          title: '收尾',
          items: ['七', '八'].map((label, i) => ({
            id: `c${i}`,
            label,
            status: 'todo' as const,
          })),
        },
      ],
    })
    assert.equal(chapters.length, 3)
    assert.equal(planChapterIndexForVisibleCount(chapters, 0), 0)
    assert.equal(planChapterIndexForVisibleCount(chapters, 1), 0)
    assert.equal(planChapterIndexForVisibleCount(chapters, 4), 0)
    assert.equal(planChapterIndexForVisibleCount(chapters, 5), 1)
    assert.equal(planChapterIndexForVisibleCount(chapters, 8), 2)
    assert.equal(planChapterIndexForVisibleCount([], 3), 0)
    assert.equal(planChapterIndexForItemId(chapters, chapters[1]!.lines[0]!.itemId), 1)
    assert.equal(planChapterIndexForItemId(chapters, 'missing'), -1)
  })

  it('puts flat plan items in one chapter and keeps all of them', () => {
    const chapters = createPlanChapters(
      samplePlan(['一', '二', '三', '四', '五']),
    )
    assert.equal(chapters.length, 1)
    assert.deepEqual(
      chapters[0]!.lines.map((line) => [line.label, line.itemId, line.index]),
      [
        ['一', 'i0', 1],
        ['二', 'i1', 2],
        ['三', 'i2', 3],
        ['四', 'i3', 4],
        ['五', 'i4', 5],
      ],
    )
    assert.equal(createPlanGoalLead(samplePlan(['一', '二']), []), '')
  })

  it('keeps original group item index after label collapse', () => {
    const chapters = createPlanChapters({
      ...samplePlan([]),
      groups: [
        {
          id: 'g1',
          kind: 'region',
          title: '记账',
          items: [
            { id: 'a0', label: '记一笔', status: 'todo' as const },
            { id: 'a1', label: '记一笔以及看合计', status: 'todo' as const },
            { id: 'a2', label: '看合计', status: 'todo' as const },
          ],
        },
      ],
    })
    assert.deepEqual(
      chapters[0]!.lines.map((line) => [line.label, line.itemId, line.index]),
      [
        ['记一笔', 'a0', 1],
        ['看合计', 'a2', 3],
      ],
    )
  })

  it('times plan reveal as stagger + dwell', () => {
    assert.equal(
      planRevealDurationMs(3),
      3 * SHOWCASE_PLAN_LINE_MS + SHOWCASE_PLAN_DWELL_MS,
    )
    assert.equal(planRevealDurationMs(0), SHOWCASE_PLAN_DWELL_MS)
  })

  it('times preview reveal as scan + dwell', () => {
    assert.ok(previewRevealDurationMs() >= SHOWCASE_PREVIEW_SCAN_MS)
  })

  it('hands the system plan over to preview without leaving it', () => {
    assert.equal(shouldSeamlessHandoffPlanToPreview('system', 'plan'), true)
    assert.equal(shouldSeamlessHandoffPlanToPreview('system', 'preview'), false)
  })

  it('detects queued system preview after system plan showcase', () => {
    const q = enqueueShowcase([], { kind: 'preview', source: 'system' })
    assert.equal(
      peekSeamlessPreviewHandoff(q, 'system', 'plan')?.kind,
      'preview',
    )
    assert.equal(peekSeamlessPreviewHandoff(q, 'manual', 'plan'), null)
    assert.equal(peekSeamlessPreviewHandoff(q, 'system', 'preview'), null)
    assert.equal(
      peekSeamlessPreviewHandoff(
        enqueueShowcase([], { kind: 'preview', source: 'manual' }),
        'system',
        'plan',
      ),
      null,
    )
  })

  it('blocks leave while showcasing plan or preview', () => {
    assert.equal(
      shouldBlockLeaveDuringShowcase({ showcasing: true, page: 'plan' }),
      true,
    )
    assert.equal(
      shouldBlockLeaveDuringShowcase({ showcasing: true, page: 'preview' }),
      true,
    )
    assert.equal(
      shouldBlockLeaveDuringShowcase({ showcasing: true, page: 'process' }),
      false,
    )
    assert.equal(
      shouldBlockLeaveDuringShowcase({ showcasing: false, page: 'plan' }),
      false,
    )
  })

  it('queues plan ahead of preview and dedupes', () => {
    let q = enqueueShowcase([], { kind: 'preview', source: 'system' })
    q = enqueueShowcase(q, { kind: 'plan', source: 'system' })
    assert.deepEqual(
      q.map((r) => r.kind),
      ['plan', 'preview'],
    )
    q = enqueueShowcase(q, { kind: 'plan', source: 'system' })
    assert.equal(q.filter((r) => r.kind === 'plan').length, 1)
    assert.equal(peekShowcase(q)?.kind, 'plan')
    const shifted = shiftShowcase(q)
    assert.equal(shifted.next?.kind, 'plan')
    assert.equal(shifted.rest[0]?.kind, 'preview')
  })

  it('maps create pages to showcase kinds', () => {
    assert.equal(showcaseKindForPage('plan'), 'plan')
    assert.equal(showcaseKindForPage('preview'), 'preview')
    assert.equal(showcaseKindForPage('process'), null)
    assert.equal(showcaseKindForPage('idea'), null)
  })

  it('resolves showcase anchor bubble before chrome', () => {
    const chrome = { id: 'c' } as unknown as HTMLElement
    const bubble = { id: 'b' } as unknown as HTMLElement
    const root = {
      querySelector(sel: string) {
        if (sel.includes('bubble')) return bubble
        if (sel.includes('chrome')) return chrome
        if (sel.includes('plan')) return chrome
        return null
      },
    } as unknown as ParentNode
    assert.equal(resolveShowcaseAnchor('plan', root)?.id, 'b')
    const rootChromeOnly = {
      querySelector(sel: string) {
        if (sel.includes('bubble')) return null
        if (sel.includes('chrome') || sel.includes('plan')) return chrome
        return null
      },
    } as unknown as ParentNode
    assert.equal(resolveShowcaseAnchor('plan', rootChromeOnly)?.id, 'c')
  })
})

describe('createPageOpenSource', () => {
  it('defaults to manual and resets after take', () => {
    resetCreatePageOpenSourceForTests()
    assert.equal(takeCreatePageOpenSource(), 'manual')
    setCreatePageOpenSource('system')
    assert.equal(takeCreatePageOpenSource(), 'system')
    assert.equal(takeCreatePageOpenSource(), 'manual')
  })

  it('exposes pending manual vs system before take', () => {
    resetCreatePageOpenSourceForTests()
    assert.equal(isManualCreatePageOpenPending(), true)
    assert.equal(peekCreatePageOpenSource(), 'manual')
    setCreatePageOpenSource('system')
    assert.equal(isManualCreatePageOpenPending(), false)
    assert.equal(peekCreatePageOpenSource(), 'system')
  })
})
