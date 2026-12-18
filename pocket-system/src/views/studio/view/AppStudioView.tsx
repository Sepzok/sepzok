import { resolvePackForStudioChrome } from '../../../lib/agent/harnessPacks/index.ts'
import { useT } from '../../../lib/i18n/react'
import { loadSettings } from '../../../lib/settings'
import { studioGenerationBlockReason } from '../../../lib/studio/createOffline.ts'
import { describeStudioSurface } from '../../../lib/studio/surfaceAllowance.ts'
import { appWorkbenchFeaturesForPack } from '../pieces/appFeatures.ts'
import { useAppStudioRun } from '../useAppStudioRun.ts'
import { StudioView, type StudioViewProps } from '../../StudioView.tsx'

export function AppStudioView(props: StudioViewProps) {
  const tr = useT()
  const surface = describeStudioSurface(props.app, props.app.createDraft)
  const { pack, allowOfficialCreateGuide } = resolvePackForStudioChrome({
    surface: 'app',
    studioHarnessId: props.app.studioHarnessId,
  })
  const fallbackBlock = studioGenerationBlockReason(loadSettings())
  const fallbackPlaceholder = !fallbackBlock
    ? tr('studio.composer.placeholder.online')
    : fallbackBlock === 'need-login'
      ? tr('studio.composer.placeholder.needLogin')
      : tr('studio.composer.placeholder.offline')
  const workbench = appWorkbenchFeaturesForPack(
    pack,
    allowOfficialCreateGuide,
    fallbackPlaceholder,
  )
  return (
    <StudioView
      {...props}
      useRun={useAppStudioRun}
      workbench={
        surface.hidesCreateGuide
          ? { ...workbench, showCreateGuide: false }
          : workbench
      }
    />
  )
}
