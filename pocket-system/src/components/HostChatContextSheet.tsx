import { useState } from 'react'
import { BootErrorBoundary } from './BootErrorBoundary.tsx'
import { ContextSheetShell } from './contextSheet/index.ts'
import {
  HostRootVoiceChatPage,
  type HostVoiceChatLookupApp,
} from '../views/library/HostRootVoiceChatPage.tsx'
import { VoiceChatPage } from '../views/library/VoiceChatPage.tsx'
import { RootHostChatComposer } from './RootHostChatComposer.tsx'
import { publishHostChatSheet } from '../lib/mobile/hostChatSheet.ts'
import type { SvChatScope } from '../lib/mobile/svChatScope.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'
import { useT } from '../lib/i18n/react'
import './host-chat-context-sheet.css'
import './host-voice-chat-surface.css'

export type HostChatContextSheetProps = {
  open: boolean
  svChatScope: SvChatScope | null
  onClose: () => void
  onGoSettings?: (section?: SettingsPage) => void
  onOpenCreate?: (appId: string) => void
  lastApp?: { id: string; name: string } | null
  lookupApp?: HostVoiceChatLookupApp
  launcherAppCount: number
}

export function HostChatContextSheet({
  open,
  svChatScope,
  onClose,
  onGoSettings,
  onOpenCreate,
  lastApp,
  lookupApp,
  launcherAppCount,
}: HostChatContextSheetProps) {
  const t = useT()
  const [headSlot, setHeadSlot] = useState<HTMLElement | null>(null)
  const [footSlot, setFootSlot] = useState<HTMLElement | null>(null)

  if (!open) return null

  const title =
    svChatScope?.title?.trim() || t('library.chats.voice')
  const panelClass = 'host-chat-context-sheet'

  return (
    <ContextSheetShell
      label={title}
      title={title}
      dismissLabel={t('chrome.common.close')}
      onDismiss={onClose}
      panelClassName={panelClass}
      testId="host-chat-context-sheet"
      headTrail={
        svChatScope ? null : (
          <span ref={setHeadSlot} className="host-chat-sheet-head-slot" />
        )
      }
      foot={
        <div className="host-chat-sheet-foot">
          {svChatScope ? null : (
            <div ref={setFootSlot} className="host-chat-sheet-foot-slot" />
          )}
          <RootHostChatComposer
            placement="sheet"
            onOpenVoiceChat={() => publishHostChatSheet(true)}
          />
        </div>
      }
    >
      <BootErrorBoundary>
        {svChatScope ? (
          <VoiceChatPage presentation="sheet" onBack={onClose} />
        ) : (
          <HostRootVoiceChatPage
            presentation="sheet"
            onBack={onClose}
            onGoSettings={onGoSettings}
            onOpenCreate={onOpenCreate}
            lastApp={lastApp}
            lookupApp={lookupApp}
            launcherAppCount={launcherAppCount}
            sheetSlots={{ head: headSlot, foot: footSlot }}
          />
        )}
      </BootErrorBoundary>
    </ContextSheetShell>
  )
}