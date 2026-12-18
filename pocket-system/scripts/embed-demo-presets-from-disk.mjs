#!/usr/bin/env node
/**
 * Re-embed src/lib/presets/<slug>/ into demoPresets.ts without touching docs
 * or overwriting hand-written preset bodies.
 *
 * Usage:
 *   node scripts/embed-demo-presets-from-disk.mjs              # all demo-* already in DEMO_PRESET_FILES plus DEFAULT demo slugs
 *   node scripts/embed-demo-presets-from-disk.mjs demo-remind  # one or more demo-* slugs; others kept
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PRESETS_ROOT = path.join(ROOT, 'src/lib/presets')
const OUT = path.join(ROOT, 'src/lib/officialTemplates/demoPresets.ts')
const SHARED_VOICE_INPUT = path.join(PRESETS_ROOT, 'shared/voice-input.js')
const SHARED_VOICE_LISTENING = path.join(PRESETS_ROOT, 'shared/voice-listening.css')
const SHARED_SPEECH_PROVIDER_UI = path.join(PRESETS_ROOT, 'shared/speech-provider-ui.js')
const SHARED_SPEECH_SPEAKER_UI = path.join(PRESETS_ROOT, 'shared/speech-speaker-ui.js')
const SHARED_LLM_PROVIDER_UI = path.join(PRESETS_ROOT, 'shared/llm-provider-ui.js')
const SHARED_SLM_PROVIDER_UI = path.join(PRESETS_ROOT, 'shared/reply-provider-ui.js')
const CHAT_VOICE_PRESETS = new Set([
  'ai-chat',
  'demo-ai-chat',
  'demo-ai-chat-stream',
])
const VOICE_LISTENING_PRESETS = new Set([
  ...CHAT_VOICE_PRESETS,
  'demo-speech-asr',
  'demo-speech-asr-webaudio',
])
const SPEECH_DEMO_PRESETS = new Set([
  'demo-speech-asr',
  'demo-speech-asr-webaudio',
  'demo-speech-tts',
])

const DEFAULT_SLUGS = [
  'demo-remind',
  'demo-alert',
  'demo-home-info',
  'demo-share-receive',
  'demo-share-send',
  'demo-capability',
  'demo-local-storage',
  'demo-mobile-safe',
  'demo-orientation',
  'demo-status-bar',
  'demo-media-pick',
  'demo-camera-preview',
  'demo-session-data',
  'demo-activity-steps',
  'demo-action-provide',
  'demo-action-invoke',
  'demo-ports',
  'demo-harness',
  'demo-ai-chat',
  'demo-ai-chat-stream',
  'demo-ai-chat-vision',
  'demo-translate',
  'demo-decision',
  'demo-reply-chat',
  'demo-reply-chat-stream',
  'demo-speech-asr',
  'demo-speech-asr-webaudio',
  'demo-speech-tts',
  'demo-lan-room',
  'xiangqi-drill',
  'mahjong-score',
  'gomoku-local',
  'memory-flip',
  'tile-2048',
  'brick-break',
  'moba-minimap',
  'royale-circle',
  'fitness-log',
  'news-clip',
  'journal-sticker',
  'req-board',
  'tutor-quiz',
  'fraction-story',
  'ai-rewrite',
  'ai-summarize',
  'ai-translate',
  'water-sip',
  'sepzok-ledger',
  'habit-dots',
  'countdown-board',
  'packing-kit',
  'recipe-box',
  'tip-split',
  'focus-timer',
  'plant-care',
  'gift-notes',
  'color-cards',
  'caption-strip',
  'snake-lane',
  'word-guess',
  'mines-grid',
  'slide-fifteen',
  'connect-four',
  'match-three',
  'piano-tap',
  'solitaire-klondike',
  'tetris-drop',
  'idiom-chain',
  'breath-box',
  'sudoku-nine',
  'reversi-local',
  'grocery-run',
  'movie-pick',
  'stretch-desk',
]

const LLM_CAPS = [
  {
    connectionId: 'sepzok-llm',
    capabilities: ['chat_completions'],
    description: '宿主 OpenAI 兼容 chat',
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
const SPEECH_SYNTH_CAPS = [
  {
    connectionId: 'sepzok-speech',
    capabilities: ['speech_synthesis'],
    description: '语音播放',
  },
]
function loadPresetFiles(slug) {
  const dir = path.join(PRESETS_ROOT, slug)
  if (!fs.existsSync(dir)) return null
  /** @type {Record<string, string>} */
  const files = {}
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name)
    if (fs.statSync(fp).isFile()) files[name] = fs.readFileSync(fp, 'utf8')
  }
  if (CHAT_VOICE_PRESETS.has(slug) && fs.existsSync(SHARED_VOICE_INPUT)) {
    files['voice-input.js'] = fs.readFileSync(SHARED_VOICE_INPUT, 'utf8')
  }
  if (VOICE_LISTENING_PRESETS.has(slug) && fs.existsSync(SHARED_VOICE_LISTENING)) {
    files['voice-listening.css'] = fs.readFileSync(SHARED_VOICE_LISTENING, 'utf8')
  }
  if (SPEECH_DEMO_PRESETS.has(slug) && fs.existsSync(SHARED_SPEECH_PROVIDER_UI)) {
    files['speech-provider-ui.js'] = fs.readFileSync(SHARED_SPEECH_PROVIDER_UI, 'utf8')
  }
  if (slug === 'demo-speech-tts' && fs.existsSync(SHARED_SPEECH_SPEAKER_UI)) {
    files['speech-speaker-ui.js'] = fs.readFileSync(SHARED_SPEECH_SPEAKER_UI, 'utf8')
  }
  if (
    (slug === 'demo-ai-chat' ||
      slug === 'demo-ai-chat-stream' ||
      slug === 'demo-ai-chat-vision') &&
    fs.existsSync(SHARED_LLM_PROVIDER_UI)
  ) {
    files['llm-provider-ui.js'] = fs.readFileSync(SHARED_LLM_PROVIDER_UI, 'utf8')
  }
  if (
    (slug === 'demo-reply-chat' || slug === 'demo-reply-chat-stream') &&
    fs.existsSync(SHARED_SLM_PROVIDER_UI)
  ) {
    files['reply-provider-ui.js'] = fs.readFileSync(SHARED_SLM_PROVIDER_UI, 'utf8')
  }
  if (!files['index.html'] && !files['main.js']) return null
  return files
}

function extrasFor(slug) {
  /** @type {Record<string, unknown>} */
  const extra = {}
  if (slug.startsWith('demo-ai') || slug === 'ai-rewrite' || slug === 'ai-summarize') {
    extra.requestedCapabilities = LLM_CAPS
  }
  if (slug === 'demo-capability') {
    extra.requestedCapabilities = LLM_CAPS
  }
  if (slug === 'ai-translate' || slug === 'demo-translate') {
    extra.requestedCapabilities = TRANSLATE_CAPS
  }
  if (slug === 'demo-decision') {
    extra.requestedCapabilities = DECISION_CAPS
  }
  if (slug === 'demo-ai-chat' || slug === 'demo-ai-chat-stream') {
    extra.requestedCapabilities = [...LLM_CAPS, ...SPEECH_CAPS]
  }
  if (slug === 'demo-ai-chat-vision') {
    extra.requestedCapabilities = [...LLM_CAPS]
  }
  if (slug === 'demo-reply-chat' || slug === 'demo-reply-chat-stream') {
    extra.requestedCapabilities = [...SLM_CAPS]
  }
  if (slug === 'demo-speech-asr' || slug === 'demo-speech-asr-webaudio') {
    extra.requestedCapabilities = [...SPEECH_CAPS]
  }
  if (slug === 'demo-speech-tts') {
    extra.requestedCapabilities = [...SPEECH_SYNTH_CAPS]
  }
  if (slug === 'demo-media-pick') {
    extra.requestedCapabilities = [
      {
        connectionId: 'sepzok-media',
        capabilities: ['media_pick'],
        description: '拍照、相册选图或实时扫码',
      },
    ]
  }
  if (slug === 'demo-camera-preview') {
    extra.requestedCapabilities = [
      {
        connectionId: 'sepzok-camera',
        capabilities: ['camera_preview'],
        description: '实时开镜',
      },
    ]
  }
  if (slug === 'demo-session-data') {
    extra.requestedCapabilities = [
      {
        connectionId: 'sepzok-session',
        capabilities: ['session_data', 'session_data_write'],
        description: '查看并修改会话数据',
      },
    ]
  }
  if (slug === 'demo-activity-steps') {
    extra.requestedCapabilities = [
      {
        connectionId: 'sepzok-activity',
        capabilities: ['activity_steps'],
        description: '读取本机步数',
      },
    ]
  }
  if (slug === 'demo-share-receive') {
    extra.acceptShare = { mimeTypes: ['text/plain', 'text/*'] }
  }
  if (slug === 'demo-web-search') {
    extra.requestedCapabilities = [
      {
        connectionId: 'sepzok-web',
        capabilities: ['web_search', 'news_headlines'],
        description: '联网搜索与时效新闻',
      },
    ]
  }
  if (slug === 'demo-quick-actions') {
    extra.quickActions = [
      { id: 'write', label: '写一句' },
      { id: 'last', label: '看上次' },
    ]
  }
  if (slug === 'demo-action-provide') {
    extra.packageKey = 'demo-action-provide'
    extra.quickActions = [{ id: 'write', label: '记一条' }]
  }
  if (slug === 'demo-action-invoke') {
    extra.requestedCapabilities = [
      {
        connectionId: 'pkg:demo-action-provide',
        capabilities: ['write'],
        description: '记一条',
      },
    ]
  }
  if (slug === 'demo-scan-dispatch') {
    extra.acceptScan = { prefixes: ['demosc:'] }
  }
  if (slug === 'demo-home-widget' || slug === 'demo-list-preview') {
    extra.homeWidget = { entry: 'widget.html', size: 's' }
  }
  if (slug === 'demo-orientation' || slug === 'moba-minimap' || slug === 'royale-circle') {
    extra.preferredOrientation = 'landscape'
  }
  return extra
}

function emit(registry) {
  const lines = []
  lines.push('import { registerDemoPresetLoader } from \'./resolve.ts\'')
  lines.push('')
  lines.push('/**')
  lines.push(' * Generated by scripts/embed-demo-presets-from-disk.mjs (manual refresh)')
  lines.push(' * Do not edit by hand — re-run embed after changing presets/<slug>/.')
  lines.push(' */')
  lines.push('const DEMO_PRESET_FILES = {')
  for (const slug of Object.keys(registry).sort()) {
    const bundle = registry[slug]
    lines.push(`  ${JSON.stringify(slug)}: {`)
    lines.push(`    entry: ${JSON.stringify(bundle.entry)},`)
    lines.push('    files: {')
    for (const [name, body] of Object.entries(bundle.files)) {
      lines.push(`      ${JSON.stringify(name)}: ${JSON.stringify(body)},`)
    }
    lines.push('    },')
    if (bundle.requestedCapabilities) {
      lines.push(
        `    requestedCapabilities: ${JSON.stringify(bundle.requestedCapabilities)},`,
      )
    }
    if (bundle.acceptShare) {
      lines.push(`    acceptShare: ${JSON.stringify(bundle.acceptShare)},`)
    }
    if (bundle.acceptScan) {
      lines.push(`    acceptScan: ${JSON.stringify(bundle.acceptScan)},`)
    }
    if (bundle.quickActions) {
      lines.push(`    quickActions: ${JSON.stringify(bundle.quickActions)},`)
    }
    if (bundle.homeWidget) {
      lines.push(`    homeWidget: ${JSON.stringify(bundle.homeWidget)},`)
    }
    if (bundle.preferredOrientation) {
      lines.push(
        `    preferredOrientation: ${JSON.stringify(bundle.preferredOrientation)},`,
      )
    }
    if (bundle.themeColor) {
      lines.push(`    themeColor: ${JSON.stringify(bundle.themeColor)},`)
    }
    if (bundle.colorScheme) {
      lines.push(`    colorScheme: ${JSON.stringify(bundle.colorScheme)},`)
    }
    if (bundle.packageKey) {
      lines.push(`    packageKey: ${JSON.stringify(bundle.packageKey)},`)
    }
    lines.push('  },')
  }
  lines.push('}')
  lines.push('')
  lines.push('export { DEMO_PRESET_FILES }')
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

function existingDemoSlugs() {
  if (!fs.existsSync(OUT)) return []
  const text = fs.readFileSync(OUT, 'utf8')
  return [...text.matchAll(/^  "([^"]+)": \{/gm)]
    .map((m) => m[1])
    .filter((s) => s.startsWith('demo-'))
}

function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-'))
  const existing = existingDemoSlugs()
  const defaultDemo = DEFAULT_SLUGS.filter((s) => s.startsWith('demo-'))
  const requested = only.length
    ? only.filter((s) => s.startsWith('demo-'))
    : [...new Set([...existing, ...defaultDemo])]
  if (only.length && requested.length !== only.length) {
    const skipped = only.filter((s) => !s.startsWith('demo-'))
    console.warn('skip non-demo slugs (cloud-only, not DEMO_PRESET_FILES):', skipped.join(', '))
  }
  const keep = only.length ? existing.filter((s) => !requested.includes(s)) : []
  const slugs = [...new Set([...requested, ...keep])]

  /** @type {Record<string, any>} */
  const registry = {}
  for (const slug of slugs) {
    const files = loadPresetFiles(slug)
    if (!files) {
      console.warn('skip missing', slug)
      continue
    }
    registry[slug] = { entry: 'index.html', files, ...extrasFor(slug) }
  }

  emit(registry)
  console.log(
    JSON.stringify(
      {
        embedded: Object.keys(registry).length,
        focused: only.length ? only : 'all',
        out: path.relative(ROOT, OUT),
      },
      null,
      2,
    ),
  )
}

main()
