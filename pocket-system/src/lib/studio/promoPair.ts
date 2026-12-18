/**
 * 做同款 card pair: 购物清单 can push a priced row into 记花销.
 *
 * The recorded 购物清单 is a complete app on its own. It connects to 记花销 by the
 * package key the recorded 记花销 declares, resolved from the library when it calls,
 * so install order does not matter and 记花销 can be added or deleted at any time.
 * Without 记花销 the list works as a plain list: it never builds a second ledger
 * app inside the list app (one card, one app), and the link is optional, so opening
 * the list never asks for a grant and a missing 记花销 is not an error.
 *
 * Two routes cross the pair, both read from the recorded 记花销 fixture (no second
 * table of ids): the one quick action the list pushes a row through, and the one
 * answering input port the list asks for this week's total. Quick actions are
 * one-way; the answering port is how a number comes back.
 */
import type { CreateReplayFixture } from './createReplayTypes.ts'

/**
 * The list is recorded against the recorded 记花销 by its package key, so the same
 * recorded app works with whichever copy of 记花销 is on the device. A test locks
 * this value to the key the recorded 记花销 declares.
 */
export const PROMO_LEDGER_CONNECTION_ID = 'pkg:ledger.spend'
export const PROMO_LEDGER_REPLAY_ID = 'promo-s3-ledger'

type MetaArgs = {
  quickActions?: Array<{ id?: unknown }>
  ports?: Array<{ id?: unknown; direction?: unknown; payloadType?: unknown; handler?: unknown }>
}

function metaCalls(fixture: CreateReplayFixture): MetaArgs[] {
  const out: MetaArgs[] = []
  const visit = (tools: Array<Record<string, unknown>> | undefined) => {
    for (const tool of tools ?? []) {
      if (tool.name !== 'set_meta') continue
      let args = tool.arguments as unknown
      if (typeof args === 'string') {
        try {
          args = JSON.parse(args)
        } catch {
          continue
        }
      }
      if (args && typeof args === 'object') out.push(args as MetaArgs)
    }
  }
  for (const phase of ['layout', 'layoutIterate', 'fill', 'fillIterate'] as const) {
    const block = fixture[phase] as
      | { completions?: Array<{ tools?: Array<Record<string, unknown>> }> }
      | undefined
    for (const completion of block?.completions ?? []) visit(completion.tools)
  }
  for (const turn of fixture.promo?.turns ?? []) {
    visit(turn.toolCalls as Array<Record<string, unknown>> | undefined)
  }
  return out
}

/**
 * Last set_meta that names quickActions / ports wins as a whole list. Earlier
 * rounds often rename the one receiving action; stacking every id would look
 * like two actions on one finished app.
 */
function lastMetaList<T>(
  ledger: CreateReplayFixture,
  key: 'quickActions' | 'ports',
): T[] {
  let last: T[] = []
  for (const args of metaCalls(ledger)) {
    if (!Object.prototype.hasOwnProperty.call(args, key)) continue
    const value = args[key]
    if (Array.isArray(value)) last = value as T[]
  }
  return last
}

/** The one action id the recorded 记花销 declares. Throws when the recording does not declare exactly one. */
export function promoLedgerActionId(ledger: CreateReplayFixture): string {
  const ids = lastMetaList<{ id?: unknown }>(ledger, 'quickActions')
    .map((qa) => (typeof qa?.id === 'string' ? qa.id.trim() : ''))
    .filter(Boolean)
  if (ids.length !== 1) {
    throw new Error(
      `promo pair: ${ledger.id} must declare exactly one quick action, got ${ids.join(',') || 'none'}`,
    )
  }
  return ids[0]
}

/**
 * The one answering port the recorded 记花销 declares: a data input port with a handler.
 * (Its text input port with a handler only consumes what is sent; it does not answer a query.)
 */
export function promoLedgerAnswerId(ledger: CreateReplayFixture): string {
  const ids = lastMetaList<{
    id?: unknown
    direction?: unknown
    payloadType?: unknown
    handler?: unknown
  }>(ledger, 'ports')
    .map((port) => {
      const id = typeof port?.id === 'string' ? port.id.trim() : ''
      if (id && port.direction === 'input' && port.payloadType === 'data' && port.handler) {
        return id
      }
      return ''
    })
    .filter(Boolean)
  if (ids.length !== 1) {
    throw new Error(
      `promo pair: ${ledger.id} must declare exactly one answering port, got ${ids.join(',') || 'none'}`,
    )
  }
  return ids[0]
}
