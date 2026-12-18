import { useState } from 'react'
import {
  HOST_START_FAILED,
  probeSepzokHost,
  startSepzokHost,
} from './sepzokHostGate.mjs'

type Props = {
  status: string
  startLabel: string
  failLabel: string
  hostBase: string
  onStarted?: () => void
  testId?: string
}

/** Start entry for the single Vite host. No fetch dump, no second task. */
export function HostStartPanel({
  status,
  startLabel,
  failLabel,
  hostBase,
  onStarted,
  testId = 'host-down-notice',
}: Props) {
  const [starting, setStarting] = useState(false)
  const [fail, setFail] = useState('')

  async function onStart() {
    setStarting(true)
    setFail('')
    try {
      await startSepzokHost()
      const state = await probeSepzokHost(hostBase)
      if (state !== 'up') {
        setFail(failLabel)
        return
      }
      onStarted?.()
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code || '')
          : ''
      if (code === HOST_START_FAILED && err instanceof Error && err.message.trim()) {
        setFail(err.message.trim())
        return
      }
      setFail(failLabel)
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="sepzok-host-start" data-testid={testId}>
      <p className="sepzok-host-start-status">{status}</p>
      {fail ? (
        <p className="sepzok-host-start-fail" role="alert" data-testid="host-down-start-fail">
          {fail}
        </p>
      ) : null}
      <button
        type="button"
        className="sepzok-host-start-btn"
        data-testid="host-down-start"
        disabled={starting}
        onClick={() => void onStart()}
      >
        {startLabel}
      </button>
    </div>
  )
}
