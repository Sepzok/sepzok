import { useEffect } from 'react'

/** Run `tick` now and every `ms` while the page is visible; one run in flight at a time; resumes on return. */
export function useVisiblePoll(tick: () => Promise<void>, ms: number): void {
  useEffect(() => {
    let busy = false
    const run = () => {
      if (busy || document.hidden) return
      busy = true
      void tick().finally(() => {
        busy = false
      })
    }
    run()
    const id = window.setInterval(run, ms)
    document.addEventListener('visibilitychange', run)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', run)
    }
  }, [tick, ms])
}
