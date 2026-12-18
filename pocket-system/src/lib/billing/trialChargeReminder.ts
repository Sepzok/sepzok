/** Last 48 hours of a card trial. Paddle emails "Trial ending soon" only when the trial is longer than 7 days. */
export const TRIAL_CHARGE_REMINDER_WINDOW_MS = 48 * 60 * 60 * 1000

/**
 * True while a stored trial charge time is still ahead and inside the reminder window.
 * A missing or past timestamp stays quiet; the caller does not invent a date.
 */
export function trialChargeReminderDue(
  trialEndsAt: number | null | undefined,
  now: number,
): boolean {
  if (typeof trialEndsAt !== 'number' || !Number.isFinite(trialEndsAt)) return false
  if (typeof now !== 'number' || !Number.isFinite(now)) return false
  const left = trialEndsAt - now
  return left > 0 && left <= TRIAL_CHARGE_REMINDER_WINDOW_MS
}
