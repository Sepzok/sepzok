import { useLayoutEffect } from 'react'
import { noteHostWork, nowMs } from '../lib/diagnostics/hostWork.ts'

/** Time this component's render through layout. Cheap re-renders only aggregate. */
export function useHostWorkLayout(
  name: string,
  data?: Record<string, unknown>,
  active = true,
): void {
  const started = nowMs()
  useLayoutEffect(() => {
    if (!active) return
    noteHostWork(name, nowMs() - started, data)
  })
}
