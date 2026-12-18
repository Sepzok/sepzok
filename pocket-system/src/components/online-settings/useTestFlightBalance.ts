import { appleEnvironment } from '../../lib/billing/appleEnvironment.ts'
import { useEffect, useState } from 'react'
import { getCloudSessionToken, loadCachedCloudAccount, subscribeCloudSession } from '../../lib/cloud/index.ts'
import { productionStore, storeGranted, appleStoreBuild, watchTestBalance, type BalanceView } from '../../lib/billing/testFlightBalance.ts'

const official: BalanceView = { kind: 'official' }
const loading: BalanceView = { kind: 'loading' }

export function useTestFlightBalance(accountId: string | null) {
  const [state, setState] = useState<{ id: string; view: BalanceView }>()
  const [attempt, setAttempt] = useState(0)
  const id = appleStoreBuild ? accountId : null
  useEffect(() => {
    if (!id) {
      setState(undefined)
      return
    }
    setState({ id, view: loading })
    const watcher = watchTestBalance(async signal => {
      if (await appleEnvironment(window, signal) === 'Production') return productionStore
      const { businessApi } = await import('../../lib/cloud/providers/api-client.ts')
      if (signal.aborted || !getCloudSessionToken() || loadCachedCloudAccount()?.id !== id) {
        throw new Error('Account changed')
      }
      return businessApi('account', '/v1/store/apple/sandbox/balance', {
        signal, cache: 'no-store',
      })
    }, view => setState({ id, view }))
    const refresh = () => { void watcher.refresh() }
    const visible = () => { if (!document.hidden) refresh() }
    const unsubscribe = subscribeCloudSession(() => {
      setState(undefined)
      refresh()
    })
    window.addEventListener(storeGranted, refresh)
    window.addEventListener('focus', visible)
    document.addEventListener('visibilitychange', visible)
    refresh()
    return () => {
      watcher.stop()
      unsubscribe()
      window.removeEventListener(storeGranted, refresh)
      window.removeEventListener('focus', visible)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [id, attempt])
  return {
    view: !id ? official : state?.id === id ? state.view : loading,
    retry: () => setAttempt(n => n + 1),
  }
}
