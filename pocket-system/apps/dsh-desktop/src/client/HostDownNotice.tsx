import { useEffect, useState } from 'react'
import { HostStartPanel } from '../../../shared/HostStartPanel.tsx'
import { probeSepzokHost } from '../../../shared/sepzokHostGate.mjs'
import { getHostBase } from './bridgeClient.ts'
import { useT } from './i18n.ts'

const WINDOW_MS = 1500

/**
 * Host-down stays on screen until a probe succeeds. Opening the rail again
 * does not clear it while the host is still down.
 */
export function HostDownNotice({ onStarted }: { onStarted?: () => void } = {}) {
  const t = useT()
  const [down, setDown] = useState(false)

  useEffect(() => {
    let cancelled = false
    const base = getHostBase()
    const started = Date.now()
    async function run() {
      while (!cancelled && Date.now() - started < WINDOW_MS) {
        const state = await probeSepzokHost(base)
        if (cancelled) return
        if (state === 'up') {
          setDown(false)
          return
        }
        await new Promise((r) => setTimeout(r, 350))
      }
      if (!cancelled) setDown(true)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [])

  if (!down) return null
  return (
    <HostStartPanel
      status={t('error.hostDown')}
      startLabel={t('chrome.startHost')}
      failLabel={t('chrome.startHostFailed')}
      hostBase={getHostBase()}
      onStarted={() => {
        setDown(false)
        onStarted?.()
      }}
    />
  )
}
