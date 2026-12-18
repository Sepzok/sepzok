import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import { CATALOGS, catalogKeys } from './catalog.ts'
import { interpolate } from './interpolate.ts'
import {
  LOCALE_STORAGE_KEY,
  loadOrSeedLocale,
  localeFromNavigator,
  readStoredLocale,
  writeStoredLocale,
} from './storage.ts'
import {
  getLocale,
  setLocaleForTests,
  t,
  tZh,
} from './runtime.ts'
import type { Locale } from './types.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  memory.clear()
  setLocaleForTests('zh-CN')
})

describe('i18n storage', () => {
  it('seeds from navigator once', () => {
    installLocalStorageMock()
    assert.equal(loadOrSeedLocale('en-US'), 'en')
    assert.equal(readStoredLocale(), 'en')
    assert.equal(loadOrSeedLocale('zh-CN'), 'en')
  })

  it('localeFromNavigator keeps en and zh, other languages follow the channel fallback', () => {
    for (const fallback of ['zh-CN', 'en'] as const) {
      assert.equal(localeFromNavigator('en', fallback), 'en')
      assert.equal(localeFromNavigator('en-GB', fallback), 'en')
      assert.equal(localeFromNavigator('zh-CN', fallback), 'zh-CN')
      assert.equal(localeFromNavigator('zh-Hant-TW', fallback), 'zh-CN')
    }
    assert.equal(localeFromNavigator('ja', 'zh-CN'), 'zh-CN')
    assert.equal(localeFromNavigator('', 'zh-CN'), 'zh-CN')
    for (const fallback of ['en'] as const) {
      assert.equal(localeFromNavigator('ja', fallback), 'en')
      assert.equal(localeFromNavigator('fr-FR', fallback), 'en')
      assert.equal(localeFromNavigator(null, fallback), 'en')
    }
  })

  it('writeStoredLocale persists', () => {
    installLocalStorageMock()
    writeStoredLocale('en')
    assert.equal(localStorage.getItem(LOCALE_STORAGE_KEY), 'en')
  })
})

describe('i18n t()', () => {
  it('interpolates params', () => {
    assert.equal(interpolate('Hello {name}', { name: 'Ada' }), 'Hello Ada')
  })

  it('returns zh-CN catalog strings', () => {
    setLocaleForTests('zh-CN')
    assert.equal(t('chrome.tab.home'), '首页')
    assert.equal(t('chrome.tab.library'), '管理')
    assert.equal(t('chrome.tab.discover'), '发现')
    assert.equal(t('chrome.tab.settings'), '设置')
    assert.equal(t('settings.nav.harness'), '自动化规则')
    assert.equal(t('settings.nav.developerHub'), '开发者选项')
    assert.equal(t('settings.nav.sessions'), '会话详情')
    assert.equal(t('studio.effort.siege'), '仔细')
    assert.equal(t('settings.play.delivered', { name: '跃' }), '「跃」已保存到应用库')
    assert.equal(t('settings.draw.delivered', { name: '红点' }), '「红点」已保存到应用库')
    assert.equal(t('library.toast.playExported'), '已导出游戏包')
    assert.equal(
      t('settings.localData.exportOkAt', {
        where: t('settings.localData.exportWhereDownloads'),
        name: 'zaoget-backup-x.gz',
      }),
      '已保存到下载/zaoget-backup-x.gz',
    )
    assert.equal(
      t('settings.localData.exportOkAt', {
        where: t('settings.localData.exportWhereIos'),
        name: 'zaoget-backup-x.gz',
      }),
      '已保存到文件/zaoget-backup-x.gz',
    )
    assert.equal(
      t('settings.localData.exportOkAt', {
        where: t('settings.localData.exportWhereIos'),
        name: 'zaoget-backup-x.gz',
      }),
      '已保存到文件/zaoget-backup-x.gz',
    )
    assert.equal(t('library.toast.playImported', { name: '跃' }), '已导入游戏「跃」')
    assert.equal(
      t('settings.cloud.account.quotaNote', {
        limit: '10',
        reset: '2026-09-01',
      }),
      '本月赠送 10 点 · 2026-09-01 重置',
    )
    assert.equal(
      t('settings.cloud.account.quotaNotePaid', {
        limit: '10',
        reset: '2026-09-01',
      }),
      '本月 10 点 · 2026-09-01 重置',
    )
    assert.equal(t('settings.cloud.account.pointsLeft', { remaining: '9' }), '剩余 9 点')
    assert.equal(
      t('settings.ai.byok.monthPoints', { points: '12' }),
      '自备密钥 本月 12 点',
    )
  })

  it('returns English catalog strings', () => {
    setLocaleForTests('en')
    assert.equal(t('chrome.tab.home'), 'Home')
    assert.equal(t('chrome.tab.library'), 'Manage')
    assert.equal(t('chrome.tab.discover'), 'Discover')
    assert.equal(t('chrome.tab.settings'), 'Settings')
    assert.equal(t('settings.nav.appUpdate'), 'App update')
    assert.equal(
      t('settings.cloud.account.quotaNote', {
        limit: '10',
        reset: '2026-09-01',
      }),
      '10 credits granted this month · resets 2026-09-01',
    )
    assert.equal(
      t('settings.cloud.account.quotaNotePaid', {
        limit: '10',
        reset: '2026-09-01',
      }),
      '10 credits this month · resets 2026-09-01',
    )
    assert.equal(
      t('settings.cloud.account.pointsLeft', { remaining: '9' }),
      '9 credits left',
    )
  })

  it('tZh ignores UI locale', () => {
    setLocaleForTests('en')
    assert.equal(t('chrome.tab.settings'), 'Settings')
    assert.equal(tZh('chrome.tab.settings'), '设置')
    assert.equal(
      tZh('studio.autofix.userPrompt', { report: 'x' }).includes('预览运行出错'),
      true,
    )
  })

  it('getLocale reflects setLocaleForTests', () => {
    setLocaleForTests('en')
    assert.equal(getLocale(), 'en')
  })

  it('e2e locale lock wins over a later in-memory locale', () => {
    const el = { dataset: { pocketE2eLocale: 'en' } as Record<string, string> }
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: el },
      configurable: true,
    })
    try {
      setLocaleForTests('zh-CN')
      assert.equal(getLocale(), 'en')
      el.dataset.pocketE2eLocale = 'zh-CN'
      setLocaleForTests('en')
      assert.equal(getLocale(), 'zh-CN')
    } finally {
      Reflect.deleteProperty(globalThis, 'document')
    }
  })
})

describe('i18n catalog parity', () => {
  it('zh-CN and en have identical key sets', () => {
    const zh = catalogKeys('zh-CN')
    const en = catalogKeys('en')
    assert.deepEqual(zh, en)
    assert.ok(zh.length > 500)
  })

  it('AIGC short badge is locale-aware (EN has no CJK)', () => {
    assert.equal(CATALOGS['zh-CN']['studio.aigc.badgeShort'], 'AI生成')
    assert.equal(CATALOGS.en['studio.aigc.badgeShort'], 'AI-generated')
    assert.doesNotMatch(CATALOGS.en['studio.aigc.badgeShort'], /[\u4e00-\u9fff]/)

    setLocaleForTests('en')
    assert.equal(t('studio.aigc.badgeShort'), 'AI-generated')
    setLocaleForTests('zh-CN')
    assert.equal(t('studio.aigc.badgeShort'), 'AI生成')

    const badge = readFileSync(
      new URL('../../components/chat/AiGeneratedBadge.tsx', import.meta.url),
      'utf8',
    )
    assert.match(badge, /useT/)
    assert.match(badge, /studio\.aigc\.badgeShort/)
    assert.doesNotMatch(badge, /AIGC_LABEL_SHORT/)
    assert.doesNotMatch(badge, /AI生成/)
  })

  it('studio loop status copy has no context jargon', () => {
    for (const locale of ['zh-CN', 'en'] as Locale[]) {
      const warn = CATALOGS[locale]['studio.loop.tokenWarn80']
      assert.ok(warn)
      assert.doesNotMatch(
        warn,
        /上下文|context full|update_task_brief|新开一轮|new thread/i,
        locale,
      )
    }
  })

  it('Studio Auto does not mention a separate effort preflight', () => {
    for (const locale of ['zh-CN', 'en'] as Locale[]) {
      const cat = CATALOGS[locale]
      assert.equal(cat['studio.status.preflighting'], undefined)
      assert.equal(cat['studio.status.preflightResult'], undefined)
      assert.doesNotMatch(
        cat['settings.ai.effort.hint'] || '',
        /预判|Estimating effort|first picks Turbo/i,
        locale,
      )
      assert.doesNotMatch(
        cat['settings.ai.effort.standard.hint'] || '',
        /预判|may land/i,
        locale,
      )
    }
  })

  it('no empty message values', () => {
    for (const locale of ['zh-CN', 'en'] as Locale[]) {
      for (const [key, value] of Object.entries(CATALOGS[locale])) {
        assert.ok(value.trim().length > 0, `${locale} ${key} empty`)
      }
    }
  })

  it('AI and speech hub copy stays non-technical', () => {
    const zh = CATALOGS['zh-CN']
    const en = CATALOGS.en
    assert.equal(zh['settings.ai.hub.channels'], '对话服务')
    assert.equal(zh['settings.ai.official.mobileModels'], '官方对话模型')
    assert.equal(zh['settings.ai.official.restoreRecommended'], '恢复推荐')
    assert.equal(zh['settings.ai.hub.commonProviders'], '常用服务商')
    assert.equal(zh['settings.ai.hub.customConnections'], '自定义连接')
    assert.equal(zh['settings.ai.provider.custom'], '自定义服务')
    assert.equal(zh['settings.ai.hub.presetAdded'], '已添加')
    assert.equal(zh['settings.ai.provider.protocolChat'], 'OpenAI 兼容')
    assert.equal(zh['settings.ai.provider.protocolMessages'], 'Anthropic 兼容')
    assert.equal(en['settings.ai.hub.commonProviders'], 'Common providers')
    assert.equal(en['settings.ai.provider.protocolMessages'], 'Anthropic-compatible')
    assert.equal(zh['settings.ai.hub.moreProviders'], undefined)
    assert.equal(zh['settings.ai.presetTemplate'], undefined)
    assert.equal(zh['settings.ai.provider.addMessages'], undefined)
    assert.equal(zh['settings.ai.channel.byokSetup'], '接口设置')
    assert.doesNotMatch(zh['settings.ai.hub.hint'], /通道|配置套|运营台|BYOK/)
    const hub = readFileSync(new URL('../../components/AiHubPanel.tsx', import.meta.url), 'utf8')
    assert.doesNotMatch(hub, /settings\.ai\.slot\.text/)
    assert.doesNotMatch(hub, /settings\.ai\.slot\.visual/)
    assert.doesNotMatch(hub, /settings\.ai\.official\.pickSet/)
    assert.doesNotMatch(hub, /onNavigate\('ai-effort'/)
    assert.match(hub, /officialMobilePool/)
    assert.match(hub, /settings\.ai\.hub\.commonProviders/)
    assert.match(hub, /settings\.ai\.hub\.customConnections/)
    assert.doesNotMatch(hub, /presetTemplate|addMessages|消息接口/)
    assert.doesNotMatch(en['settings.ai.hub.hint'], /channel|BYOK|config set|ops/i)
    assert.doesNotMatch(zh['settings.speech.inputHint'], /加载才占内存|识别模型/)
    assert.doesNotMatch(en['settings.speech.inputHint'], /RAM|auto-load/i)
    assert.doesNotMatch(zh['settings.keyboard.hint'], /改写|云端识别|Paraformer/)
    assert.doesNotMatch(en['settings.keyboard.hint'], /rewrite|cloud recognition|Paraformer/i)
    assert.equal(zh['settings.keyboard.apps.builtin'], '内置语音输入')
    assert.equal(en['settings.keyboard.apps.builtin'], 'Built-in speech input')
    assert.equal(zh['settings.keyboard.apps.qwerty'], '全键盘')
    assert.equal(zh['settings.keyboard.apps.qwertyPreview'], '拼音键盘')
    assert.equal(en['settings.keyboard.apps.qwertyPreview'], 'Pinyin keyboard')
    assert.equal(zh['settings.appLog.open'], '查看本机日志')
    assert.doesNotMatch(zh['settings.appLog.hint'], /logcat|系统日志|adb/i)
    assert.doesNotMatch(en['settings.appLog.hint'], /logcat|adb/i)
    assert.equal(en['settings.keyboard.apps.qwerty'], 'QWERTY')
    assert.equal(zh['settings.speech.pack.speech-asr-ondevice-zh.title'], '中文听写（推荐）')
    assert.equal(zh['settings.speech.pack.speech-tts-ondevice-xiaoya.title'], '小雅')
    assert.equal(en['settings.speech.pack.speech-tts-ondevice-xiaoya.title'], 'Xiaoya')
    assert.equal(zh['settings.speech.pack.speech-tts-ondevice-instruct.title'], '带情感')
    assert.equal(zh['settings.speech.cloudAsrTitle'], '线上语音输入')
    assert.equal(en['settings.speech.cloudTtsTitle'], 'Online read-aloud')
    const titleKeys = [
      'settings.speech.pack.speech-asr-ondevice-light.title',
      'settings.speech.pack.speech-asr-ondevice-zh.title',
      'settings.speech.pack.speech-asr-ondevice-multilang.title',
      'settings.speech.pack.speech-tts-ondevice-xiaoya.title',
      'settings.speech.pack.speech-tts-ondevice-quality.title',
      'settings.speech.pack.speech-tts-ondevice-express.title',
      'settings.speech.pack.speech-tts-ondevice-instruct.title',
      'settings.speech.cloudAsrTitle',
      'settings.speech.cloudTtsTitle',
      'settings.speech.preferInput',
      'settings.speech.preferPlayback',
    ] as const
    const tech = /Whisper|Paraformer|SenseVoice|Piper|Kokoro|ZipVoice|CosyVoice|sherpa|豆包|Doubao/i
    for (const key of titleKeys) {
      assert.doesNotMatch(zh[key], tech, `zh ${key}`)
      assert.doesNotMatch(en[key], tech, `en ${key}`)
    }
    assert.match(zh['settings.speech.pack.speech-asr-ondevice-zh.more'], /Paraformer Small/)
    assert.match(en['settings.speech.pack.speech-tts-ondevice-xiaoya.more'], /Piper/)
    assert.match(zh['settings.speech.pack.speech-tts-ondevice-express.more'], /ZipVoice/)
    assert.match(zh['settings.speech.pack.speech-tts-ondevice-instruct.more'], /CosyVoice/)
    assert.match(zh['settings.speech.cloudAsr'], /豆包/)
    assert.match(en['settings.speech.cloudTts'], /Doubao/)
    assert.equal(zh['prompts.capabilityGrant.cap.speech_synthesis'], '本机朗读')
    assert.equal(en['prompts.capabilityGrant.cap.speech_synthesis'], 'Speech playback')
    assert.equal(zh['prompts.capabilityGrant.cap.speech_synthesis_online'], '在线朗读')
    assert.equal(en['prompts.capabilityGrant.cap.speech_synthesis_online'], 'Online speech')
    assert.equal(zh['prompts.capabilityGrant.cap.speech_recognize'], '本机听写')
    assert.equal(en['prompts.capabilityGrant.cap.speech_recognize'], 'Speech recognition')
    assert.equal(zh['prompts.capabilityGrant.cap.speech_recognize_online'], '在线听写')
    assert.equal(en['prompts.capabilityGrant.cap.speech_recognize_online'], 'Online dictation')
    assert.equal(zh['prompts.capabilityGrant.request.slm'], '本机问答')
    assert.equal(en['prompts.capabilityGrant.request.slm'], 'On-device AI')
    assert.equal(zh['prompts.capabilityGrant.request.llm'], '在线 AI')
    assert.equal(en['prompts.capabilityGrant.request.llm'], 'Online AI')
    const grantCopy = [
      'prompts.capabilityGrant.cap.speech_synthesis',
      'prompts.capabilityGrant.cap.speech_synthesis_online',
      'prompts.capabilityGrant.cap.speech_recognize',
      'prompts.capabilityGrant.cap.speech_recognize_online',
      'prompts.capabilityGrant.request.speech',
      'prompts.capabilityGrant.request.slm',
      'prompts.capabilityGrant.request.llm',
    ] as const
    const grantBanned = /豆包|Doubao|小模型|small model/i
    for (const key of grantCopy) {
      assert.doesNotMatch(zh[key], grantBanned, `zh ${key}`)
      assert.doesNotMatch(en[key], grantBanned, `en ${key}`)
    }
    assert.doesNotMatch(zh['settings.speech.testAsrUnavailable'], tech)
    assert.doesNotMatch(en['settings.speech.testAsrUnavailable'], tech)
    assert.doesNotMatch(zh['settings.speech.testTtsUnavailable'], tech)
    assert.doesNotMatch(en['settings.speech.testTtsUnavailable'], tech)
    assert.doesNotMatch(zh['settings.speech.pack.speech-tts-ondevice-express.summary'], /雷/)
    assert.doesNotMatch(zh['settings.speech.pack.speech-tts-ondevice-instruct.summary'], /MNN/)
  })

  it('first-run and dock copy name hold-to-talk', () => {
    const zh = CATALOGS['zh-CN']
    const en = CATALOGS.en
    assert.equal(zh['chrome.dock.holdToTalk'], '按住说话')
    assert.equal(en['chrome.dock.holdToTalk'], 'Hold to talk')
    assert.equal(zh['chrome.home.messageInput'], '输入消息')
    assert.equal(en['chrome.home.messageInput'], 'Message')
    assert.equal(zh['chrome.home.messageOrHoldToTalk'], '输入消息或按住说话')
    assert.equal(en['chrome.home.messageOrHoldToTalk'], 'Type or hold to talk')
    assert.equal(zh['chrome.home.info.tipLabel'], '提示')
    assert.equal(en['chrome.home.info.tipLabel'], 'Tip')
    assert.match(zh['chrome.home.info.tip.favorite'], /收藏/)
    assert.match(en['chrome.home.info.tip.holdTalk'], /Hold/)
    for (const [key, value] of Object.entries(zh)) {
      if (!key.startsWith('chrome.firstRun.')) continue
      assert.doesNotMatch(value, /吉祥物|小包|包包|Popal/)
    }
  })

  it('invite gate leads with experience; login stays secondary', () => {
    const zh = CATALOGS['zh-CN']
    const en = CATALOGS.en
    assert.equal(zh['chrome.firstRun.invite.skip'], '先体验')
    assert.equal(en['chrome.firstRun.invite.skip'], 'Try first')
    assert.equal(zh['chrome.inviteGate.or'], '或者')
    assert.equal(en['chrome.inviteGate.or'], 'or')
    assert.equal(zh['chrome.inviteGate.phonePlaceholder'], '请输入手机号')
    assert.equal(zh['chrome.inviteGate.codePlaceholder'], '6 位数字')
    assert.equal(zh['chrome.inviteGate.smsPlaceholder'], '请输入验证码')
    assert.equal(zh['chrome.inviteGate.smsSent'], '验证码已发送')
    assert.equal(en['chrome.inviteGate.smsSent'], 'Code sent')
    assert.equal(zh['chrome.inviteGate.sending'], '发送中…')
    assert.equal(en['chrome.inviteGate.sending'], 'Sending…')
    assert.ok(!('chrome.inviteGate.skipHint' in zh))
    assert.ok(!('chrome.firstRun.invite.skipHint' in zh))
    assert.doesNotMatch(zh['chrome.firstRun.invite.body'], /跳过/)
    assert.doesNotMatch(zh['chrome.inviteGate.body'], /跳过/)
    assert.doesNotMatch(zh['chrome.firstRun.invite.body'], /体验包/)
    assert.doesNotMatch(zh['chrome.inviteGate.body'], /体验包/)
    assert.doesNotMatch(en['chrome.firstRun.invite.body'], /[Ss]kip/)
    assert.doesNotMatch(en['chrome.inviteGate.body'], /[Ss]kip/)
    assert.doesNotMatch(en['chrome.firstRun.invite.body'], /experience packs/i)
    assert.doesNotMatch(en['chrome.inviteGate.body'], /experience packs/i)
    assert.doesNotMatch(zh['chrome.ondeviceSetup.firstRunBody'], /跳过/)
    assert.doesNotMatch(zh['chrome.ondeviceSetup.failed'], /跳过/)
  })

  it('login guides promise official models and backup, not a cloud app shelf', () => {
    const zh = CATALOGS['zh-CN']
    const en = CATALOGS.en
    const keys = [
      'chrome.channelGuide.loginBody',
      'chrome.intlSetup.cloud.guide.official.body',
    ] as const
    for (const key of keys) {
      assert.match(zh[key], /官方模型/)
      assert.match(zh[key], /云备份|意见反馈/)
      assert.doesNotMatch(zh[key], /云端应用/)
      assert.match(en[key], /official models/i)
      assert.match(en[key], /cloud backup|feedback/i)
      assert.doesNotMatch(en[key], /cloud apps/i)
    }
  })

  it('hold-to-talk names login; geek copy may offer on-device', () => {
    const zh = CATALOGS['zh-CN']
    const en = CATALOGS.en
    assert.match(zh['voiceChat.hold.needVoice'], /登录/)
    assert.doesNotMatch(zh['voiceChat.hold.needVoice'], /设置|本机|优先网络/)
    assert.match(en['voiceChat.hold.needVoice'], /[Ss]ign in/)
    assert.match(zh['chrome.capabilitySheet.body'], /登录/)
    assert.doesNotMatch(zh['chrome.capabilitySheet.body'], /本机|设置/)
    assert.match(zh['chrome.capabilitySheet.bodyLocal'], /下载语音/)
    assert.doesNotMatch(zh['chrome.capabilitySheet.bodyLocal'], /启用本机/)
    assert.match(zh['studio.composer.openSpeechSettingsLocal'], /下载语音/)
    assert.doesNotMatch(zh['studio.composer.openSpeechSettingsLocal'], /启用本机/)
    assert.doesNotMatch(zh['chrome.ondeviceSetup.failed'], /跳过/)
  })

  it('talk entry is hold, not pull-up', () => {
    const zh = CATALOGS['zh-CN']
    const en = CATALOGS.en
    assert.match(zh['voiceChat.hold.tapHint'], /按住/)
    assert.doesNotMatch(zh['voiceChat.hold.tapHint'], /指认|往上拔|往上拨/)
    assert.match(en['voiceChat.hold.tapHint'], /[Hh]old/)
    assert.doesNotMatch(en['voiceChat.hold.tapHint'], /[Pp]ull up/)
    assert.match(zh['chrome.firstRun.makeLead'], /按住/)
    assert.doesNotMatch(zh['chrome.firstRun.makeLead'], /往上拔|往上拨/)
    assert.match(en['chrome.firstRun.makeLead'], /hold/)
    assert.doesNotMatch(en['chrome.firstRun.makeLead'], /[Pp]ull up/)
  })

  it('login and cloud consumer copy does not name env vars or destination URLs', () => {
    for (const locale of ['zh-CN', 'en'] as Locale[]) {
      const dest = CATALOGS[locale]['settings.cloud.privacy.destination']
      const dest2 = CATALOGS[locale]['settings.cloud.service.destination']
      assert.equal(dest, undefined, `${locale} privacy.destination`)
      assert.equal(dest2, undefined, `${locale} service.destination`)
      assert.doesNotMatch(
        CATALOGS[locale]['settings.cloud.localBuild'] || '',
        /L0|VITE_|docs\//,
      )
      assert.doesNotMatch(
        CATALOGS[locale]['errors.cloud.connectFailed'] || '',
        /\{base\}|VITE_|L0/,
      )
    }
  })

  it('zh-CN copy drops confrontational 做什么 / 干什么 / 说清楚', () => {
    const zh = CATALOGS['zh-CN']
    const tone = /想做什么|用来干什么|怎么说清楚|一句话说清楚|想做点什么|说说想改的|这次操作：|这次没|这次修改|这次申请|这次生成|这次制作|这次要带|这次分享|这次大约|这次投屏|这次上传|这次传输/
    for (const [key, value] of Object.entries(zh)) {
      assert.doesNotMatch(value, tone, key)
    }
    assert.equal(zh['studio.chat.empty']?.startsWith('描述你的需求'), true)
    assert.equal(zh['studio.createPlan.quoteHint'], '写下意见')
    assert.equal(zh['studio.createPlan.quotePlaceholder'], '说明此项如何修改')
    assert.equal(CATALOGS.en['studio.createPlan.quoteHint'], 'Write an opinion')
    assert.equal(
      CATALOGS.en['studio.createPlan.quotePlaceholder'],
      'Write how to change this',
    )
    assert.doesNotMatch(zh['studio.createPlan.quoteHint'], /输入框|可以在|下面/)
    assert.doesNotMatch(
      zh['studio.createPlan.quotePlaceholder'],
      /输入框|可以在|下面|发消息/,
    )
    assert.equal(zh['studio.composer.placeholder.online'], '发消息或按住说话')
    assert.equal(CATALOGS.en['studio.composer.placeholder.online'], CATALOGS.en['chrome.home.messageOrHoldToTalk'])
    assert.equal(zh['studio.composer.placeholderTyped'], '发消息')
    assert.doesNotMatch(zh['studio.composer.placeholderTyped'], /按住说话/)
    assert.equal(CATALOGS.en['studio.composer.placeholderTyped'], 'Message')
    assert.doesNotMatch(
      CATALOGS.en['studio.composer.placeholderTyped'],
      /hold to talk/i,
    )
    assert.equal(zh['prompts.gatewayConfirm.action'], '要访问：{name}')
    assert.equal(zh['studio.createIm.invite'], '描述你想做的应用')
    assert.equal(zh['studio.createIm.inviteLead'], '在下方输入，发送后开始制作。')
    assert.equal(CATALOGS.en['studio.createIm.invite'], 'Write what to make')
    assert.equal(
      CATALOGS.en['studio.createIm.inviteLead'],
      'Write it below. Send to start.',
    )
    assert.equal(zh['studio.createIm.askCategory'], '选择用途')
    assert.equal(CATALOGS.en['studio.createIm.askCategory'], 'Pick a purpose')
    assert.equal(zh['chrome.createGuide.picker.title'], '描述你想创建的应用')
    assert.equal(CATALOGS.en['chrome.createGuide.picker.title'], 'Write what to make')
    assert.equal(zh['chrome.createGuide.picker.topicsIn'], '在{category}里')
    assert.equal(CATALOGS.en['chrome.createGuide.picker.topicsIn'], 'In {category}')
  })

  it('zh-CN copy has no notes-app wording', () => {
    const zh = CATALOGS['zh-CN']
    const oldNotes = /在记笔记|工作笔记（不是最终回答）|记下提醒：|记下要点：|先记下：|正在记下/
    for (const [key, value] of Object.entries(zh)) {
      assert.doesNotMatch(value, oldNotes, key)
    }
  })

  it('account copy does not ask for a billing access key', () => {
    for (const [key, value] of Object.entries(CATALOGS['zh-CN'])) {
      assert.doesNotMatch(key, /billingKey/, key)
      assert.doesNotMatch(value, /访问密钥/, key)
    }
    for (const key of Object.keys(CATALOGS.en)) {
      assert.doesNotMatch(key, /billingKey/, key)
    }
  })

  it('zh-CN chrome and library copy does not use 消费 jargon', () => {
    const zh = CATALOGS['zh-CN']
    for (const [key, value] of Object.entries(zh)) {
      if (!key.startsWith('chrome.') && !key.startsWith('library.')) continue
      assert.doesNotMatch(value, /消费/, key)
    }
    assert.doesNotMatch(CATALOGS.en['chrome.createGuide.picker.refsHint'], /consumer examples/i)
  })
})
