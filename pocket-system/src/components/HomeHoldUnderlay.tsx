import { useSyncExternalStore } from 'react'
import { useT } from '../lib/i18n/react'
import {
  initialChatHoldState,
  type ChatHoldTarget,
} from '../lib/mobile/chatHoldGesture.ts'
import {
  homeHoldDisplayedTarget,
  homeHoldUnderlayTitle,
} from '../lib/mobile/homeHoldSink.ts'
import {
  readHomeHoldRevealTarget,
  subscribeHomeHoldRevealTarget,
} from '../lib/mobile/homeHoldSinkMotion.ts'
import {
  readChatHoldUi,
  subscribeChatHoldUi,
} from '../lib/mobile/chatHoldUi.ts'
import type { PocketApp } from '../types'
import { HostChatThreadFrame } from './HostChatThreadFrame'

const noop = () => {}

/**
 * Preview parked under the home sheet while a hold is armed.
 * Root hold opens blank voice chat, so this frame does not load a transcript.
 */
export function HomeHoldUnderlay({ apps }: { apps: PocketApp[] }) {
  const t = useT()
  const hold = useSyncExternalStore(
    subscribeChatHoldUi,
    readChatHoldUi,
    initialChatHoldState,
  )
  const reveal = useSyncExternalStore(
    subscribeHomeHoldRevealTarget,
    readHomeHoldRevealTarget,
    () => null,
  )
  const target: ChatHoldTarget | null = homeHoldDisplayedTarget(
    reveal,
    hold.target,
  )
  const appName =
    target?.kind === 'app'
      ? apps.find((row) => row.id === target.appId)?.name
      : null
  const title = homeHoldUnderlayTitle(
    target,
    appName,
    t('chrome.chatPage.chats'),
  )

  return (
    <div
      className="home-hold-under"
      data-testid="home-hold-under"
      data-hold-kind={target?.kind ?? 'voice'}
      aria-hidden="true"
      inert
    >
      <HostChatThreadFrame
        testId="home-hold-under-page"
        title={title}
        onBack={noop}
        foot={<div className="root-host-chat-foot-spacer" aria-hidden />}
      >
        <div
          className="chat-list host-chat-thread-list"
          data-chat-authority="none"
        >
          <p className="host-chat-thread-empty">{t('library.chats.empty')}</p>
        </div>
      </HostChatThreadFrame>
    </div>
  )
}
