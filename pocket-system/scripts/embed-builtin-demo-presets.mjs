#!/usr/bin/env node
/**
 * Rebuild src/lib/officialTemplates/demoPresets.ts with builtin demos only.
 * Does not rewrite docs/official-apps.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PRESETS_ROOT = path.join(ROOT, 'src/lib/presets')
const OUT = path.join(ROOT, 'src/lib/officialTemplates/demoPresets.ts')
const SHARED_SPEECH_PROVIDER_UI = path.join(
  PRESETS_ROOT,
  'shared/speech-provider-ui.js',
)
const SHARED_SPEECH_SPEAKER_UI = path.join(
  PRESETS_ROOT,
  'shared/speech-speaker-ui.js',
)
const SHARED_VOICE_INPUT = path.join(PRESETS_ROOT, 'shared/voice-input.js')
const SHARED_VOICE_LISTENING = path.join(PRESETS_ROOT, 'shared/voice-listening.css')
const SHARED_LLM_PROVIDER_UI = path.join(PRESETS_ROOT, 'shared/llm-provider-ui.js')
const SHARED_SLM_PROVIDER_UI = path.join(PRESETS_ROOT, 'shared/reply-provider-ui.js')
const SPEECH_DEMO_SLUGS = new Set(['demo-speech-asr', 'demo-speech-tts'])
const VOICE_LISTENING_PRESETS = new Set([
  'demo-ai-chat',
  'demo-ai-chat-stream',
  'demo-speech-asr',
  'demo-speech-asr-webaudio',
  'demo-mine-host-dictation',
])
const CHAT_VOICE_PRESETS = new Set(['demo-ai-chat', 'demo-ai-chat-stream'])
const LLM_DEMO_PRESETS = new Set([
  'demo-ai-chat',
  'demo-ai-chat-stream',
  'demo-ai-chat-vision',
])
const SLM_DEMO_PRESETS = new Set(['demo-reply-chat', 'demo-reply-chat-stream'])
const LLM_CAPS = [
  {
    connectionId: 'sepzok-llm',
    capabilities: ['chat_completions'],
    description: '宿主对话接口 chat',
  },
]
const SLM_CAPS = [
  {
    connectionId: 'sepzok-reply',
    capabilities: ['chat_completions'],
    description: '本机短答 chat',
  },
]
const SPEECH_CAPS = [
  {
    connectionId: 'sepzok-speech',
    capabilities: ['speech_recognize'],
    description: '语音识别',
  },
]
const MEDIA_CAPS = [
  {
    connectionId: 'sepzok-media',
    capabilities: ['media_pick'],
    description: '拍照、相册选图或实时扫码',
  },
]
const ACTIVITY_CAPS = [
  {
    connectionId: 'sepzok-activity',
    capabilities: ['activity_steps'],
    description: '读取本机步数',
  },
]
const SESSION_CAPS = [
  {
    connectionId: 'sepzok-session',
    capabilities: ['session_data', 'session_data_write'],
    description: '查看并修改会话数据',
  },
]
const TRANSLATE_CAPS = [
  {
    connectionId: 'sepzok-translate',
    capabilities: ['translate'],
    description: '中英互译',
  },
]
const DECISION_CAPS = [
  {
    connectionId: 'sepzok-decision',
    capabilities: ['systemOne'],
    description: '本机决策',
  },
]
const WEB_CAPS = [
  {
    connectionId: 'sepzok-web',
    capabilities: ['web_search', 'news_headlines'],
    description: '联网搜索与时效新闻',
  },
]
const QUICK_ACTIONS = [
  { id: 'write', label: '写一句' },
  { id: 'last', label: '看上次' },
]
const SCAN_ACCEPT = { prefixes: ['demosc:'] }
const SPEECH_SYNTH_CAPS = [
  {
    connectionId: 'sepzok-speech',
    capabilities: ['speech_synthesis'],
    description: '语音播放',
  },
]

function loadPresetFilesFromDisk(slug) {
  const dir = path.join(PRESETS_ROOT, slug)
  if (!fs.existsSync(dir)) return null
  const files = {}
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name)
    if (fs.statSync(fp).isFile()) files[name] = fs.readFileSync(fp, 'utf8')
  }
  if (SPEECH_DEMO_SLUGS.has(slug) && fs.existsSync(SHARED_SPEECH_PROVIDER_UI)) {
    files['speech-provider-ui.js'] = fs.readFileSync(SHARED_SPEECH_PROVIDER_UI, 'utf8')
  }
  if (slug === 'demo-speech-tts' && fs.existsSync(SHARED_SPEECH_SPEAKER_UI)) {
    files['speech-speaker-ui.js'] = fs.readFileSync(SHARED_SPEECH_SPEAKER_UI, 'utf8')
  }
  if (CHAT_VOICE_PRESETS.has(slug) && fs.existsSync(SHARED_VOICE_INPUT)) {
    files['voice-input.js'] = fs.readFileSync(SHARED_VOICE_INPUT, 'utf8')
  }
  if (VOICE_LISTENING_PRESETS.has(slug) && fs.existsSync(SHARED_VOICE_LISTENING)) {
    files['voice-listening.css'] = fs.readFileSync(SHARED_VOICE_LISTENING, 'utf8')
  }
  if (LLM_DEMO_PRESETS.has(slug) && fs.existsSync(SHARED_LLM_PROVIDER_UI)) {
    files['llm-provider-ui.js'] = fs.readFileSync(SHARED_LLM_PROVIDER_UI, 'utf8')
  }
  if (SLM_DEMO_PRESETS.has(slug) && fs.existsSync(SHARED_SLM_PROVIDER_UI)) {
    files['reply-provider-ui.js'] = fs.readFileSync(SHARED_SLM_PROVIDER_UI, 'utf8')
  }
  if (!files['index.html'] && !files['main.js']) return null
  return files
}

function emit(registry) {
  const lines = []
  lines.push('/**')
  lines.push(' * Generated — builtin platform demos only.')
  lines.push(' * Cloud-shelf apps are downloaded at runtime, not embedded.')
  lines.push(' */')
  lines.push("import { registerDemoPresetLoader } from './resolve.ts'")
  lines.push('')
  lines.push('export type DemoPresetBundle = {')
  lines.push('  files: Record<string, string>')
  lines.push('  entry: string')
  lines.push(
    "  requestedCapabilities?: import('../../types.ts').CapabilityRequest[]",
  )
  lines.push("  acceptShare?: import('../../types.ts').AcceptShare")
  lines.push("  acceptScan?: import('../../types.ts').AcceptScan")
  lines.push("  quickActions?: import('../../types.ts').AppQuickAction[]")
  lines.push("  homeWidget?: import('../../types.ts').HomeWidget")
  lines.push(
    "  preferredOrientation?: import('../../types.ts').PreferredOrientation",
  )
  lines.push('  themeColor?: string')
  lines.push("  colorScheme?: 'light' | 'dark'")
  lines.push('  packageKey?: string')
  lines.push('}')
  lines.push('')
  lines.push(
    'export const DEMO_PRESET_FILES: Record<string, DemoPresetBundle> = {',
  )
  for (const [slug, bundle] of Object.entries(registry).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    lines.push(`  ${JSON.stringify(slug)}: {`)
    lines.push('    entry: "index.html",')
    lines.push('    files: {')
    for (const [name, content] of Object.entries(bundle.files).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      lines.push(`      ${JSON.stringify(name)}: ${JSON.stringify(content)},`)
    }
    lines.push('    },')
    const meta = bundle.meta || {}
    if (meta.requestedCapabilities) {
      lines.push(
        `    requestedCapabilities: ${JSON.stringify(meta.requestedCapabilities)},`,
      )
    }
    if (meta.acceptShare) {
      lines.push(`    acceptShare: ${JSON.stringify(meta.acceptShare)},`)
    }
    if (meta.acceptScan) {
      lines.push(`    acceptScan: ${JSON.stringify(meta.acceptScan)},`)
    }
    if (meta.quickActions) {
      lines.push(`    quickActions: ${JSON.stringify(meta.quickActions)},`)
    }
    if (meta.homeWidget) {
      lines.push(`    homeWidget: ${JSON.stringify(meta.homeWidget)},`)
    }
    if (meta.preferredOrientation) {
      lines.push(
        `    preferredOrientation: ${JSON.stringify(meta.preferredOrientation)},`,
      )
    }
    if (meta.themeColor) {
      lines.push(`    themeColor: ${JSON.stringify(meta.themeColor)},`)
    }
    if (meta.colorScheme) {
      lines.push(`    colorScheme: ${JSON.stringify(meta.colorScheme)},`)
    }
    if (meta.packageKey) {
      lines.push(`    packageKey: ${JSON.stringify(meta.packageKey)},`)
    }
    lines.push('  },')
  }
  lines.push('}')
  lines.push('')
  lines.push('registerDemoPresetLoader((slug) => {')
  lines.push('  const preset = DEMO_PRESET_FILES[slug]')
  lines.push('  if (!preset) return null')
  lines.push('  return {')
  lines.push('    files: { ...preset.files },')
  lines.push('    entry: preset.entry || "index.html",')
  lines.push('    name: slug,')
  lines.push("    description: '',")
  lines.push('    requestedCapabilities: preset.requestedCapabilities,')
  lines.push('    acceptShare: preset.acceptShare,')
  lines.push('    acceptScan: preset.acceptScan,')
    lines.push('    quickActions: preset.quickActions,')
    lines.push('    homeWidget: preset.homeWidget,')
    lines.push('    preferredOrientation: preset.preferredOrientation,')
    lines.push('    themeColor: preset.themeColor,')
  lines.push('    colorScheme: preset.colorScheme,')
  lines.push('    packageKey: preset.packageKey,')
  lines.push('  }')
  lines.push('})')
  lines.push('')
  fs.writeFileSync(OUT, lines.join('\n'), 'utf8')
}

const catalog = await import(
  pathToFileURL(path.join(ROOT, 'src/lib/officialTemplates/catalog.ts')).href
)
const registry = {}
for (const t of catalog.OFFICIAL_TEMPLATES) {
  if (t.source !== 'builtin' || t.kind !== 'app') continue
  const slug = t.packageSlug || t.id
  const files = loadPresetFilesFromDisk(slug)
  if (!files) {
    console.warn('skip (no preset dir)', slug)
    continue
  }
  const meta = {}
  if (slug === 'demo-ai-chat' || slug === 'demo-ai-chat-stream') {
    meta.requestedCapabilities = [...LLM_CAPS, ...SPEECH_CAPS]
  } else if (slug === 'demo-ai-chat-vision') {
    meta.requestedCapabilities = [...LLM_CAPS]
  } else if (
    slug === 'demo-reply-chat' ||
    slug === 'demo-reply-chat-stream' ||
    slug === 'demo-mine-host-chat'
  ) {
    meta.requestedCapabilities = [...SLM_CAPS]
  } else if (
    slug === 'demo-speech-asr' ||
    slug === 'demo-speech-asr-webaudio' ||
    slug === 'demo-mine-host-dictation'
  ) {
    meta.requestedCapabilities = [...SPEECH_CAPS]
  } else if (slug === 'demo-speech-tts') {
    meta.requestedCapabilities = [...SPEECH_SYNTH_CAPS]
  } else if (slug === 'demo-media-pick') {
    meta.requestedCapabilities = [...MEDIA_CAPS]
  } else if (slug === 'demo-activity-steps') {
    meta.requestedCapabilities = [...ACTIVITY_CAPS]
  } else if (slug === 'demo-session-data') {
    meta.requestedCapabilities = [...SESSION_CAPS]
  } else if (slug === 'demo-share-receive') {
    meta.acceptShare = { mimeTypes: ['text/plain', 'text/*'] }
  } else if (slug === 'demo-orientation') {
    meta.preferredOrientation = 'landscape'
  } else if (slug === 'demo-translate') {
    meta.requestedCapabilities = [...TRANSLATE_CAPS]
  } else if (slug === 'demo-decision') {
    meta.requestedCapabilities = [...DECISION_CAPS]
  } else if (slug === 'demo-quick-actions') {
    meta.quickActions = QUICK_ACTIONS
  } else if (slug === 'demo-action-provide') {
    meta.packageKey = 'demo-action-provide'
    meta.quickActions = [{ id: 'write', label: '记一条' }]
  } else if (slug === 'demo-action-invoke') {
    meta.requestedCapabilities = [
      {
        connectionId: 'pkg:demo-action-provide',
        capabilities: ['write'],
        description: '记一条',
      },
    ]
  } else if (slug === 'demo-list-preview' || slug === 'demo-home-widget') {
    meta.homeWidget = { entry: 'widget.html', size: 's' }
  } else if (slug === 'demo-scan-dispatch') {
    meta.acceptScan = SCAN_ACCEPT
  } else if (slug === 'demo-web-search') {
    meta.requestedCapabilities = [...WEB_CAPS]
  }
  registry[slug] = { files, meta }
}
emit(registry)
console.log(
  JSON.stringify(
    {
      embedded: Object.keys(registry).sort(),
      bytes: fs.statSync(OUT).size,
      out: path.relative(ROOT, OUT),
    },
    null,
    2,
  ),
)
