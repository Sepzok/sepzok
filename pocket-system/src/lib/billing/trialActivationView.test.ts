import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  acceptTrialActivationPreview,
  trialActivationErrorKey,
  trialCyclePhrase,
  trialPlanPhrase,
  trialRowMode,
  watchTrialPreview,
  type TrialPreviewState,
} from './trialActivationView.ts'

const preview = {
  trialing: true as const,
  planId: 'pro',
  daysRemaining: 3,
  amount: '10.00',
  currency: 'USD',
  interval: 'month' as const,
  frequency: 1,
  consentPending: false,
}

describe('trial activation row', () => {
  it('refreshes the same account on return and ignores a late portal preview', async () => {
    let onReturn: (() => void) | undefined
    let resolveOld!: (value: typeof preview) => void
    const old = new Promise<typeof preview>((resolve) => { resolveOld = resolve })
    const states: TrialPreviewState[] = []
    let calls = 0
    const watch = watchTrialPreview(
      () => ++calls === 1 ? old : Promise.resolve(preview),
      (next) => states.push(next),
      (cb) => {
        onReturn = cb
        return () => { onReturn = undefined }
      },
    )
    assert.ok(onReturn)
    await onReturn()
    resolveOld({ ...preview, consentPending: true })
    await old
    assert.deepEqual(states, [
      { phase: 'loading' },
      { phase: 'loading' },
      { phase: 'ready', preview },
    ])
    watch.dispose()
    assert.equal(onReturn, undefined)
  })

  it('requires a successful retry before offering checkout after failed or malformed reads', async () => {
    const states: TrialPreviewState[] = []
    let calls = 0
    const watch = watchTrialPreview(
      async () => {
        if (++calls === 1) throw new Error('offline')
        if (calls === 2) return { ...preview, amount: '' }
        return { trialing: false }
      },
      (next) => states.push(next),
      () => () => {},
    )
    await Promise.resolve()
    const failure = { phase: 'error', messageKey: 'settings.cloud.account.endTrialPreviewFail' }
    assert.deepEqual(states.at(-1), failure)
    await watch.refresh()
    assert.deepEqual(states.at(-1), failure)
    assert.ok(states.every((row) => row.phase !== 'ready'))
    await watch.refresh()
    assert.deepEqual(states.at(-1), { phase: 'ready', preview: { trialing: false } })
    watch.dispose()
  })

  it('discards responses after the account row unmounts', async () => {
    const states: TrialPreviewState[] = []
    const watch = watchTrialPreview(async () => preview, (next) => states.push(next), () => () => {})
    watch.dispose()
    await watch.refresh()
    assert.deepEqual(states, [{ phase: 'loading' }])
  })

  it('keeps subscribe until a trialing preview is ready', () => {
    assert.equal(trialRowMode(null), 'subscribe')
    assert.equal(trialRowMode({ trialing: false }), 'subscribe')
    assert.equal(trialRowMode(preview), 'activate')
    assert.equal(trialRowMode({ ...preview, consentPending: true }), 'consent')
  })

  it('does not treat a longer code as a known charge error', () => {
    assert.equal(trialActivationErrorKey({ code: 'payment_failed' }), 'settings.cloud.account.endTrialPayFailed')
    assert.equal(trialActivationErrorKey({ code: 'payment_failed_later' }), null)
    assert.equal(trialActivationErrorKey({ code: 'no_payment_method' }), 'settings.cloud.account.endTrialNoMethod')
    assert.equal(trialActivationErrorKey(new Error('x')), null)
  })

  it('names the billing cycle from the preview interval', () => {
    const t = (key: string, vars?: Record<string, string | number>) =>
      vars ? `${key}:${vars.count}` : key
    assert.equal(
      trialCyclePhrase('month', 1, t),
      'settings.cloud.account.endTrialPerMonth',
    )
    assert.equal(
      trialCyclePhrase('year', 1, t),
      'settings.cloud.account.endTrialPerYear',
    )
    assert.equal(
      trialCyclePhrase('month', 3, t),
      'settings.cloud.account.endTrialPerNMonth:3',
    )
  })

  it('names a known plan and rejects a preview that cannot be charged', () => {
    const t = (key: string) => key
    assert.equal(trialPlanPhrase('pro', t), 'studio.points.plan.pro')
    assert.equal(trialPlanPhrase('team', t), 'Team')
    assert.deepEqual(acceptTrialActivationPreview({ trialing: false }), { trialing: false })
    assert.throws(
      () => acceptTrialActivationPreview({ ...preview, amount: '' }),
      (err: unknown) =>
        Boolean(err && typeof err === 'object' && 'code' in err && err.code === 'preview_unavailable'),
    )
    assert.throws(
      () => acceptTrialActivationPreview({ ...preview, currency: 'usd' }),
      (err: unknown) =>
        Boolean(err && typeof err === 'object' && 'code' in err && err.code === 'preview_unavailable'),
    )
  })

  it('reloads the preview for the signed-in account and shows a charge failure in the confirm dialog', () => {
    const page = readFileSync(
      fileURLToPath(new URL('../../components/online-settings/TrialSubscribeRow.tsx', import.meta.url)),
      'utf8',
    )
    assert.match(page, /\[accountId\]/)
    assert.doesNotMatch(page, /billingKey|BillingAccessField|访问密钥/)
    const confirmAt = page.indexOf('confirmTestId="end-trial-confirm"')
    const afterConfirm = page.slice(confirmAt, confirmAt + 2200)
    assert.match(afterConfirm, /field-error/)
    assert.match(afterConfirm, /setTrialActivateError/)
  })

  it('charges only after the confirm control, on the existing subscribe row', () => {
    const page = readFileSync(
      fileURLToPath(new URL('../../components/online-settings/TrialSubscribeRow.tsx', import.meta.url)),
      'utf8',
    )
    const rowAt = page.indexOf("settings.cloud.account.checkout")
    const confirmAt = page.indexOf('confirmTestId="end-trial-confirm"')
    const activateAt = page.indexOf('activateTrialSubscription()')
    assert.ok(rowAt !== -1 && confirmAt > rowAt && activateAt > confirmAt)
    const rowClick = page.slice(rowAt, confirmAt)
    assert.equal(rowClick.includes('activateTrialSubscription'), false)
    assert.match(rowClick, /setTrialConfirmOpen\(true\)/)
    assert.match(rowClick, /trialPreviewPhase !== 'ready'/)
    assert.match(rowClick, /trialPreviewPhase === 'error'[\s\S]*?refresh\(\)\s+return\s+\}/)
    assert.ok(rowClick.indexOf("trialPreviewPhase !== 'ready'") < rowClick.indexOf('openSubscribe()'))
  })
})
