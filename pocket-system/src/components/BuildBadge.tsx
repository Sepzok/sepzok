import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n/react'
import { isTestBuild } from '../lib/distribution/buildKind.ts'

/** How long the corner mark stays before it fades. */
export const BUILD_BADGE_VISIBLE_MS = 4000

/**
 * Top-left mark on test builds only. Shows on start and each time the app
 * returns to the foreground, then fades. Never takes pointer input.
 */
export function BuildBadge() {
  const t = useT()
  const test = isTestBuild()
  const [shown, setShown] = useState(true)

  useEffect(() => {
    if (!test) return
    let timer = window.setTimeout(() => setShown(false), BUILD_BADGE_VISIBLE_MS)
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      window.clearTimeout(timer)
      setShown(true)
      timer = window.setTimeout(() => setShown(false), BUILD_BADGE_VISIBLE_MS)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [test])

  if (!test) return null
  return (
    <div
      className="build-badge"
      data-shown={shown ? 'true' : 'false'}
      aria-hidden="true"
    >
      {t('chrome.build.test')}
    </div>
  )
}
