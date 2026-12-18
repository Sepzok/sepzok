/**
 * Node / test / pack-only resolver. Loads cloud-shelf templates from repo
 * sources. Do not import from the SPA entry — that would re-embed APK bytes.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  createAiChatApp,
  createStoryLocalApp,
  createTodayWorkbenchApp,
  createZhuanchangApp,
} from './factoryApps.ts'
import {
  getWebglSceneFullFiles,
  WEBGL_SCENE_FULL_META,
} from '../presets/webglSceneFullApp.ts'
import {
  getWebglSceneCharacterFiles,
  WEBGL_SCENE_CHARACTER_META,
} from '../presets/webglSceneCharacterApp.ts'
import {
  getWebglAvatarStudioFiles,
  WEBGL_AVATAR_STUDIO_META,
} from '../presets/webglAvatarStudioApp.ts'
import {
  getWebglModelStudioFiles,
  WEBGL_MODEL_STUDIO_META,
} from '../presets/webglModelStudioApp.ts'
import {
  getWebglSceneGameFiles,
  WEBGL_SCENE_GAME_META,
} from '../presets/webglSceneGameApp.ts'
import {
  getWebglSceneRoyaleFiles,
  WEBGL_SCENE_ROYALE_META,
} from '../presets/webglSceneRoyaleApp.ts'
import {
  getWebglSceneMobaFiles,
  WEBGL_SCENE_MOBA_META,
} from '../presets/webglSceneMobaApp.ts'
import {
  getWebglSceneWildsFiles,
  WEBGL_SCENE_WILDS_META,
} from '../presets/webglSceneWildsApp.ts'
import {
  getWebglSceneRunnerFiles,
  WEBGL_SCENE_RUNNER_META,
} from '../presets/webglSceneRunnerApp.ts'
import {
  getWebglSceneDefenseFiles,
  WEBGL_SCENE_DEFENSE_META,
} from '../presets/webglSceneDefenseApp.ts'
import {
  getWebglAssetShowcaseFiles,
  WEBGL_ASSET_SHOWCASE_META,
} from '../presets/webglAssetShowcaseApp.ts'
import {
  getActor2dPlayerFiles,
  ACTOR2D_PLAYER_META,
} from '../presets/actor2dPlayerApp.ts'
import {
  getActor2dStudioFiles,
  ACTOR2D_STUDIO_META,
} from '../presets/actor2dStudioApp.ts'
import {
  getWebglSceneLiteFiles,
  WEBGL_SCENE_LITE_META,
} from '../presets/webglSceneLiteApp.ts'
import { getOfficialTemplate } from './catalog.ts'
import {
  fromCreator,
  resolveOfficialTemplateFiles,
  type ResolvedTemplateFiles,
} from './resolve.ts'

const PRESETS_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../presets',
)

function readPresetTree(dir: string, prefix = ''): Record<string, string> {
  const files: Record<string, string> = {}
  if (!existsSync(dir)) return files
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue
    const abs = path.join(dir, name)
    const rel = prefix ? `${prefix}/${name}` : name
    if (statSync(abs).isDirectory()) {
      Object.assign(files, readPresetTree(abs, rel))
    } else if (statSync(abs).isFile()) {
      files[rel] = readFileSync(abs, 'utf8')
    }
  }
  return files
}

/**
 * Resolve any official template from the repo (builtin bundle or disk/factories).
 */
export function resolveOfficialTemplateFilesFromDisk(
  templateId: string,
): ResolvedTemplateFiles {
  try {
    return resolveOfficialTemplateFiles(templateId)
  } catch (err) {
    if (
      !(err instanceof Error) ||
      (!err.message.startsWith('official_template_cloud_only:') &&
        !err.message.startsWith('official_template_files_unavailable:'))
    ) {
      throw err
    }
  }

  const meta = getOfficialTemplate(templateId)
  if (!meta) throw new Error(`unknown_official_template:${templateId}`)
  const slug = meta.packageSlug || meta.id

  if (slug === 'today-workbench') {
    return fromCreator(meta, createTodayWorkbenchApp())
  }
  if (slug === 'zhuanchang') {
    return fromCreator(meta, createZhuanchangApp())
  }
  if (slug === 'ai-chat') {
    return fromCreator(meta, createAiChatApp())
  }
  if (slug === 'story-local') {
    return fromCreator(meta, createStoryLocalApp())
  }
  if (slug === 'webgl-scene-lite') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_LITE_META,
      files: getWebglSceneLiteFiles(),
    })
  }
  if (slug === 'actor2d-player') {
    return fromCreator(meta, {
      ...ACTOR2D_PLAYER_META,
      files: getActor2dPlayerFiles(),
    })
  }
  if (slug === 'actor2d-studio') {
    return fromCreator(meta, {
      ...ACTOR2D_STUDIO_META,
      files: getActor2dStudioFiles(),
    })
  }
  if (slug === 'webgl-scene-full') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_FULL_META,
      files: getWebglSceneFullFiles(),
    })
  }
  if (slug === 'webgl-asset-showcase') {
    return fromCreator(meta, {
      ...WEBGL_ASSET_SHOWCASE_META,
      files: getWebglAssetShowcaseFiles(),
    })
  }
  if (slug === 'webgl-scene-character') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_CHARACTER_META,
      files: getWebglSceneCharacterFiles(),
    })
  }
  if (slug === 'webgl-avatar-studio') {
    return fromCreator(meta, {
      ...WEBGL_AVATAR_STUDIO_META,
      files: getWebglAvatarStudioFiles(),
    })
  }
  if (slug === 'webgl-model-studio') {
    return fromCreator(meta, {
      ...WEBGL_MODEL_STUDIO_META,
      files: getWebglModelStudioFiles(),
    })
  }
  if (slug === 'webgl-scene-game') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_GAME_META,
      files: getWebglSceneGameFiles(),
    })
  }
  if (slug === 'webgl-scene-royale') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_ROYALE_META,
      files: getWebglSceneRoyaleFiles(),
    })
  }
  if (slug === 'webgl-scene-moba') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_MOBA_META,
      files: getWebglSceneMobaFiles(),
    })
  }
  if (slug === 'webgl-scene-wilds') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_WILDS_META,
      files: getWebglSceneWildsFiles(),
    })
  }
  if (slug === 'webgl-scene-runner') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_RUNNER_META,
      files: getWebglSceneRunnerFiles(),
    })
  }
  if (slug === 'webgl-scene-defense') {
    return fromCreator(meta, {
      ...WEBGL_SCENE_DEFENSE_META,
      files: getWebglSceneDefenseFiles(),
    })
  }

  const files = readPresetTree(path.join(PRESETS_ROOT, slug))
  const dailyAI = ['sepzok-ledger', 'journal-sticker', 'english-practice'].includes(slug)
  if (dailyAI) files['daily-ai.js'] = readFileSync(path.join(PRESETS_ROOT, 'shared/daily-ai.js'), 'utf8')
  if (files['index.html'] || files['main.js']) {
    return fromCreator(meta, {
      files,
      entry: files['index.html'] ? 'index.html' : 'main.js',
      name: meta.name,
      description: meta.description,
      requestedCapabilities: dailyAI
        ? [{ connectionId: 'sepzok-llm', capabilities: ['chat_completions'], description: '按需使用 AI' }]
        : slug === 'openclaw-weixin' ||
        slug === 'weixin-chat' ||
        slug === 'demo-media-pick'
          ? [
              {
                connectionId: 'sepzok-media',
                capabilities: ['media_pick'],
                description: '拍照、相册选图或实时扫码',
              },
            ]
          : slug === 'demo-camera-preview'
            ? [
                {
                  connectionId: 'sepzok-camera',
                  capabilities: ['camera_preview'],
                  description: '实时开镜',
                },
              ]
          : slug === 'demo-session-data'
            ? [
                {
                  connectionId: 'sepzok-session',
                  capabilities: ['session_data', 'session_data_write'],
                  description: '查看并修改会话数据',
                },
              ]
          : slug === 'demo-speech-asr' || slug === 'demo-speech-asr-webaudio'
            ? [
                {
                  connectionId: 'sepzok-speech',
                  capabilities: ['speech_recognize'],
                  description: '语音识别',
                },
              ]
          : slug === 'demo-activity-steps'
          ? [
              {
                connectionId: 'sepzok-activity',
                capabilities: ['activity_steps'],
                description: '读取本机步数',
              },
            ]
          : slug === 'ai-translate' || slug === 'demo-translate'
            ? [
                {
                  connectionId: 'sepzok-translate',
                  capabilities: ['translate'],
                  description: '中英互译',
                },
              ]
          : slug === 'demo-decision'
            ? [
                {
                  connectionId: 'sepzok-decision',
                  capabilities: ['systemOne'],
                  description: '本机决策',
                },
              ]
          : slug === 'speech-ime'
          ? [
              {
                connectionId: 'sepzok-speech',
                capabilities: ['speech_recognize'],
                description: '按住说话识别',
              },
            ]
          : slug === 'shensui-ban'
            ? [
                {
                  connectionId: 'sepzok-llm',
                  capabilities: ['chat_completions'],
                  description: '宿主对话',
                },
                {
                  connectionId: 'sepzok-speech',
                  capabilities: ['speech_recognize', 'speech_synthesis'],
                  description: '听写与朗读',
                },
                {
                  connectionId: 'sepzok-web',
                  capabilities: ['web_search'],
                  description: '联网搜索',
                },
              ]
          : slug === 'weixin-desk'
            ? [
                {
                  connectionId: 'sepzok-llm',
                  capabilities: ['chat_completions'],
                  description: '起草回复',
                },
              ]
          : slug === 'demo-mascot-live-chat'
            ? [
                {
                  connectionId: 'sepzok-reply',
                  capabilities: ['chat_completions'],
                  description: '本机短答',
                },
                {
                  connectionId: 'sepzok-speech',
                  capabilities: ['speech_recognize', 'speech_synthesis'],
                  description: '听写与朗读',
                },
              ]
          : slug === 'mascot-live-chat'
            ? [
                {
                  connectionId: 'sepzok-reply',
                  capabilities: ['chat_completions'],
                  description: '本机短答',
                },
                {
                  connectionId: 'sepzok-speech',
                  capabilities: ['speech_recognize', 'speech_synthesis'],
                  description: '听写与朗读',
                },
              ]
          : slug === 'demo-web-search'
            ? [
                {
                  connectionId: 'sepzok-web',
                  capabilities: ['web_search', 'news_headlines'],
                  description: '联网搜索与时效新闻',
                },
              ]
          : slug === 'demo-action-invoke'
            ? [
                {
                  connectionId: 'pkg:demo-action-provide',
                  capabilities: ['write'],
                  description: '记一条',
                },
              ]
            : undefined,
      acceptShare:
        slug === 'shensui-ban'
          ? { mimeTypes: ['text/plain', 'text/*'] }
          : undefined,
      acceptScan:
        slug === 'demo-scan-dispatch'
          ? { prefixes: ['demosc:'] }
          : slug === 'cloud-todo-client'
            ? { prefixes: ['sepzok-cloud-todo:v1:'] }
          : slug === 'weixin-chat'
            ? {
                prefixes: [
                  '/v1/weixin-chat/g/',
                  '/v1/openclaw-weixin/q/',
                ],
              }
            : slug === 'openclaw-weixin'
              ? {
                  prefixes: [
                    '/v1/openclaw-weixin/q/',
                    'https://liteapp.weixin.qq.com',
                  ],
                }
              : undefined,
      quickActions:
        slug === 'demo-quick-actions'
          ? [
              { id: 'write', label: '写一句' },
              { id: 'last', label: '看上次' },
            ]
          : slug === 'demo-action-provide'
            ? [{ id: 'write', label: '记一条' }]
          : undefined,
      homeWidget:
        slug === 'demo-list-preview' || slug === 'demo-home-widget'
          ? { entry: 'widget.html', size: 's' }
          : undefined,
      acceptKeyboard: slug === 'speech-ime' ? true : undefined,
      themeColor: slug === 'shensui-ban' ? '#f4f0e4' : undefined,
      colorScheme: slug === 'shensui-ban' ? 'light' : undefined,
    })
  }

  throw new Error(`official_template_files_unavailable:${templateId}`)
}
