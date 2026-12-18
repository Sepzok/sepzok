import { t } from '../i18n/runtime.ts'
import {
  ACTION_PROVIDE_CONNECTION_PLACEHOLDER,
  CREATE_ACTION_INVOKE_FIXTURE,
  CREATE_ACTION_PROVIDE_FIXTURE,
} from './fixtures/create-action-pair.ts'
import { CREATE_EXPENSE_FIXTURE, CREATE_REMIX_FIXTURE } from './fixtures/create-expense.ts'
import { CREATE_VOXEL_FIXTURE } from './fixtures/create-voxel.ts'
import { assertPromoReplayUsage } from './promoReplayCapture.ts'
import { getLocale } from '../i18n/runtime.ts'
import type { CreateReplayFixture } from './createReplayTypes.ts'

export const CREATE_REPLAY_QUERY = 'pocket-create-replay'
export const CREATE_REPLAY_PLUGIN_ID = 'create-replay-llm'

export { ACTION_PROVIDE_CONNECTION_PLACEHOLDER }

const FIXTURES: Record<string, CreateReplayFixture> = {
  'expense-v1': CREATE_EXPENSE_FIXTURE,
  'remix-v1': CREATE_REMIX_FIXTURE,
  'voxel-v1': CREATE_VOXEL_FIXTURE,
  'action-provide-v1': CREATE_ACTION_PROVIDE_FIXTURE,
  'action-invoke-v1': CREATE_ACTION_INVOKE_FIXTURE,
}

const PROVIDE_CONNECTION_ID_RE = /^light:[A-Za-z0-9._-]+$/

export function fixtureNeedsProvideConnection(fixture: CreateReplayFixture): boolean {
  return JSON.stringify(fixture).includes(ACTION_PROVIDE_CONNECTION_PLACEHOLDER)
}

export function withActionInvokeProvideConnection(
  fixture: CreateReplayFixture,
  provideConnectionId: string,
): CreateReplayFixture {
  const id = String(provideConnectionId || '').trim()
  if (!PROVIDE_CONNECTION_ID_RE.test(id)) {
    throw new Error('create-replay: provideConnectionId must be light:<id>')
  }
  const raw = JSON.stringify(fixture)
  if (!raw.includes(ACTION_PROVIDE_CONNECTION_PLACEHOLDER)) {
    throw new Error(`create-replay: ${fixture.id} has no provide connection placeholder`)
  }
  return JSON.parse(
    raw.split(ACTION_PROVIDE_CONNECTION_PLACEHOLDER).join(id),
  ) as CreateReplayFixture
}

export function loadCreateReplayFixture(id: string): CreateReplayFixture {
  const row = FIXTURES[id]
  if (!row) throw new Error(`unknown create replay: ${id}`)
  return row
}

export function listCreateReplayIds(): string[] {
  return Object.keys(FIXTURES)
}

const PROMO_REPLAY_LOADERS: Record<
  'zh-CN' | 'en',
  Record<string, () => Promise<{ default: CreateReplayFixture }>>
> = {
  'zh-CN': {
    'promo-s1-rest': () => import('./fixtures/promo/promo-s1-rest.ts'),
    'promo-s2-whack': () => import('./fixtures/promo/promo-s2-whack.ts'),
    'promo-s3-ledger': () => import('./fixtures/promo/promo-s3-ledger.ts'),
    'promo-s4-list': () => import('./fixtures/promo/promo-s4-list.ts'),
  },
  en: {
    'promo-s1-rest': () => import('./fixtures/promo/en/promo-s1-rest.ts'),
    'promo-s2-whack': () => import('./fixtures/promo/en/promo-s2-whack.ts'),
    'promo-s3-ledger': () => import('./fixtures/promo/en/promo-s3-ledger.ts'),
    'promo-s4-list': () => import('./fixtures/promo/en/promo-s4-list.ts'),
  },
}

export async function loadPromoReplayFixture(id: string): Promise<CreateReplayFixture> {
  const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
  const load = PROMO_REPLAY_LOADERS[locale][id]
  if (!load) throw new Error(t('chrome.remix.missingId', { id }))
  let fixture: CreateReplayFixture
  try {
    fixture = JSON.parse(JSON.stringify((await load()).default)) as CreateReplayFixture
  } catch (err) {
    const message = err instanceof Error ? err.message : ''
    throw new Error(
      message
        ? t('chrome.remix.missingDetail', { id, message })
        : t('chrome.remix.missingId', { id }),
    )
  }
  if (!fixture?.promo) throw new Error(t('chrome.remix.missingId', { id }))
  assertPromoReplayUsage({
    turns: fixture.promo.turns,
    totals: fixture.promo.totals,
    upstream: fixture.promo.upstream,
  })
  return fixture
}

export function readCreateReplayQuery(
  search = typeof location !== 'undefined' ? location.search : '',
): string | null {
  const raw = new URLSearchParams(
    search.startsWith('?') ? search : `?${search}`,
  ).get(CREATE_REPLAY_QUERY)
  const id = raw?.trim() ?? ''
  return id && FIXTURES[id] ? id : null
}
