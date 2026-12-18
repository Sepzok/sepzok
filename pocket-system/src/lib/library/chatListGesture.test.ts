import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readLibraryViewSource } from '../../../scripts/lib/read-app-source.mjs'
import {
  CHAT_SWIPE_ACTION_WIDTH,
  classifyChatSwipeAxis,
  clampChatSwipeX,
  resolveChatsListGesture,
  snapChatSwipeOpen,
} from './chatListGesture.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('chatListGesture', () => {
  it('locks horizontal only after the slop, and prefers the larger axis', () => {
    assert.equal(classifyChatSwipeAxis(4, 3), 'none')
    assert.equal(classifyChatSwipeAxis(-24, 6), 'x')
    assert.equal(classifyChatSwipeAxis(-8, 30), 'y')
  })

  it('clamps reveal to the delete action width and never swipes right', () => {
    assert.equal(clampChatSwipeX(20), 0)
    assert.equal(clampChatSwipeX(-24), -24)
    assert.equal(clampChatSwipeX(-400), -CHAT_SWIPE_ACTION_WIDTH)
  })

  it('snaps open once the finger has revealed enough of delete', () => {
    assert.equal(snapChatSwipeOpen(-10), false)
    assert.equal(snapChatSwipeOpen(-36), true)
    assert.equal(snapChatSwipeOpen(-CHAT_SWIPE_ACTION_WIDTH), true)
  })

  it('chats: tap opens, long-press opens the delete sheet, select toggles', () => {
    assert.equal(
      resolveChatsListGesture({ selectMode: false, kind: 'tap' }),
      'primary',
    )
    assert.equal(
      resolveChatsListGesture({ selectMode: false, kind: 'long-press' }),
      'open-sheet',
    )
    assert.equal(
      resolveChatsListGesture({ selectMode: true, kind: 'tap' }),
      'toggle',
    )
    assert.equal(
      resolveChatsListGesture({ selectMode: true, kind: 'long-press' }),
      'ignore',
    )
  })

  it('chats list wires swipe delete, long-press sheet, and edit — not the apps dump', () => {
    const view = readLibraryViewSource()
    const shelf = read('../../views/library/LibraryAppsShelf.tsx')
    const row = read('../../views/library/AppListRow.tsx')
    assert.match(view, /resolveChatsListGesture/)
    assert.match(view, /library\.chats\.delete/)
    assert.match(view, /library\.chats\.edit/)
    assert.match(view, /dest === 'open-sheet'/)
    assert.match(view, /isChats\s*\n\s*\?\s*\[/)
    assert.match(view, /doArchive\(\[actionApp\.id\], true\)/)
    assert.match(shelf, /chats-batch-bar/)
    assert.match(shelf, /onDeleteChat\(\[\.\.\.selectedIds\]\)/)
    assert.match(shelf, /library\.chats\.delete/)
    assert.match(row, /host-row-swipe-delete/)
    assert.match(row, /onDelete/)
    const swipe = read('../useChatRowSwipe.ts')
    assert.match(
      swipe,
      /axis !== 'x'\) return[\s\S]*setPointerCapture/s,
    )
    assert.match(view, /fabShown=\{selectMode && !showingDetail && !isChats\}/)
    assert.match(
      readFileSync(join(here, '../../home-customize/HomeCustomizeLayer.tsx'), 'utf8'),
      /apps-organize-fab/,
    )
  })
})
