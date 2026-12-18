import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  TRIAL_CHARGE_REMINDER_WINDOW_MS,
  trialChargeReminderDue,
} from './trialChargeReminder.ts'

const END = Date.parse('2026-09-28T10:00:00.000Z')

describe('trialChargeReminderDue', () => {
  it('shows only in the last 48 hours before the stored charge time', () => {
    assert.equal(trialChargeReminderDue(END, END - TRIAL_CHARGE_REMINDER_WINDOW_MS), true)
    assert.equal(trialChargeReminderDue(END, END - 60 * 60 * 1000), true)
    assert.equal(
      trialChargeReminderDue(END, END - TRIAL_CHARGE_REMINDER_WINDOW_MS - 1),
      false,
    )
    assert.equal(trialChargeReminderDue(END, END), false)
    assert.equal(trialChargeReminderDue(END, END + 1), false)
  })

  it('stays quiet when the charge time is missing', () => {
    assert.equal(trialChargeReminderDue(null, END), false)
    assert.equal(trialChargeReminderDue(undefined, END), false)
    assert.equal(trialChargeReminderDue(Number.NaN, END), false)
  })
})
