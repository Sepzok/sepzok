/**
 * Factory PocketApps for pack/test resolvers. Not imported by the SPA db layer.
 */
import type { PocketApp } from '../../types.ts'
import { newId } from '../id.ts'
import {
  getTodayWorkbenchFiles,
  TODAY_WORKBENCH_ACCEPT_SHARE,
  TODAY_WORKBENCH_META,
} from '../presets/todayWorkbench.ts'
import { getZhuanchangFiles, ZHUANCHANG_META } from '../presets/zhuanchangApp.ts'
import {
  AI_CHAT_META,
  AI_CHAT_REQUESTED_CAPABILITIES,
  getAiChatFiles,
} from '../presets/aiChatApp.ts'
import {
  getStoryLocalFiles,
  STORY_LOCAL_META,
  STORY_LOCAL_REQUESTED_CAPABILITIES,
} from '../presets/storyLocalApp.ts'

function baseApp(
  presetId: string,
  meta: { name: string; description: string; entry: string },
  files: PocketApp['files'],
  extra?: Partial<PocketApp>,
): PocketApp {
  const now = Date.now()
  return {
    id: newId('app'),
    name: meta.name,
    description: meta.description,
    files,
    entry: meta.entry,
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    presetId,
    ...extra,
  }
}

export function createTodayWorkbenchApp(): PocketApp {
  return baseApp(
    'today-workbench',
    TODAY_WORKBENCH_META,
    getTodayWorkbenchFiles(),
    { acceptShare: { mimeTypes: [...TODAY_WORKBENCH_ACCEPT_SHARE.mimeTypes] } },
  )
}

export function createZhuanchangApp(): PocketApp {
  return baseApp('zhuanchang', ZHUANCHANG_META, getZhuanchangFiles())
}

export function createAiChatApp(): PocketApp {
  return baseApp('ai-chat', AI_CHAT_META, getAiChatFiles(), {
    requestedCapabilities: [...AI_CHAT_REQUESTED_CAPABILITIES],
  })
}

export function createStoryLocalApp(): PocketApp {
  return baseApp('story-local', STORY_LOCAL_META, getStoryLocalFiles(), {
    requestedCapabilities: [...STORY_LOCAL_REQUESTED_CAPABILITIES],
  })
}
