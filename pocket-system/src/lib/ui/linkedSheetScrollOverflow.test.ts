import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isLinkedSheetScrollOverflowing,
  syncLinkedSheetScrollOverflowClass,
} from './linkedSheetScrollOverflow.ts'

describe('linkedSheetScrollOverflow', () => {
  it('is false when content fits', () => {
    assert.equal(
      isLinkedSheetScrollOverflowing({ scrollHeight: 200, clientHeight: 200 }),
      false,
    )
    assert.equal(
      isLinkedSheetScrollOverflowing({ scrollHeight: 199, clientHeight: 200 }),
      false,
    )
  })

  it('is true when content exceeds the viewport', () => {
    assert.equal(
      isLinkedSheetScrollOverflowing({ scrollHeight: 320, clientHeight: 200 }),
      true,
    )
  })

  it('toggles is-overflowing on the element', () => {
    const el = {
      scrollHeight: 400,
      clientHeight: 200,
      classList: {
        has: false as boolean,
        toggle(name: string, force?: boolean) {
          assert.equal(name, 'is-overflowing')
          this.has = Boolean(force)
        },
      },
    }
    assert.equal(
      syncLinkedSheetScrollOverflowClass(el as unknown as HTMLElement),
      true,
    )
    assert.equal(el.classList.has, true)
    el.scrollHeight = 180
    assert.equal(
      syncLinkedSheetScrollOverflowClass(el as unknown as HTMLElement),
      false,
    )
    assert.equal(el.classList.has, false)
  })
})
