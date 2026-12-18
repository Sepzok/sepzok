import { createElement } from 'react'
import { channelPluginBundled } from '../../../src/lib/capability/hostPluginBundle'
import { registerPluginMessages } from '../../../src/lib/i18n/pluginCatalog'
import { registerPreviewProbe } from '../../../src/lib/studio/previewProbe'
import { addStudioPlugin, type StudioPluginHost } from '../../../src/lib/studio/studioPluginHost'
import { registerPreviewRail } from '../../../src/lib/studio/studioSlots'
import { PREVIEW_INSPECT_PROBE_ID, PREVIEW_INSPECT_PROBE_SCRIPT } from './probeScript'
import { PreviewInspectRail } from './PreviewInspectRail'
import { previewInspectMessages } from './messages'

export function attachPreviewInspect(host: StudioPluginHost): () => void {
  return registerPreviewRail(host, {
    id: PREVIEW_INSPECT_PROBE_ID,
    order: 50,
    render: () => createElement(PreviewInspectRail, { host }),
  })
}

export function registerPreviewInspectPlugins(): void {
  if (!channelPluginBundled('preview-inspect')) return
  registerPluginMessages(previewInspectMessages)
  registerPreviewProbe({ id: PREVIEW_INSPECT_PROBE_ID, script: PREVIEW_INSPECT_PROBE_SCRIPT })
  addStudioPlugin({
    id: PREVIEW_INSPECT_PROBE_ID,
    attach: attachPreviewInspect,
    activate: () => {},
  })
}
