import type { AppFileMap, CapabilityRequest } from '../../types'
import indexHtml from './ai-chat/index.html?raw'
import mainJs from './ai-chat/main.js?raw'
import stylesCss from './ai-chat/styles.css?raw'
import voiceInputJs from './shared/voice-input.js?raw'
import voiceListeningCss from './shared/voice-listening.css?raw'

export const AI_CHAT_META = {
  name: 'AI 对话',
  description:
    '多轮会话经网关 sepzok-llm；优先 chatStream，支持归档新对话。需配对并授权 chat_completions。',
  entry: 'index.html',
} as const

export const AI_CHAT_REQUESTED_CAPABILITIES: CapabilityRequest[] = [
  {
    connectionId: 'sepzok-llm',
    capabilities: ['chat_completions'],
    description: '宿主对话接口 chat',
  },
  {
    connectionId: 'sepzok-speech',
    capabilities: ['speech_recognize'],
    description: '语音识别',
  },
]

export function getAiChatFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'main.js': mainJs,
    'voice-input.js': voiceInputJs,
    'voice-listening.css': voiceListeningCss,
  }
}
