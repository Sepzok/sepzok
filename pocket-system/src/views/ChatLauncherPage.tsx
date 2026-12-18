import { useLayoutEffect } from 'react'
import { publishHostChatSheet } from '../lib/mobile/hostChatSheet.ts'

/**
 * Legacy view=chat deep link: open the host chat context sheet and normalize history to scene.
 */
export function ChatLauncherPage({
  onCompatNormalizeScene,
}: {
  onCompatNormalizeScene?: () => void
}) {
  useLayoutEffect(() => {
    publishHostChatSheet(true)
    onCompatNormalizeScene?.()
  }, [onCompatNormalizeScene])

  return null
}