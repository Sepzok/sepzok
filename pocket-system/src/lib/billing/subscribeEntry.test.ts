import assert from 'node:assert/strict'
import fs from 'node:fs'
import { describe, it } from 'node:test'
import { openSubscribe, subscribeAvailableOnBuild, type SubscribeDeps } from './subscribeEntry.ts'

function deps(over: Partial<SubscribeDeps> = {}) {
  const calls = { ticket: 0, plugin: [] as string[], external: 0, store: 0 }
  const d: SubscribeDeps = {
    domesticAvailable: () => true,
    createPayTicket: async () => {
      calls.ticket += 1
      return { ticket: 'tkt.sig' }
    },
    openDomesticPricing: (ticket) => {
      calls.plugin.push(ticket)
      return true
    },
    storeAvailable: async () => false,
    openStoreCheckout: async () => {
      calls.store += 1
      return { kind: 'opened' }
    },
    externalCheckout: async () => {
      calls.external += 1
      return { kind: 'opened' }
    },
    ...over,
  }
  return { d, calls }
}

describe('openSubscribe', () => {
  it('domestic: fetches a ticket, then opens the plugin with it', async () => {
    const { d, calls } = deps()
    assert.deepEqual(await openSubscribe(d), { kind: 'opened' })
    assert.equal(calls.ticket, 1)
    assert.deepEqual(calls.plugin, ['tkt.sig'])
    assert.equal(calls.external, 0)
    assert.equal(calls.store, 0)
  })

  it('domestic: a ticket failure returns failed and never calls the plugin', async () => {
    const boom = new Error('network down')
    const { d, calls } = deps({
      createPayTicket: async () => {
        throw boom
      },
    })
    const out = await openSubscribe(d)
    assert.equal(out.kind, 'failed')
    assert.equal((out as { error: unknown }).error, boom)
    assert.deepEqual(calls.plugin, [])
  })

  it('account and points pages open subscribe without a youth gate', () => {
    const account = [
      fs.readFileSync(new URL('../../components/online-settings/OnlineAccountPage.tsx', import.meta.url), 'utf8'),
      fs.readFileSync(new URL('../../components/online-settings/AccountSignedInPanel.tsx', import.meta.url), 'utf8'),
      fs.readFileSync(new URL('../../components/online-settings/AccountAuthFooter.tsx', import.meta.url), 'utf8'),
    ].join('\n')
    const points = fs.readFileSync(
      new URL(
        '../../../plugins/points-quota/web/components/QuotaTopUpSheet.tsx',
        import.meta.url,
      ),
      'utf8',
    )
    const kernelEntry = fs.readFileSync(
      new URL('../../components/QuotaTopUpSheet.tsx', import.meta.url),
      'utf8',
    )
    assert.match(account, /domesticPayAvailable\(\) \?/)
    assert.equal(account.includes('youthModeEnabled'), false)
    assert.match(points, /openSubscribe\(\)/)
    assert.equal(points.includes('youthModeEnabled'), false)
    assert.match(
      kernelEntry,
      /^export \{ QuotaTopUpSheet \} from '\.\/QuotaTopUpSheetAbsent\.tsx'\s*$/,
    )
    assert.equal(kernelEntry.includes('openSubscribe'), false)
    assert.equal(kernelEntry.includes('youthModeEnabled'), false)
  })

  it('domestic: the plugin refusing to open is failed', async () => {
    const { d } = deps({ openDomesticPricing: () => false })
    const out = await openSubscribe(d)
    assert.equal(out.kind, 'failed')
  })

  it('store: domestic wins when both are available', async () => {
    const { d, calls } = deps({ storeAvailable: async () => true })
    assert.deepEqual(await openSubscribe(d), { kind: 'opened' })
    assert.equal(calls.ticket, 1)
    assert.equal(calls.store, 0)
    assert.equal(calls.external, 0)
  })

  it('store: opens store checkout and skips external checkout', async () => {
    const { d, calls } = deps({
      domesticAvailable: () => false,
      storeAvailable: async () => true,
    })
    assert.deepEqual(await openSubscribe(d), { kind: 'opened' })
    assert.equal(calls.ticket, 0)
    assert.equal(calls.store, 1)
    assert.equal(calls.external, 0)
  })

  it('external: delegates to externalCheckout', async () => {
    const { d, calls } = deps({ domesticAvailable: () => false })
    assert.deepEqual(await openSubscribe(d), { kind: 'opened' })
    assert.equal(calls.ticket, 0)
    assert.equal(calls.store, 0)
    assert.equal(calls.external, 1)
  })

  it('default build exposes no purchase entry', async () => {
    assert.equal(await subscribeAvailableOnBuild(), false)
  })

  it('external: failed from plugin', async () => {
    const { d } = deps({
      domesticAvailable: () => false,
      externalCheckout: async () => ({
        kind: 'failed',
        error: new Error('链接打开失败'),
      }),
    })
    const out = await openSubscribe(d)
    assert.equal(out.kind, 'failed')
    assert.equal((out as { error: Error }).error.message, '链接打开失败')
  })
})

it('passes the selected tier to the store and preserves confirmed grants only', async () => {
  const selection = { planId: 'pro', signal: new AbortController().signal }
  const { d, calls } = deps({
    domesticAvailable: () => false,
    storeAvailable: async () => true,
    openStoreCheckout: async (input) => {
      assert.equal(input, selection)
      return { kind: 'opened', granted: true }
    },
  })
  assert.deepEqual(await openSubscribe(d, selection), { kind: 'opened', granted: true })
  d.storeAvailable = async () => false
  assert.equal((await openSubscribe(d, selection)).kind, 'failed')
  assert.equal(calls.external, 0)
})
