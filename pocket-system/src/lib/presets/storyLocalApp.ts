import type { AppFileMap, CapabilityRequest } from '../../types'
import indexHtml from './story-local/index.html?raw'
import stylesCss from './story-local/styles.css?raw'
import storeJs from './story-local/store.js?raw'
import aiJs from './story-local/ai.js?raw'
import queueJs from './story-local/queue.js?raw'
import appJs from './story-local/app.js?raw'

export const STORY_LOCAL_META = {
  name: '本机小说',
  description:
    '单用户本地写作：设定/大纲、流式写章、续写队列与导出分享。经 sepzok-llm；数据存本机。',
  entry: 'index.html',
} as const

export const STORY_LOCAL_REQUESTED_CAPABILITIES: CapabilityRequest[] = [
  {
    connectionId: 'sepzok-llm',
    capabilities: ['chat_completions'],
    description: '宿主对话接口 chat（含流式）',
  },
]

/** Insertion order matters: classic scripts inlined in this order. */
export function getStoryLocalFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'store.js': storeJs,
    'ai.js': aiJs,
    'queue.js': queueJs,
    'app.js': appJs,
  }
}
