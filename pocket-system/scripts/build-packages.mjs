#!/usr/bin/env node
/**
 * Build APK-slim static packages into public/packages/ (homes + builtin demos)
 * and sync presets into vendor/sepzok-samples (not the online shelf).
 * Cloud consumer/game apps are not copied into public/packages.
 * WebGL fat packs: npm run official-apps:pack-heavy (gitignored).
 * Source of truth: preset file trees under src/lib/presets/<dir>/.
 * Rebuilds are idempotent: unchanged packs keep exportedAt and are not rewritten.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  mergeOfficialCatalogApps,
  readTextIfExists,
  stampOfficialCatalogSha256,
  withCatalogSha256,
  withStableExportedAt,
  writeTextIfChanged,
} from './lib/stable-pack-write.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const outDir = path.join(root, 'public', 'packages')

/** @type {{ slug: string, name: string, description: string, dir: string, entry: string, role?: string, hostClient?: string, acceptShare?: object, requestedCapabilities?: object[] }[]} */
const PRESETS = [
  {
    slug: 'today-workbench',
    name: '今日工作台',
    description: '打开即用的本地个人工作面板，断网可用。',
    dir: 'src/lib/presets/today-workbench',
    entry: 'index.html',
    role: 'app',
    acceptShare: {
      mimeTypes: ['text/plain', 'text/*', 'image/*'],
    },
  },
  {
    slug: 'zhuanchang',
    name: '转场',
    description:
      '转移好过停止：设好回来要做的事，外放一段时间后被唤回开工。本地提醒，断网可用。',
    dir: 'src/lib/presets/zhuanchang',
    entry: 'index.html',
    role: 'app',
  },
  {
    slug: 'ai-chat',
    name: 'AI 对话',
    description:
      '经设备内网关调用宿主 LLM（pocket-llm）。需配对网关、同步 Key，并授权 chat_completions。',
    dir: 'src/lib/presets/ai-chat',
    entry: 'index.html',
    role: 'app',
    requestedCapabilities: [
      {
        connectionId: 'sepzok-llm',
        capabilities: ['chat_completions'],
        description: '宿主 OpenAI 兼容 chat',
      },
      {
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize'],
        description: '语音识别',
      },
    ],
  },
  {
    slug: 'story-local',
    name: '本机小说',
    description:
      '单用户本地写作：设定/大纲、流式写章、续写队列与导出分享。经 pocket-llm；数据存本机。',
    dir: 'src/lib/presets/story-local',
    entry: 'index.html',
    role: 'app',
    requestedCapabilities: [
      {
        connectionId: 'sepzok-llm',
        capabilities: ['chat_completions'],
        description: '宿主 OpenAI 兼容 chat（含流式）',
      },
    ],
  },
  {
    slug: 'home-v1',
    name: '今日随造',
    description: '温暖日常首页：大入口 + 我的应用。',
    dir: 'src/lib/presets/homes/v1-today-pocket',
    entry: 'index.html',
    role: 'home',
    hostClient: 'src/lib/presets/homes/host-client.js',
  },
  {
    slug: 'home-v2',
    name: '仪表盘宫格',
    description: '清晰工具墙：快捷条 + 应用磁贴。',
    dir: 'src/lib/presets/homes/v2-dashboard-grid',
    entry: 'index.html',
    role: 'home',
    hostClient: 'src/lib/presets/homes/host-client.js',
  },
  {
    slug: 'home-v3',
    name: '单主应用焦点',
    description: '少选择：突出继续使用一个主应用。',
    dir: 'src/lib/presets/homes/v3-single-focus',
    entry: 'index.html',
    role: 'home',
    hostClient: 'src/lib/presets/homes/host-client.js',
  },
  {
    slug: 'home-v4',
    name: '情景首页',
    description: '按出门前 / 工作时 / 随手记组织入口。',
    dir: 'src/lib/presets/homes/v4-scene-home',
    entry: 'index.html',
    role: 'home',
    hostClient: 'src/lib/presets/homes/host-client.js',
  },
  {
    slug: 'home-v5',
    name: '制作台',
    description: 'Studio 终端感：继续上次 + 应用列表 + 快捷进 Studio。',
    dir: 'src/lib/presets/homes/v5-terminal-home',
    entry: 'index.html',
    role: 'home',
    hostClient: 'src/lib/presets/homes/host-client.js',
  },
  {
    slug: 'home-v6',
    name: '制作台 · 暗色',
    description: '暗绿终端：继续上次 + 应用列表 + 快捷进 Studio。',
    dir: 'src/lib/presets/homes/v6-terminal-dark-home',
    entry: 'index.html',
    role: 'home',
    hostClient: 'src/lib/presets/homes/host-client.js',
  },
]

/** Tutorial / guide / LLM official templates (copy-to-use). */
const DEMO_SLUGS = [
  'demo-remind',
  'demo-alert',
  'demo-share-receive',
  'demo-share-send',
  'demo-clipboard',
  'demo-home-info',
  'demo-wait-pet',
  'demo-capability',
  'demo-local-storage',
  'demo-mobile-safe',
  'demo-orientation',
  'demo-status-bar',
  'demo-media-pick',
  'demo-activity-steps',
  'demo-device-wake',
  'demo-overlay-modal',
  'demo-app-theme',
  'demo-quick-actions',
  'demo-action-provide',
  'demo-action-invoke',
  'demo-list-preview',
  'demo-home-widget',
  'demo-scan-dispatch',
  'demo-web-search',
  'demo-connections',
  'demo-canvas-2d',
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
  'cloud-todo-store',
  'cloud-todo-client',
  'mascot-live-chat',
  'weixin-desk',
  'weixin-chat',
  'shensui-ban',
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
const SLM_CAPS = [
  {
    connectionId: 'sepzok-reply',
    capabilities: ['chat_completions'],
    description: '本机短答 chat',
  },
]
const MEDIA_CAPS = [
  {
    connectionId: 'sepzok-media',
    capabilities: ['media_pick'],
    description: '拍照、相册选图或实时扫码',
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
const ACTIVITY_CAPS = [
  {
    connectionId: 'sepzok-activity',
    capabilities: ['activity_steps'],
    description: '读取本机步数',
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

/** Commercial shelf copy. Slug-as-name is not allowed on the online list. */
const SHELF_COPY = {
  'demo-remind': ['提醒演示', '调度短暂或常驻本地提醒；复制后才产生真实提醒。'],
  'demo-alert': ['全屏唤起演示', '全屏唤回当前应用；预览环境拒写。'],
  'demo-share-receive': ['接收分享演示', '接收系统分享的文本或图片；复制后才持久化。'],
  'demo-share-send': ['发出分享演示', '把一段文本或应用包发到系统分享。'],
  'demo-clipboard': ['剪贴板演示', '点一下复制或读取纯文本。'],
  'demo-home-info': ['首页信息栏演示', 'sepzok.home.info.say 短提示进顶部信息栏。'],
  'demo-wait-pet': ['等待小游戏', '点一下跳过石头；创作等待时的跑跳小游戏示例。'],
  'demo-capability': ['能力调用演示', '经网关调用已授权能力；无网关时诚实报错。'],
  'demo-local-storage': ['本地存储前缀演示', '带前缀的本机存储；复制件互相隔离。'],
  'demo-mobile-safe': ['安全区与键盘', '刘海、底部条与键盘顶起的单页布局。'],
  'demo-orientation': ['首选方向', '声明横屏优先；应用内按声明旋转。'],
  'demo-status-bar': ['状态栏主题', '浅色/深色状态栏与主题色对齐。'],
  'demo-media-pick': ['相册与拍照演示', '系统相机或相册选图；常见照片大小可直接用。'],
  'demo-activity-steps': ['步数演示', '读取本机今日步数。网页上看不到步数，用安装版应用才能记。'],
  'demo-device-wake': ['常亮和震动', '这一局别熄屏，点一下会震。网页上看不到，用安装版打开。'],
  'demo-overlay-modal': ['居中弹层', '开局面板在矮屏上也完整露出版钮。'],
  'demo-app-theme': ['应用内换色', '浅色、深色或跟随系统；刷新后仍记住。'],
  'demo-quick-actions': ['首页快捷操作', '添加到应用库后，首页列表可点操作。'],
  'demo-action-provide': ['记一条', '加到应用库后，其它应用可以把一句送到这里。'],
  'demo-action-invoke': ['调用记一条', '把一句送到「记一条」。先把对方加到应用库。'],
  'demo-list-preview': ['首页摘要', '添加到应用库后，首页这一行写当前状态。'],
  'demo-home-widget': ['首页小组件', '添加到应用库后，首页出现一张计数卡片。'],
  'demo-scan-dispatch': ['扫码打开', '首页扫 demosc: 开头的码，打开本应用并带上内容。'],
  'demo-web-search': ['联网搜索', '登录后搜一下网上的说法。没登录或没允许时会说明。'],
  'demo-connections': ['已配对连接', '口信扫过的连接，这个应用接着用。'],
  'demo-canvas-2d': ['平面小游戏', 'Canvas 2D：左右点来接金币。'],
  'demo-ports': ['场景端口发出', '向场景发出一条最小输出。'],
  'demo-harness': ['会话归档演示', '把当前会话归档到本机 harness。'],
  'demo-ai-chat': ['AI 短答演示', '一次提问、一次回答；走宿主模型，无密钥。'],
  'demo-ai-chat-stream': ['AI 流式演示', '边生成边显示；可取消。预览不可用。'],
  'demo-ai-chat-vision': ['AI 识图演示', '相册或拍照问官方模型图里有什么。'],
  'demo-translate': ['中英互译演示', '中英对译。选方向，点翻译。'],
  'demo-decision': ['本机决策演示', '选择题、打分、是否；须先下载多语言决策。'],
  'demo-reply-chat': ['本机短答演示', '一次提问、一次回答；走本机短答，无密钥。'],
  'demo-reply-chat-stream': ['本机流式演示', '边生成边显示；须先下载本机模型。'],
  'demo-speech-asr': ['语音输入演示', '按住说话识别；应用内可切换识别供应商。'],
  'demo-speech-asr-webaudio': ['语音输入', '按住说话，识别成文字。与语音输入演示同一条路径。'],
  'demo-speech-tts': ['语音输出演示', '文字朗读合成；应用内可切换合成供应商。'],
  'demo-lan-room': ['局域网房间', '同一 Wi-Fi 下开房间对坐；复制后使用。'],
  'xiangqi-drill': ['象棋残局练习', '本地残局走子、合法提示与胜负判定。'],
  'mahjong-score': ['麻将计分器', '四人局流水与累计；常见番型加减分。'],
  'gomoku-local': ['五子棋同机', '15×15 人机或双人同机，战绩只存本机。'],
  'memory-flip': ['翻牌配对', '翻开配对，步数与用时记本地最佳。'],
  'tile-2048': ['2048', '滑动合成数字方块，本地最高分。'],
  'brick-break': ['打砖块', '挡板接球清层，关卡递增与本地最高关。'],
  'moba-minimap': ['迷你推塔战', '本地 bot 三路推塔小游戏；横屏优先。'],
  'royale-circle': ['收圈生存', '本地 bot 收圈生存；横屏优先。'],
  'fitness-log': ['健身打卡', '组数×次数、本周热力与组间休息。'],
  'news-clip': ['剪报匣', '标题链接本地剪报；标签、置顶与搜索。'],
  'journal-sticker': ['手帐贴纸本', '按日手记与心情贴纸；近七日可跳转。'],
  'req-board': ['需求看板', '三列流转、优先级与进度概览。'],
  'tutor-quiz': ['陪学小测本', '家长出题小测；即时解析与最佳成绩。'],
  'fraction-story': ['分数原理闯关', '家长讲解用的分数小游戏；进度本地保存。'],
  'ai-rewrite': ['文案润色', '流式润色一段文案；无模型时诚实失败。'],
  'ai-summarize': ['笔记摘要', '流式摘要长文；无模型时诚实失败。'],
  'ai-translate': ['中英互译', '中英对译。选方向，点翻译。'],
  'water-sip': ['一口水', '按杯记喝水，今日进度与近七日；只存本机。'],
  'sepzok-ledger': ['记账', '记收支、翻月、改分类；复制后可继续改。只存本机。'],
  'habit-dots': ['点阵习惯', '每日点亮习惯格，连续与本月点阵；只存本机。'],
  'countdown-board': ['倒数日', '重要日子倒数与已经过了几天；只存本机。'],
  'packing-kit': ['出行匣', '出行清单分袋勾选，模板可复用；只存本机。'],
  'recipe-box': ['家常匣', '家常菜谱卡片：食材、步骤与收藏；只存本机。'],
  'tip-split': ['聚餐分账', '人数、税额与小费，人均与抹零；只存本机。'],
  'focus-timer': ['一颗番茄', '专注/休息轮次与今日颗数；只存本机。'],
  'plant-care': ['绿植日历', '浇水间隔与下次浇水日；只存本机。'],
  'gift-notes': ['送礼备忘', '对象、日子与心意备忘；只存本机。'],
  'cloud-todo-store': ['待办库', '在我的服务上存待办列表，分享给客户端轻应用。'],
  'cloud-todo-client': ['待办', '粘贴待办库分享文本，读写同一份云端列表。须同一我的服务。'],
  'mascot-live-chat': [
    '角色实时聊',
    '自绘角色舞台：按住说话听写，本机短答，朗读回答。可选同步首页信息栏。',
  ],
  'weixin-desk': ['店招', '布置店卡，把链接发出去；客人留言回到随造。须我的服务，不代收付款。'],
  'weixin-chat': ['口信', '随造里的即时通讯：信匣、气泡、邀请码。可接通电脑上的助手，邀请别人一起聊。把链接发出去，对面不用装随造也能回。'],
  'shensui-ban': ['随身办', '开口就能办的私人助手。提醒、搜索、记下、朗读走本机网关，不用装电脑命令行。'],
  'color-cards': ['配色卡', '为一条素材备四色卡，可复制色值；只存本机。'],
  'caption-strip': ['字幕条', '为录屏备一句字幕与样式预览；只存本机。'],
  'snake-lane': ['贪吃蛇', '滑动转向吃点，本地最高分。'],
  'word-guess': ['五字猜', '四字成语，五次机会，颜色反馈与本地战绩。'],
  'breath-box': ['呼吸方', '四方呼吸计时，一轮吸-停-呼-停；只存本机。'],
  'sudoku-nine': ['数独九宫', '九宫填数，笔记与本地最佳用时。'],
  'reversi-local': ['黑白棋', '八路翻转，人机或双人同机。'],
  'grocery-run': ['买菜单', '按摊位勾选采购，模板可复用；只存本机。'],
  'movie-pick': ['今晚看', '从自己的片单里抽出一部；只存本机。'],
  'stretch-desk': ['工位拉伸', '坐姿伸展一轮，今日完成次数；只存本机。'],
  'mines-grid': ['扫雷格', '揭格标雷，难度与本地最佳用时。'],
  'slide-fifteen': ['移格十五', '十五数码滑块，步数与本地最佳。'],
  'connect-four': ['四子棋', '七列四连，人机或双人同机。'],
  'match-three': ['三消果', '相邻交换三消，关卡与本地最高分。'],
  'piano-tap': ['节奏点', '下落节拍点按，连击与最高分。'],
  'solitaire-klondike': ['纸牌接龙', '经典 Klondike 接龙，可重开与计步。'],
  'tetris-drop': ['方块落', '七种方块下落消除，本地最高分。'],
  'idiom-chain': ['成语接龙', '家长陪学成语接尾，本地关卡进度。'],
}

for (const slug of DEMO_SLUGS) {
  const dir = `src/lib/presets/${slug}`
  if (!fs.existsSync(path.join(root, dir, 'index.html'))) {
    console.warn(`skip missing demo preset dir: ${dir}`)
    continue
  }
  const copy = SHELF_COPY[slug] || [slug, `官方模板 ${slug}（复制使用）`]
  /** @type {Record<string, unknown>} */
  const entry = {
    slug,
    name: copy[0],
    description: copy[1],
    dir,
    entry: 'index.html',
    role: 'app',
  }
  if (slug.startsWith('demo-ai') || slug === 'ai-rewrite' || slug === 'ai-summarize') {
    entry.requestedCapabilities = [...LLM_CAPS]
  }
  if (slug === 'ai-translate' || slug === 'demo-translate') {
    entry.requestedCapabilities = [...TRANSLATE_CAPS]
  }
  if (slug === 'demo-decision') {
    entry.requestedCapabilities = [...DECISION_CAPS]
  }
  if (slug === 'demo-ai-chat' || slug === 'demo-ai-chat-stream') {
    entry.requestedCapabilities = [...LLM_CAPS, ...SPEECH_CAPS]
  }
  if (slug === 'demo-ai-chat-vision') {
    entry.requestedCapabilities = [...LLM_CAPS]
  }
  if (slug === 'demo-reply-chat' || slug === 'demo-reply-chat-stream') {
    entry.requestedCapabilities = [...SLM_CAPS]
  }
  if (slug === 'demo-speech-asr' || slug === 'demo-speech-asr-webaudio') {
    entry.requestedCapabilities = [...SPEECH_CAPS]
  }
  if (slug === 'demo-speech-tts') {
    entry.requestedCapabilities = [...SPEECH_SYNTH_CAPS]
  }
  if (slug === 'weixin-desk') {
    entry.requestedCapabilities = [...LLM_CAPS]
  }
  if (slug === 'weixin-chat' || slug === 'demo-media-pick') {
    entry.requestedCapabilities = [...MEDIA_CAPS]
  }
  if (slug === 'demo-activity-steps') {
    entry.requestedCapabilities = [...ACTIVITY_CAPS]
  }
  if (slug === 'mascot-live-chat') {
    entry.requestedCapabilities = [
      ...SLM_CAPS,
      {
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize', 'speech_synthesis'],
        description: '听写与朗读',
      },
    ]
  }
  if (slug === 'demo-web-search') {
    entry.requestedCapabilities = [
      {
        connectionId: 'sepzok-web',
        capabilities: ['web_search', 'news_headlines'],
        description: '联网搜索与时效新闻',
      },
    ]
  }
  if (slug === 'shensui-ban') {
    entry.requestedCapabilities = [
      ...LLM_CAPS,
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
    entry.acceptShare = { mimeTypes: ['text/plain', 'text/*'] }
  }
  if (slug === 'demo-share-receive') {
    entry.acceptShare = { mimeTypes: ['text/plain', 'text/*'] }
  }
  if (slug === 'demo-quick-actions') {
    entry.quickActions = [
      { id: 'write', label: '写一句' },
      { id: 'last', label: '看上次' },
    ]
  }
  if (slug === 'demo-action-provide') {
    entry.packageKey = 'demo-action-provide'
    entry.quickActions = [{ id: 'write', label: '记一条' }]
  }
  if (slug === 'demo-action-invoke') {
    entry.requestedCapabilities = [
      {
        connectionId: 'pkg:demo-action-provide',
        capabilities: ['write'],
        description: '记一条',
      },
    ]
  }
  if (slug === 'demo-list-preview' || slug === 'demo-home-widget') {
    entry.homeWidget = { entry: 'widget.html', size: 's' }
  }
  if (slug === 'demo-scan-dispatch') {
    entry.acceptScan = { prefixes: ['demosc:'] }
  }
  if (slug === 'cloud-todo-client') {
    entry.acceptScan = { prefixes: ['sepzok-cloud-todo:v1:'] }
  }
  if (slug === 'weixin-chat') {
    entry.acceptScan = {
      prefixes: ['/v1/weixin-chat/g/', '/v1/openclaw-weixin/q/'],
    }
  }
  if (slug === 'openclaw-weixin') {
    entry.acceptScan = {
      prefixes: ['/v1/openclaw-weixin/q/', 'https://liteapp.weixin.qq.com'],
    }
  }
  if (slug === 'demo-orientation' || slug === 'moba-minimap' || slug === 'royale-circle') {
    // preferredOrientation is set in app meta via Studio; package body is enough
  }
  PRESETS.push(entry)
}

const SHARED_VOICE_INPUT = 'src/lib/presets/shared/voice-input.js'
const SHARED_VOICE_LISTENING = 'src/lib/presets/shared/voice-listening.css'
const SHARED_SPEECH_PROVIDER_UI = 'src/lib/presets/shared/speech-provider-ui.js'
const SHARED_SPEECH_SURFACE_ERRORS = 'src/lib/presets/shared/speech-surface-errors.js'
const SHARED_LLM_PROVIDER_UI = 'src/lib/presets/shared/llm-provider-ui.js'
const SHARED_SLM_PROVIDER_UI = 'src/lib/presets/shared/reply-provider-ui.js'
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
const LLM_DEMO_PRESETS = new Set([
  'demo-ai-chat',
  'demo-ai-chat-stream',
  'demo-ai-chat-vision',
])
const SLM_DEMO_PRESETS = new Set(['demo-reply-chat', 'demo-reply-chat-stream'])

function presetExtraFiles(slug) {
  /** @type {Record<string, string>} */
  const extra = {}
  if (CHAT_VOICE_PRESETS.has(slug)) {
    extra['voice-input.js'] = SHARED_VOICE_INPUT
  }
  if (VOICE_LISTENING_PRESETS.has(slug)) {
    extra['voice-listening.css'] = SHARED_VOICE_LISTENING
  }
  if (SPEECH_DEMO_PRESETS.has(slug)) {
    extra['speech-provider-ui.js'] = SHARED_SPEECH_PROVIDER_UI
    extra['speech-surface-errors.js'] = SHARED_SPEECH_SURFACE_ERRORS
  }
  if (LLM_DEMO_PRESETS.has(slug)) {
    extra['llm-provider-ui.js'] = SHARED_LLM_PROVIDER_UI
  }
  if (SLM_DEMO_PRESETS.has(slug)) {
    extra['reply-provider-ui.js'] = SHARED_SLM_PROVIDER_UI
  }
  return Object.keys(extra).length ? extra : undefined
}

function readPresetFiles(dirRel, hostClientRel, extraFiles) {
  const abs = path.join(root, dirRel)
  /** @type {Record<string, string>} */
  const files = {}
  for (const name of fs.readdirSync(abs)) {
    const full = path.join(abs, name)
    if (!fs.statSync(full).isFile()) continue
    files[name] = fs.readFileSync(full, 'utf8')
  }
  if (extraFiles) {
    for (const [name, srcRel] of Object.entries(extraFiles)) {
      files[name] = fs.readFileSync(path.join(root, srcRel), 'utf8')
    }
  }
  if (!files['index.html']) {
    throw new Error(`Preset ${dirRel} missing index.html`)
  }
  if (hostClientRel && files['main.js']) {
    const client = fs.readFileSync(path.join(root, hostClientRel), 'utf8')
    files['main.js'] = `${client}\n${files['main.js']}`
  }
  return files
}

function toPackage(preset, files) {
  /** @type {Record<string, unknown>} */
  const app = {
    name: preset.name,
    description: preset.description,
    files,
    entry: preset.entry,
    messages: [],
    role: preset.role || 'app',
    presetId: preset.slug,
  }
  if (preset.acceptShare) {
    app.acceptShare = preset.acceptShare
  }
  if (preset.acceptScan) {
    app.acceptScan = preset.acceptScan
  }
  if (preset.quickActions) {
    app.quickActions = preset.quickActions
  }
  if (preset.homeWidget) {
    app.homeWidget = preset.homeWidget
  }
  if (preset.requestedCapabilities) {
    app.requestedCapabilities = preset.requestedCapabilities
  }
  if (preset.packageKey) {
    app.packageKey = preset.packageKey
  }
  return {
    format: 'sepzok-app',
    version: 1,
    exportedAt: new Date().toISOString(),
    app,
  }
}

const onlyArg = process.argv.find((a) => a.startsWith('--only='))
const onlySlugs = onlyArg
  ? new Set(
      onlyArg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null
if (onlySlugs) {
  for (const slug of onlySlugs) {
    if (!PRESETS.some((p) => p.slug === slug)) {
      throw new Error(`unknown --only slug: ${slug}`)
    }
  }
}

const officialDir = path.join(root, 'vendor', 'sepzok-samples')
const helloFile = 'hello-official.sepzok.json'
const helloPath = officialDir ? path.join(officialDir, helloFile) : ''
/** @type {Set<string>} */
const apkKeep = new Set()

fs.mkdirSync(outDir, { recursive: true })
if (officialDir) {
  fs.mkdirSync(officialDir, { recursive: true })
  if (!fs.existsSync(helloPath)) {
    throw new Error(`缺少官方示例包：${helloPath}`)
  }
}

const catalog = {
  format: 'sepzap-package-catalog',
  version: 1,
  packages: [],
}

/** @type {{ id: string, name: string, description: string, version: string, file: string, kind: string, sha256?: string }[]} */
const officialApps = officialDir
  ? [
      withCatalogSha256(
        {
          id: 'hello-official',
          name: 'Counter · 计数器',
          description: 'Local counter. No network or model required.',
          version: '1.0.0',
          file: helloFile,
          kind: 'app',
        },
        fs.readFileSync(helloPath, 'utf8'),
      ),
    ]
  : []

for (const preset of PRESETS) {
  if (onlySlugs && !onlySlugs.has(preset.slug)) continue
  const files = readPresetFiles(
    preset.dir,
    preset.hostClient,
    presetExtraFiles(preset.slug),
  )
  const fileName = `${preset.slug}.sepzok.json`
  const officialPath = officialDir ? path.join(officialDir, fileName) : ''
  const outPath = path.join(outDir, fileName)
  const pkg = withStableExportedAt(
    toPackage(preset, files),
    (officialPath && readTextIfExists(officialPath)) || readTextIfExists(outPath),
  )
  const body = `${JSON.stringify(pkg, null, 2)}\n`
  const embedInApk =
    preset.role === 'home' ||
    preset.slug.startsWith('demo-')
  if (embedInApk) {
    if (writeTextIfChanged(outPath, body)) {
      console.log(`wrote ${path.relative(root, outPath)}`)
    }
    apkKeep.add(fileName)
  }
  if (officialPath && writeTextIfChanged(officialPath, body)) {
    console.log(`wrote ${officialPath}`)
  }
  const role = preset.role || 'app'
  const kind = role === 'home' ? 'home' : 'app'
  if (embedInApk) {
    catalog.packages.push({
      slug: preset.slug,
      name: preset.name,
      description: preset.description,
      path: `/packages/${fileName}`,
      role,
    })
  }
  officialApps.push(
    withCatalogSha256(
      {
        id: preset.slug,
        name: preset.name,
        description: preset.description,
        version: '1.0.0',
        file: fileName,
        kind,
      },
      body,
    ),
  )
}

if (onlySlugs) {
  console.log(`--only wrote ${onlySlugs.size} package(s); catalogs unchanged`)
  process.exit(0)
}

const skinSample = path.join(outDir, 'reference-skin.sepzok-skin.json')
if (fs.existsSync(skinSample)) {
  const skinFile = 'reference-skin.sepzok-skin.json'
  const skinBody = fs.readFileSync(skinSample, 'utf8')
  if (officialDir) writeTextIfChanged(path.join(officialDir, skinFile), skinBody)
  let skinName = '参考主题'
  let skinDescription =
    '参考主题皮肤包（sepzap-skin）。设置 → 外观可安装。'
  try {
    const parsed = JSON.parse(skinBody)
    if (parsed?.skin?.label) skinName = String(parsed.skin.label)
    if (parsed?.skin?.description) skinDescription = String(parsed.skin.description)
  } catch {
    /* keep defaults */
  }
  apkKeep.add(skinFile)
  catalog.packages.push({
    slug: 'reference-skin',
    name: skinName,
    description: skinDescription,
    path: `/packages/${skinFile}`,
    role: 'skin',
  })
  officialApps.push(
    withCatalogSha256(
      {
        id: 'reference-skin',
        name: skinName,
        description: skinDescription,
        version: '1.0.0',
        file: skinFile,
        kind: 'skin',
      },
      skinBody,
    ),
  )
  if (officialDir) {
    console.log(`synced ${path.join(officialDir, skinFile)}`)
  }
}

const catalogPath = path.join(outDir, 'catalog.json')
const catalogBody = `${JSON.stringify(catalog, null, 2)}\n`
if (writeTextIfChanged(catalogPath, catalogBody)) {
  console.log(`wrote ${path.relative(root, catalogPath)} (${catalog.packages.length} packages)`)
}

for (const name of fs.readdirSync(outDir)) {
  if (name === 'catalog.json') continue
  if (!name.endsWith('.sepzok.json') && !name.endsWith('.sepzok-skin.json')) {
    continue
  }
  if (apkKeep.has(name)) continue
  fs.unlinkSync(path.join(outDir, name))
  console.log(`removed leftover ${path.relative(root, path.join(outDir, name))}`)
}

if (officialDir) {
  const officialCatalogPath = path.join(officialDir, 'catalog.json')
  const existingOfficialApps = (() => {
    try {
      const parsed = JSON.parse(readTextIfExists(officialCatalogPath) || '{}')
      return Array.isArray(parsed.apps) ? parsed.apps : []
    } catch {
      return []
    }
  })()
  const mergedOfficialApps = stampOfficialCatalogSha256(
    mergeOfficialCatalogApps(existingOfficialApps, officialApps),
    officialDir,
  ).filter((row) => {
    // Drop catalog rows whose pack file was removed (merge alone never deletes).
    if (!row || typeof row.file !== 'string' || !row.file) return true
    return fs.existsSync(path.join(officialDir, row.file))
  })
  const officialCatalogBody = `${JSON.stringify({ apps: mergedOfficialApps }, null, 2)}\n`
  if (writeTextIfChanged(officialCatalogPath, officialCatalogBody)) {
    console.log(
      `wrote ${officialCatalogPath} (${mergedOfficialApps.length} official apps)`,
    )
  }
}
