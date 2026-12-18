import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import {
  PAGER_COMMIT_RATIO,
  PAGER_FLING_PX_PER_S,
  PAGER_SETTLE_MS_MAX,
  PAGER_SETTLE_MS_MIN,
  pagerSettleDurationMs,
} from '../shellPager/shellPager.ts'
import {
  homeNodePageIndex,
  homeNodePageTop,
  resolveHomeNodeScrollSettle,
} from './homeNodeSnapScroll.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('homeNodeSnapScroll', () => {
  it('indexes and tops stay on page boundaries', () => {
    assert.equal(homeNodePageIndex(0, 800, 3), 0)
    assert.equal(homeNodePageIndex(400, 800, 3), 1)
    assert.equal(homeNodePageIndex(799, 800, 3), 1)
    assert.equal(homeNodePageIndex(1600, 800, 3), 2)
    assert.equal(homeNodePageTop(0, 800), 0)
    assert.equal(homeNodePageTop(2, 800), 1600)
  })

  it('settle uses fling and commit ratio like the horizontal pager', () => {
    const pageH = 800
    const back = resolveHomeNodeScrollSettle({
      startScrollTop: 800,
      scrollTop: 800 + pageH * (PAGER_COMMIT_RATIO - 0.05),
      velocityPxPerS: 0,
      pageH,
      pageCount: 3,
    })
    assert.equal(back.index, 1)
    assert.equal(back.commit, false)

    const commit = resolveHomeNodeScrollSettle({
      startScrollTop: 800,
      scrollTop: 800 + pageH * PAGER_COMMIT_RATIO + 1,
      velocityPxPerS: 0,
      pageH,
      pageCount: 3,
    })
    assert.equal(commit.index, 2)
    assert.equal(commit.commit, true)
    assert.equal(commit.top, 1600)

    const flung = resolveHomeNodeScrollSettle({
      startScrollTop: 800,
      scrollTop: 820,
      velocityPxPerS: -PAGER_FLING_PX_PER_S,
      pageH,
      pageCount: 3,
    })
    assert.equal(flung.index, 0)
    assert.equal(flung.top, 0)
  })

  it('settle duration stays in the horizontal pager window', () => {
    const ms = pagerSettleDurationMs(0, 800, 1200, 800)
    assert.ok(ms >= PAGER_SETTLE_MS_MIN && ms <= PAGER_SETTLE_MS_MAX)
  })

  it('home view uses snap binder and not smooth scroll for nodes', () => {
    const home = readInUseHomeViewSource()
    const css = readFileSync(
      join(here, '../../styles/in-use-home.css'),
      'utf8',
    )
    assert.match(home, /bindHomeNodeSnapScroller/)
    assert.match(home, /mineSnapRef\.current\??\.scrollToIndex/)
    assert.match(home, /linkedSnapRef\.current\??\.scrollToIndex/)
    assert.doesNotMatch(home, /behavior:\s*['"]smooth['"]/)
    assert.doesNotMatch(css, /scroll-snap-type:\s*y/)
    const snap = readFileSync(join(here, 'homeNodeSnapScroll.ts'), 'utf8')
    assert.doesNotMatch(snap, /addEventListener\('scrollend'/)
    assert.match(snap, /addEventListener\('scroll'/)
    assert.match(snap, /onIndex\?/)
    assert.doesNotMatch(home, /onScroll=\{onMineNodesScroll\}/)
    assert.doesNotMatch(home, /onScroll=\{onLinkedNodesScroll\}/)
    assert.equal(
      (home.match(/data-testid="home-env-volume"/g) || []).length,
      1,
    )
  })
})
