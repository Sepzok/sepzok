import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatAccountLabel } from './accountLabel.ts'

describe('formatAccountLabel', () => {
  it('prefers displayName over phone and synthetic email', () => {
    assert.equal(
      formatAccountLabel({
        displayName: '阿饼',
        phone: '+8613600136001',
        email: 'p13600136001@phone.local',
      }),
      '阿饼',
    )
  })

  it('masks +86 and national numbers the same way', () => {
    assert.equal(
      formatAccountLabel({
        displayName: '',
        phone: '+8613600136001',
        email: 'p13600136001@phone.local',
      }),
      '136****6001',
    )
    assert.equal(
      formatAccountLabel({
        phone: '13600136001',
        email: 'p13600136001@phone.local',
      }),
      '136****6001',
    )
  })

  it('masks a stale cache that only has the synthetic email', () => {
    assert.equal(
      formatAccountLabel({ email: 'p13600136001@phone.local' }),
      '136****6001',
    )
  })

  it('keeps a real email and never returns synthetic identifiers', () => {
    assert.equal(formatAccountLabel({ email: 'a@b.c' }), 'a@b.c')
    const label = formatAccountLabel({
      email: 'p13600136001@phone.local',
    })
    assert.doesNotMatch(label, /@phone\.local/)
    assert.doesNotMatch(label, /^p1\d{10}$/)
    assert.equal(label, '136****6001')
  })
})
