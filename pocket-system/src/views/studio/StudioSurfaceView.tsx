import type { StudioViewProps } from '../StudioView.tsx'
import { AppStudioView } from './view/AppStudioView.tsx'

/** Shipping Studio is always the light-app / project surface (no Skin/Scene studio). */
export function studioSurfaceViewKind(_app: {
  presetId?: string
}): 'app' {
  return 'app'
}

export function StudioSurfaceView(props: StudioViewProps) {
  return <AppStudioView {...props} />
}
