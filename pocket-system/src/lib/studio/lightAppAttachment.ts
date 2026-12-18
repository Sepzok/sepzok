/**
 * Light-app harness attachment: tools and loop gates.
 * Pages, commands, and stages register from the light-app package.
 */
import type { AgentAttachment } from '../agent/attachmentStack.ts'
import { getOfficialHarnessPack } from '../agent/harnessPacks/official.ts'
import { OFFICIAL_HARNESS_IDS } from '../agent/harnessPacks/types.ts'
import type { AgentToolName } from '../agent/tools/types.ts'

export const LIGHT_APP_ATTACHMENT_ID = 'attach.light-app'

export function lightAppAttachmentTools(): readonly AgentToolName[] {
  const pack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)
  return pack?.tools ?? []
}

export function buildLightAppAttachment(
  rootLabel = '轻应用',
): AgentAttachment {
  return {
    id: LIGHT_APP_ATTACHMENT_ID,
    workspaceKind: 'light-app',
    workspaceRootLabel: rootLabel,
    tools: lightAppAttachmentTools(),
    loop: {
      requirePreview: true,
      requireTests: 'after_usable',
    },
    companionStageId: 'light-app-idea',
  }
}
