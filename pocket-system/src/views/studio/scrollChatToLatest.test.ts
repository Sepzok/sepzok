import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  applyChatScroll,
  isNearScrollBottom,
  NEAR_SCROLL_BOTTOM_PX,
  scrollChatToLatest,
  scrollProcessModalToLatest,
  scrollRunningProcess,
} from './scrollChatToLatest.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('scrollChatToLatest', () => {
  it('jumps a scroller to the end, and can smooth-scroll', () => {
    const scroller = {
      scrollHeight: 800,
      scrollTop: 0,
      scrollToCalls: [] as Array<{ top: number; behavior: string }>,
      scrollTo(opts: { top: number; behavior: ScrollBehavior }) {
        this.scrollToCalls.push(opts)
      },
    }
    applyChatScroll(scroller)
    assert.equal(scroller.scrollTop, 800)
    assert.equal(scroller.scrollToCalls.length, 0)

    applyChatScroll(scroller, 'smooth')
    assert.deepEqual(scroller.scrollToCalls, [
      { top: 800, behavior: 'smooth' },
    ])
  })

  it('is a no-op when the end sentinel is missing', () => {
    scrollChatToLatest(null)
    assert.equal(scrollProcessModalToLatest(null), false)
  })

  it('treats the tail as near-bottom within the slack, not beyond it', () => {
    const box = { scrollHeight: 800, scrollTop: 800 - 200, clientHeight: 200 }
    assert.equal(isNearScrollBottom(box, NEAR_SCROLL_BOTTOM_PX), true)
    box.scrollTop = 800 - 200 - NEAR_SCROLL_BOTTOM_PX
    assert.equal(isNearScrollBottom(box, NEAR_SCROLL_BOTTOM_PX), true)
    box.scrollTop = 800 - 200 - NEAR_SCROLL_BOTTOM_PX - 1
    assert.equal(isNearScrollBottom(box, NEAR_SCROLL_BOTTOM_PX), false)
  })

  it('scrolls the process log inside modal, making stage, or process drawer', () => {
    const src = readFileSync(join(here, 'scrollChatToLatest.ts'), 'utf8')
    const fn = src.slice(src.indexOf('export function scrollProcessModalToLatest'))
    assert.match(
      src,
      /PROCESS_MODAL_SCROLL_PARENT_SELECTOR =\s*'\.modal-body, \.studio-create-stage-making, \.studio-create-drawer-body, \.studio-create-process-scroll'/,
    )
    assert.match(src, /CHAT_SCROLL_PARENT_SELECTOR =\s*'[^']*studio-create-stage-making/)
    assert.match(fn, /endEl\.closest\(PROCESS_MODAL_SCROLL_PARENT_SELECTOR\)/)
    assert.match(fn, /if \(!scroller\) return false/)
    assert.doesNotMatch(fn, /scrollIntoView/)
    assert.doesNotMatch(fn, /CHAT_SCROLL_PARENT_SELECTOR/)

    const orphan = { closest: () => null } as unknown as HTMLElement
    assert.equal(scrollProcessModalToLatest(orphan), false)

    const body = {
      scrollHeight: 900,
      scrollTop: 0,
      closest() {
        return this
      },
    }
    const end = {
      closest: () => body,
    } as unknown as HTMLElement
    assert.equal(scrollProcessModalToLatest(end), true)
    assert.equal(body.scrollTop, 900)
  })

  it('scrolls a running inline process inside its cap and only follows the outer stage at the bottom', () => {
    const src = readFileSync(join(here, 'scrollChatToLatest.ts'), 'utf8')
    assert.match(
      src,
      /INLINE_PROCESS_SCROLL_SELECTOR = '\.studio-im-inline-scroll'/,
    )
    const stage = { scrollHeight: 2000, scrollTop: 400, clientHeight: 500, dataset: { readingHistory: "false" } }
    const inline = { scrollHeight: 800, scrollTop: 10, clientHeight: 192 }
    const end = {
      closest(selector: string) {
        if (selector.includes('studio-im-inline-scroll')) return inline
        if (selector.includes('studio-create-stage-making')) return stage
        return null
      },
    } as unknown as HTMLElement

    assert.equal(
      scrollRunningProcess(end, { inline: true, outer: true }),
      true,
    )
    assert.equal(inline.scrollTop, 800)
    assert.equal(stage.scrollTop, 2000)

    stage.dataset.readingHistory = 'true'
    stage.scrollTop = 120
    scrollRunningProcess(end, { inline: true, outer: true })
    assert.equal(stage.scrollTop, 120)
    stage.dataset.readingHistory = 'false'
    inline.scrollTop = 40
    stage.scrollTop = 120
    assert.equal(
      scrollRunningProcess(end, { inline: false, outer: false }),
      true,
    )
    assert.equal(inline.scrollTop, 40)
    assert.equal(stage.scrollTop, 120)

    scrollRunningProcess(end, { inline: true, outer: false })
    assert.equal(inline.scrollTop, 800)
    assert.equal(stage.scrollTop, 120)
  })

  it('keeps a modal process on the modal scroller when there is no inline cap', () => {
    const modal = { scrollHeight: 640, scrollTop: 0, clientHeight: 320 }
    const end = {
      closest(selector: string) {
        if (selector.includes('is-inline')) return null
        if (selector.includes('modal-body')) return modal
        return null
      },
    } as unknown as HTMLElement
    assert.equal(
      scrollRunningProcess(end, { inline: true, outer: false }),
      false,
    )
    assert.equal(modal.scrollTop, 0)
    assert.equal(
      scrollRunningProcess(end, { inline: true, outer: true }),
      true,
    )
    assert.equal(modal.scrollTop, 640)
  })

  it('opens the dock sheet on the latest messages', () => {
    const panel = readFileSync(join(here, 'StudioModifyPanel.tsx'), 'utf8')
    assert.match(panel, /scrollChatToLatest/)
    assert.match(panel, /useLayoutEffect/)
    assert.match(panel, /if \(!showSheet\) return/)
    const view = readStudioViewSource()
    assert.match(view, /scrollChatToLatest/)
    assert.match(view, /\[app\.messages, chatOpen\]/)
  })
})
