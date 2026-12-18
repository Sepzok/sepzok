import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isFieldSubmitEnter } from './imeConfirmEnter.ts'

describe('isFieldSubmitEnter', () => {
  it('lets IME confirm / composition Enter through', () => {
    assert.equal(
      isFieldSubmitEnter({
        key: 'Enter',
        keyCode: 13,
        nativeEvent: { isComposing: true },
      }),
      false,
    )
    assert.equal(
      isFieldSubmitEnter({ key: 'Enter', keyCode: 229 }),
      false,
    )
    assert.equal(
      isFieldSubmitEnter({ key: 'Enter', isComposing: true, keyCode: 13 }),
      false,
    )
  })

  it('submits only a real Enter after composition has ended', () => {
    assert.equal(
      isFieldSubmitEnter({
        key: 'Enter',
        keyCode: 13,
        nativeEvent: { isComposing: false },
      }),
      true,
    )
    assert.equal(isFieldSubmitEnter({ key: 'a', keyCode: 65 }), false)
  })
})
