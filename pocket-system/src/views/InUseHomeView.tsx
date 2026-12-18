import { memo } from 'react'
import { useModulesSettingsEntryAvailable } from '../hooks/useModulesSettingsEntry.ts'
import '../styles/in-use-home-entry.css'
import '../styles/home-manage.css'
import {
  HomeManageSession,
} from './home/HomeManageSession'
import {
  homePanePropsFrozen,
  type InUseHomeProps as Props,
} from './home/inUseHomeModel.ts'
import { InUseHomeViewBody } from './home/InUseHomeViewBody.tsx'

export type { InUseDraft } from './home/inUseHomeModel.ts'

export const InUseHomeView = memo(function InUseHomeView(props: Props) {
  const modulesSettingsEntry = useModulesSettingsEntryAvailable()
  return (
    <HomeManageSession
      apps={props.organizeApps ?? props.apps}
      draft={props.draft ?? null}
      hasKey={props.hasKey ?? false}
      onRefresh={props.onRefresh ?? (async () => {})}
      onOpen={(id, actionId) => props.onOpenApp(id, actionId)}
      onEditApp={props.onEditApp}
      onGoSettings={(page) => props.onGoSettings?.(page ?? 'root')}
      onOpenSpeechSettings={
        modulesSettingsEntry
          ? () => props.onGoSettings?.('speech')
          : undefined
      }
      onOpenLibraryPane={props.onOpenLibraryPane}
      onOpenLibraryPermissionApp={props.onOpenLibraryPermissionApp}
      onCastToDisplay={props.onCastToDisplay}
    >
      {() => <InUseHomeViewBody {...props} />}
    </HomeManageSession>
  )
}, homePanePropsFrozen)