/** Contract 7.5: the domestic pay ticket that binds a purchase to this signed-in account. */
export type PayTicket = { ticket: string; expiresAt: number }

/** Strict parse. Missing or mistyped fields throw. */
export function parsePayTicket(raw: unknown): PayTicket {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('pay-ticket: invalid body')
  }
  const o = raw as Record<string, unknown>
  if (typeof o.ticket !== 'string' || !o.ticket) {
    throw new Error('pay-ticket: invalid ticket')
  }
  if (typeof o.expiresAt !== 'number' || !Number.isFinite(o.expiresAt)) {
    throw new Error('pay-ticket: invalid expiresAt')
  }
  return { ticket: o.ticket, expiresAt: o.expiresAt }
}
