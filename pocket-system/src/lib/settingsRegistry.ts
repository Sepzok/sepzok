import type { SettingsPage } from './settingsNav.ts'
import { STUDIO_HARNESS_SETTINGS_PAGE } from './settings/settingsPageIds.assembled.ts'

export type DeveloperHubGroupTag = 'debug' | 'studio' | 'local'

export type SettingsHubPage =
  | 'account-cloud'
  | 'backup'
  | 'personalization'
  | 'ai-input'
  | 'device-connections'
  | 'data-privacy'
  | 'privacy'
  | 'help-feedback'
  | 'about'

export type SettingsRouteDefinition = {
  id: SettingsPage
  parent: SettingsPage
  titleKey?: string
  /** Search label when a plugin owns the navigation row. */
  searchTitleKey?: string
  previewKey?: string
  searchTerms?: readonly string[]
  searchable?: boolean
  /** Subgroup on the developer options hub. */
  developerHubGroup?: DeveloperHubGroupTag
}

const route = (
  id: SettingsPage,
  parent: SettingsPage,
  options: Omit<SettingsRouteDefinition, 'id' | 'parent'> = {},
): SettingsRouteDefinition => ({ id, parent, ...options })

/**
 * Settings information architecture.
 *
 * Rendering stays with each page component; navigation, back behavior, hubs,
 * and search all read this registry so a route cannot quietly live in a
 * second menu tree.
 */
export const SETTINGS_ROUTES: readonly SettingsRouteDefinition[] = [
  // Legacy id. The cloud-environment hub is gone; canonicalize sends it to account.
  route('online-official-features', 'account-cloud', { searchable: false }),
  route('ai-input', 'root', { searchable: false }),
  route('backup', 'data-privacy', { searchable: false }),
  route('account-cloud', 'root', { searchable: false }),
  route('personalization', 'root', {
    titleKey: 'settings.hub.personalization',
    previewKey: 'settings.hub.personalization.preview',
    searchTerms: [
      '外观',
      '主题',
      '壁纸',
      '图标',
      '动画',
      '切换',
      'appearance',
      'theme',
      'icon',
      'motion',
    ],
  }),
  route('device-connections', 'root', {
    titleKey: 'settings.hub.deviceConnections',
    previewKey: 'settings.hub.deviceConnections.preview',
    searchTerms: ['设备', '分享', '配对', '连接电脑', '添加设备', 'pair', 'connect', 'device', 'share'],
  }),
  route('privacy', 'root', {
    titleKey: 'settings.hub.privacy',
    previewKey: 'settings.hub.privacy.preview',
    searchTerms: ['隐私', '权限', '诊断', 'permissions', '联网', 'privacy', 'network'],
  }),
  route('data-privacy', 'root', {
    titleKey: 'settings.hub.dataPrivacy',
    previewKey: 'settings.hub.dataPrivacy.preview',
    searchTerms: ['数据', '数据管理', '存储', '恢复', 'data management', '备份', 'storage', 'backup'],
  }),
  route('help-feedback', 'root', {
    titleKey: 'settings.hub.helpFeedback',
    previewKey: 'settings.hub.helpFeedback.preview',
    searchTerms: ['帮助', '反馈', '说明', 'help', 'feedback'],
  }),
  route('about', 'root', {
    titleKey: 'settings.hub.about',
    previewKey: 'settings.hub.about.preview',
    searchTerms: ['版本', '更新', '协议', '许可', 'version', 'update', 'license'],
  }),

  route('language', 'root', {
    titleKey: 'chrome.language.title',
    searchTerms: ['语言', 'language', '中文', 'English', '简体中文'],
  }),
  route('appearance', 'personalization', {
    titleKey: 'settings.nav.appearance',
    previewKey: 'settings.nav.appearance.preview',
    searchTerms: ['浅色', '深色', '夜间模式', '暗色', '深色模式', 'dark mode', '系统', 'light', 'dark'],
  }),
  route('transition-speed', 'personalization', {
    titleKey: 'settings.nav.transitionSpeed',
    previewKey: 'settings.nav.transitionSpeed.preview',
    searchTerms: [
      '动画',
      '切换',
      '速度',
      '快',
      '慢',
      '关闭',
      'motion',
      'animation',
      'transition',
      'speed',
    ],
  }),
  route('wallpaper', 'personalization', {
    titleKey: 'settings.nav.wallpaper',
    searchTerms: ['图片', '背景', '壁纸', '桌面背景', 'wallpaper', 'photo', 'background'],
  }),
  route('icon-plate', 'personalization', {
    titleKey: 'settings.nav.iconPlate',
    previewKey: 'settings.nav.iconPlate.preview',
    searchTerms: [
      '图标',
      '背景',
      '透明',
      '白底',
      'icon',
      'background',
      'transparent',
    ],
  }),
  route('icon-look', 'personalization', {
    titleKey: 'settings.nav.iconLook',
    previewKey: 'settings.nav.iconLook.preview',
    searchTerms: [
      '图标',
      '外观',
      '图形',
      '线条',
      '阴影',
      'icon',
      'look',
      'glyph',
      'stroke',
      'shadow',
    ],
  }),
  route('home-appearance', 'personalization', {
    titleKey: 'settings.nav.homeAppearance',
    previewKey: 'settings.nav.homeAppearance.preview',
    searchTerms: ['首页', '颜色', '图标', 'home', 'icons'],
  }),
  route('create-prefs', 'personalization', {
    titleKey: 'settings.nav.createPrefs',
    previewKey: 'settings.nav.createPrefs.preview',
    searchTerms: ['制作', '创建', '偏好', 'create', 'preferences'],
  }),

  route('online-account', 'root', {
    titleKey: 'settings.page.online.account',
    searchTerms: [
      '账号', '账户', '登录', '注册账号', '创建账号', '注册账户', '退出', '密码', '找回密码', '忘记密码',
      'sign in', 'sign out', 'sign up', 'signup', 'create account', 'forgot password',
      'reset password', 'register', 'account', 'login', 'logout',
    ],
  }),
  route('online-connection', 'online-account', {
    titleKey: 'settings.page.online.connection',
    previewKey: 'settings.page.online.connection.preview',
    searchTerms: [
      '随造云',
      '离线',
      '服务',
      '连接',
      'cloud',
      'offline',
      'selfhost',
    ],
  }),
  route('online-pair-inbox', 'online-connection'),

  route('ai', 'root', {
    titleKey: 'settings.nav.ai',
    previewKey: 'settings.nav.ai.preview',
    searchTerms: [
      '助手', '人工智能', '对话模型', '默认模型', '模型服务', '大模型', '生图', '识图', 'chat model', 'default model', '密钥', '出图', '图像生成', '图片生成', '视频生成',
      'provider', 'model', 'api key', 'apikey', 'image generation', 'video generation',
    ],
  }),
  route('modules', 'root', {
    titleKey: 'settings.page.modules',
    previewKey: 'settings.nav.speech.preview',
    searchTerms: ['语音', '麦克风', '语音输入', '本机模型', '离线模型', 'microphone', 'voice', 'offline model', '听写', '朗读', '语音识别', '语音合成', '图像', '视频', 'asr', 'tts', 'speech', 'image', 'video'],
  }),
  route('keyboard', 'developer-hub', {
    searchTerms: ['输入法', '听写', 'IME'],
    searchable: false,
  }),
  route('ondevice-memory', 'modules', {
    titleKey: 'settings.page.ondeviceMemory',
    previewKey: 'settings.nav.ondeviceMemory.preview',
    searchTerms: ['本机模型', '内存', '模型占用', 'memory'],
    searchable: false,
  }),
  route('modules-item', 'modules'),
  route('speech-mic', 'modules', { searchable: false }),
  route('speech-engine', 'modules', { searchable: false }),
  route('speech-emotion-engine', 'modules', { searchable: false }),
  route('ai-purpose', 'ai', {
    titleKey: 'settings.ai.hub.pickSource',
    searchable: false,
  }),
  route('ai-provider', 'ai'),
  route('ai-provider-model', 'ai-provider'),
  route('ai-effort', 'ai'),
  route('ai-effort-cap', 'ai-effort'),
  route('ai-ondevice', 'modules'),
  route('ai-ondevice-model', 'modules'),
  route('ai-ondevice-image', 'modules'),

  route('gateway', 'developer-hub', {
    searchTerms: ['本机服务', 'computer', 'local'],
    searchable: false,
  }),
  route('gateway-pair', 'gateway', { titleKey: 'settings.page.gateway.pair' }),
  route('gateway-mcp', 'gateway', { titleKey: 'settings.page.gateway.mcp' }),
  route('gateway-packages', 'gateway', {
    titleKey: 'settings.page.gateway.packages',
  }),
  route('gateway-agent', 'gateway', { titleKey: 'settings.page.gateway.agent' }),
  route('gateway-agent-mcp', 'gateway-agent', {
    titleKey: 'settings.gateway.agent.mcpTitle',
  }),
  route('gateway-agent-other', 'gateway-agent', {
    titleKey: 'settings.gateway.agent.otherTitle',
  }),
  route('gateway-appGrant', 'gateway', {
    titleKey: 'settings.page.gateway.appGrant',
  }),
  route('gateway-audit', 'gateway', { titleKey: 'settings.page.gateway.audit' }),

  route('online-privacy', 'privacy', {
    titleKey: 'settings.page.online.privacy',
    searchTerms: ['共享诊断', '分析与改进', '自动发送', '共享会话内容', '隐私', 'consent', 'diagnostics'],
  }),
  route('online-legal', 'about', {
    titleKey: 'settings.page.online.legal',
    searchTerms: ['协议', '隐私政策', 'terms', 'privacy policy'],
  }),
  route('online-experience', 'online-privacy'),
  route('online-uploads', 'online-privacy', {
    titleKey: 'settings.page.online.uploads',
    searchTerms: [
      '已发送',
      '上传记录',
      '删除',
      'uploads',
      'sent',
      'delete',
    ],
  }),
  route('online-app-backup', 'data-privacy', {
    titleKey: 'settings.page.online.appBackup',
    previewKey: 'settings.cloud.backup.navPreview',
    searchTerms: ['云备份', '备份', '恢复', 'backup', 'restore'],
  }),
  route('local-data', 'data-privacy', {
    titleKey: 'settings.nav.localData',
    previewKey: 'settings.nav.localData.preview',
    searchTerms: ['导入', '导出', '清空数据', '本地备份', '本机数据', 'local backup', 'reset data', '清除', '本机导出', 'import', 'export', 'clear'],
  }),
  route('storage', 'data-privacy', {
    searchTitleKey: 'settings.nav.storage',
    searchTerms: ['磁盘', '存储空间', '清理缓存', '释放空间', '下载文件', 'storage', 'disk', 'clear cache', 'free up space', 'downloads'],
  }),
  route('points-manage', 'root', {
    titleKey: 'settings.nav.pointsManage',
    previewKey: 'settings.nav.pointsManage.preview',
    searchTerms: ['额度', '余额', '充值', '订阅', 'balance', 'credits', '购买', 'quota', 'subscription', 'billing'],
  }),
  route('network-audit', 'privacy', {
    titleKey: 'settings.nav.networkAudit',
    previewKey: 'settings.nav.networkAudit.preview',
    searchTerms: ['联网', '访问记录', '禁止网络', 'network', 'audit'],
  }),
  route('legal-doc', 'online-legal'),

  route('online-data', 'help-feedback', {
    // Deep-link alias for the feedback panel (send + my feedback). The hub
    // renders the panel directly, so this route title is the list, not a
    // second "发送反馈" layer.
    titleKey: 'settings.userFeedback.sentTitle',
    previewKey: 'settings.userFeedback.navPreview',
    searchTerms: ['发送反馈', '我的反馈', '处理记录', 'feedback', 'support'],
  }),
  route('online-journal', 'online-data'),

  route('appVersion', 'about', {
    titleKey: 'settings.nav.appVersion',
    searchTerms: ['版本', 'version'],
  }),
  route('application-update', 'about', {
    titleKey: 'settings.nav.appUpdate',
    previewKey: 'settings.nav.appUpdate.preview',
    searchTerms: ['版本', '升级', '检查更新', 'update', 'version'],
  }),
  route('application-update-source', 'application-update'),
  route('application-update-auto', 'application-update'),
  route('credits', 'about', {
    titleKey: 'settings.nav.credits',
    previewKey: 'settings.nav.credits.preview',
    searchTerms: ['作者', '素材', 'credits'],
  }),
  route('licenses', 'about', {
    titleKey: 'settings.nav.licenses',
    previewKey: 'settings.nav.licenses.preview',
    searchTerms: ['开源', '许可证', 'open source', 'license'],
  }),

  route('developer-hub', 'root', {
    titleKey: 'settings.nav.developerHub',
    previewKey: 'settings.nav.developerHub.preview',
    searchable: false,
  }),
  route('host-plugins', 'developer-hub', {
    titleKey: 'settings.nav.hostPlugins',
    previewKey: 'settings.nav.hostPlugins.preview',
    searchable: false,
    developerHubGroup: 'debug',
  }),
  route('studio-chrome', 'developer-hub', { searchable: false }),
  route(STUDIO_HARNESS_SETTINGS_PAGE, 'developer-hub', {
    titleKey: 'settings.nav.studioHarness',
    previewKey: 'settings.nav.studioHarness.preview',
    searchable: false,
    developerHubGroup: 'studio',
  }),
  route('harness', 'developer-hub', {
    titleKey: 'settings.nav.harness',
    previewKey: 'settings.nav.harness.preview',
    searchable: false,
    developerHubGroup: 'studio',
  }),
  route('harness-rules', 'harness', { searchable: false }),
  route('harness-sessions', 'harness', { searchable: false }),
  route('appAccess', 'developer-hub', {
    titleKey: 'settings.nav.appAccess',
    previewKey: 'settings.nav.appAccess.preview',
    searchable: false,
    developerHubGroup: 'studio',
  }),
  route('developer-sessions', 'developer-hub', {
    titleKey: 'settings.nav.sessions',
    previewKey: 'settings.nav.sessions.preview',
    searchable: false,
    developerHubGroup: 'debug',
  }),
  route('developer-session', 'developer-sessions', { searchable: false }),
  route('developer', 'developer-hub', {
    titleKey: 'settings.nav.developer',
    previewKey: 'settings.nav.developer.preview',
    searchable: false,
    developerHubGroup: 'debug',
  }),
  route('online-webhook', 'developer-hub', {
    titleKey: 'settings.page.diagnostics.webhook',
    previewKey: 'settings.diagnostics.webhook.navPreviewEmpty',
    searchable: false,
    developerHubGroup: 'debug',
  }),

  // Compatibility-only routes. They remain recognized for old history rows
  // but canonicalize into the current information architecture.
  route('online', 'data-privacy', { searchable: false }),
  route('connect', 'device-connections', { searchable: false }),
  route('archived', 'data-privacy', { searchable: false }),
  route('help', 'help-feedback', { searchable: false }),
  route('help-section', 'help', { searchable: false }),
  route('help-article', 'help-section', { searchable: false }),
  route('mode', 'root', { searchable: false }),
  route('user', 'account-cloud', { searchable: false }),
  route('user-privacy', 'data-privacy', { searchable: false }),
  route('user-account', 'account-cloud', { searchable: false }),
  route('user-diag', 'data-privacy', { searchable: false }),
  route('ai-official', 'ai', { searchable: false }),
  route('ai-byok', 'ai', { searchable: false }),
  route('ai-byok-endpoint', 'ai', { searchable: false }),
  route('ai-byok-cost', 'ai', { searchable: false }),
  route('ai-byok-catalog', 'ai', { searchable: false }),
  route('ai-byok-effort', 'ai', { searchable: false }),
  route('ai-byok-danger', 'ai', { searchable: false }),
  route('diagnostics', 'help-feedback', { searchable: false }),
  route('diagnostics-webhook', 'developer-hub', { searchable: false }),
  route('diagnostics-journal', 'online-data', { searchable: false }),
]

export const SETTINGS_PARENT = Object.fromEntries(
  SETTINGS_ROUTES.map(({ id, parent }) => [id, parent]),
) as Partial<Record<SettingsPage, SettingsPage>>

export function settingsRegistryChildren(
  parent: SettingsPage,
): readonly SettingsRouteDefinition[] {
  return SETTINGS_ROUTES.filter((item) => item.parent === parent)
}

export function settingsRegistryRoute(
  id: SettingsPage,
): SettingsRouteDefinition | undefined {
  return SETTINGS_ROUTES.find((item) => item.id === id)
}

export function searchableSettingsRoutes(): readonly SettingsRouteDefinition[] {
  return SETTINGS_ROUTES.flatMap((item) => {
    if (item.searchable === false) return []
    if (item.titleKey) return [item]
    return item.searchTitleKey ? [{ ...item, titleKey: item.searchTitleKey }] : []
  })
}
