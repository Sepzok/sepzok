import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CHAT_NEAR_BOTTOM_PX,
  SESSION_IDLE_GAP_MS,
  applyChatScroll,
  formatSegmentTime,
  idleGapExceeded,
  isNearScrollBottom,
  lastMessageTime,
  scrollTopAfterPrepend,
  shouldStartNewSegment,
  shouldStayFollowingOnScroll,
} from './gap.ts'

describe('chat segment gap', () => {
  it('uses the latest message time', () => {
    assert.equal(
      lastMessageTime([
        { createdAt: 10 },
        { createdAt: 40 },
        { createdAt: 0 },
      ]),
      40,
    )
    assert.equal(lastMessageTime([]), null)
  })

  it('splits only on send when idle and the gap has passed', () => {
    const last = 1_000
    const late = last + SESSION_IDLE_GAP_MS + 1
    assert.equal(idleGapExceeded(last, last + SESSION_IDLE_GAP_MS), false)
    assert.equal(
      shouldStartNewSegment({
        lastMessageAt: last,
        now: late,
        running: false,
        pendingAsk: false,
        pendingContinue: false,
      }),
      true,
    )
    assert.equal(
      shouldStartNewSegment({
        lastMessageAt: last,
        now: late,
        running: true,
        pendingAsk: false,
        pendingContinue: false,
      }),
      false,
    )
    assert.equal(
      shouldStartNewSegment({
        lastMessageAt: last,
        now: late,
        running: false,
        pendingAsk: true,
        pendingContinue: false,
      }),
      false,
    )
    assert.equal(
      shouldStartNewSegment({
        lastMessageAt: last,
        now: late,
        running: false,
        pendingAsk: false,
        pendingContinue: true,
      }),
      false,
    )
    assert.equal(
      shouldStartNewSegment({
        lastMessageAt: null,
        now: late,
        running: false,
        pendingAsk: false,
        pendingContinue: false,
      }),
      false,
    )
  })

  it('formats a divider as a calendar time', () => {
    const at = Date.UTC(2026, 10, 15, 6, 2)
    const zh = formatSegmentTime(at, 'zh-CN')
    assert.match(zh, /月/)
    assert.match(zh, /日/)
    assert.doesNotMatch(zh, /今天/)
    assert.match(formatSegmentTime(at, 'en'), /Nov/)
  })

  it('keeps the viewport still when older rows are prepended', () => {
    assert.equal(scrollTopAfterPrepend(400, 80, 640), 320)
    assert.equal(scrollTopAfterPrepend(400, 80, 400), 80)
  })

  it('detects near-bottom within slack', () => {
    const box = { scrollHeight: 500, clientHeight: 200, scrollTop: 220 }
    assert.equal(isNearScrollBottom(box, CHAT_NEAR_BOTTOM_PX), true)
    box.scrollTop = 0
    assert.equal(isNearScrollBottom(box, CHAT_NEAR_BOTTOM_PX), false)
  })

  it('pins scroll to the bottom of the scroller', () => {
    let top = 0
    applyChatScroll({
      scrollHeight: 900,
      get scrollTop() {
        return top
      },
      set scrollTop(v: number) {
        top = v
      },
    })
    assert.equal(top, 900)
  })

  it('keeps following when viewport shrinks or content grows without scrolling up', () => {
    const prev = { scrollHeight: 800, clientHeight: 400, scrollTop: 400 }
    // Suggestions appear above composer: clientHeight shrinks by 120px (> slack).
    assert.equal(
      shouldStayFollowingOnScroll(
        prev,
        { scrollHeight: 800, clientHeight: 280, scrollTop: 400 },
        true,
        CHAT_NEAR_BOTTOM_PX,
      ),
      true,
    )
    // Handoff card mounts: scrollHeight grows by 140px (> slack).
    assert.equal(
      shouldStayFollowingOnScroll(
        prev,
        { scrollHeight: 940, clientHeight: 400, scrollTop: 400 },
        true,
        CHAT_NEAR_BOTTOM_PX,
      ),
      true,
    )
    // Reader explicitly scrolls up: stop following.
    assert.equal(
      shouldStayFollowingOnScroll(
        prev,
        { scrollHeight: 800, clientHeight: 400, scrollTop: 250 },
        true,
        CHAT_NEAR_BOTTOM_PX,
      ),
      false,
    )
    // Already scrolled up earlier: do not yank back to bottom on layout change.
    assert.equal(
      shouldStayFollowingOnScroll(
        { scrollHeight: 800, clientHeight: 400, scrollTop: 200 },
        { scrollHeight: 800, clientHeight: 280, scrollTop: 200 },
        false,
        CHAT_NEAR_BOTTOM_PX,
      ),
      false,
    )
  })
})
