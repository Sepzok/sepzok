import { useEffect, useState } from 'react'
import { isHostUiHot } from '../lib/hostUiLane.ts'
import { createPortal } from 'react-dom'
import { isNativeShell } from '../lib/a2hs'
import { overlayBackDepth, overlayBackLabels } from '../lib/overlayBack'
import {
  getShellDebugRing,
  hostRuntimeProbe,
  isShellDebugHudEnabled,
  subscribeShellDebug,
} from '../lib/diagnostics/shellDebug'
import { getHostPagePerfRing } from '../lib/diagnostics/hostPagePerf'

/**
 * On-device debug strip. Default off. Enable: 设置 → 开发者选项 → 开发调试 → 开发调试条.
 */
export function ShellDebugHud(props: {
  view: string
  presentation: string
  activeId: string | null
  runStackDepth: number
}) {
  const [enabled, setEnabled] = useState(() => isShellDebugHudEnabled())
  const [text, setText] = useState('')

  useEffect(() => {
    const render = () => {
      setEnabled(isShellDebugHudEnabled())
      const probe = hostRuntimeProbe()
      const mem =
        probe.usedMB != null
          ? ` js=${probe.usedMB}/${probe.limitMB ?? '?'}MB`
          : ''
      const pss =
        probe.pssMB != null
          ? ` pss=${probe.pssMB} avail=${probe.availMB ?? '?'}`
          : ''
      const lastPerf = getHostPagePerfRing().at(-1)
      const perf = lastPerf
        ? ` last=${lastPerf.from}→${lastPerf.to} ${lastPerf.totalMs}ms`
        : ''
      const lines = getShellDebugRing()
        .slice(-10)
        .map((row) => {
          const time = new Date(row.ts).toLocaleTimeString()
          const extra = row.data ? ` ${JSON.stringify(row.data)}` : ''
          return `${time} ${row.phase}${row.message ? ` ${row.message}` : ''}${extra}`
        })
      setText(
        [
          `debug ${isNativeShell() ? 'app' : 'web'} view=${props.view} run=${props.runStackDepth} overlay=${overlayBackDepth()}${overlayBackLabels().length ? `[${overlayBackLabels().join(',')}]` : ''} hist=${probe.hist ?? '?'}${mem}${pss}${perf}`,
          `active=${props.activeId || '∅'} pres=${props.presentation}`,
          ...lines,
        ].join('\n'),
      )
    }
    render()
    const unsub = subscribeShellDebug(render)
    const id = window.setInterval(() => {
      if (isHostUiHot()) return
      render()
    }, 1500)
    return () => {
      unsub()
      window.clearInterval(id)
    }
  }, [props.view, props.presentation, props.activeId, props.runStackDepth])

  if (!enabled || typeof document === 'undefined') return null

  return createPortal(
    <div className="shell-debug-hud" role="status" aria-live="polite">
      {text || 'debug (waiting)'}
    </div>,
    document.body,
  )
}
