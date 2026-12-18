import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  listAvailableEarnSources,
  listEarnSources,
  registerEarnSource,
  resetEarnSourcesForTests,
  type EarnContext,
  type EarnSource,
} from './earnSources.ts'

const CTX: EarnContext = { appId: null, loggedIn: true, goLogin: () => {}, platform: 'web' }

function source(id: string, over: Partial<EarnSource> = {}): EarnSource {
  return {
    id,
    label: id,
    available: () => true,
    run: async () => 'credited',
    ...over,
  }
}

describe('earn sources registry', () => {
  afterEach(() => {
    resetEarnSourcesForTests()
  })

  it('is empty until a plugin registers a source', () => {
    assert.deepEqual(listEarnSources(), [])
    assert.deepEqual(listAvailableEarnSources(CTX), [])
  })

  it('lists sources in registration order', () => {
    registerEarnSource(source('b'))
    registerEarnSource(source('a'))
    assert.deepEqual(
      listEarnSources().map((s) => s.id),
      ['b', 'a'],
    )
  })

  it('rejects a duplicate id instead of replacing the first source', () => {
    const first = source('dup', { label: 'first' })
    registerEarnSource(first)
    assert.throws(() => registerEarnSource(source('dup', { label: 'second' })), /already registered: dup/)
    assert.deepEqual(listEarnSources(), [first])
  })

  it('rejects an empty id', () => {
    assert.throws(() => registerEarnSource(source('')), /id is required/)
    assert.deepEqual(listEarnSources(), [])
  })

  it('filters by available(ctx) and hands the same ctx to it', () => {
    const seen: EarnContext[] = []
    registerEarnSource(source('on'))
    registerEarnSource(
      source('off', {
        available: (ctx) => {
          seen.push(ctx)
          return false
        },
      }),
    )
    assert.deepEqual(
      listAvailableEarnSources(CTX).map((s) => s.id),
      ['on'],
    )
    assert.deepEqual(seen, [CTX])
  })

  it('keeps run() results as the source reports them', async () => {
    registerEarnSource(source('login', { run: async () => 'login' }))
    const [only] = listEarnSources()
    assert.equal(await only!.run(CTX), 'login')
  })
})
