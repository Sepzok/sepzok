import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { chromeZh } from './locales/zh-CN/chrome.ts'
import { chromeEn } from './locales/en/chrome.ts'
import { errorsEn } from './locales/en/errors.ts'
import { errorsZh } from './locales/zh-CN/errors.ts'
import { helpZh } from './locales/zh-CN/help.ts'
import { libraryEn } from './locales/en/library.ts'
import { libraryZh } from './locales/zh-CN/library.ts'
import { promptsZh } from './locales/zh-CN/prompts.ts'
import { settingsZh } from './locales/zh-CN/settings.ts'
import { interpolate } from './interpolate.ts'
import {
  IDEA_CAPABILITIES,
  IDEA_CAPABILITY_COMBOS,
  IDEA_CAPABILITY_GROUPS,
} from '../createGuide/ideaCapabilities.ts'
import { studioEn } from './locales/en/studio.ts'
import { studioZh } from './locales/zh-CN/studio.ts'
import { ORAL_STATUS_PATTERN } from './oralStatusPattern.ts'

describe('create copy: drop 做一页', () => {
  it('listed user-facing keys drop 做一页 and 跟默认', () => {
    const rows: Array<[string, string]> = [
      ['chrome.createGuide.picker.title', chromeZh['chrome.createGuide.picker.title']],
      ['chrome.createGuide.picker.body', chromeZh['chrome.createGuide.picker.body']],
      ['chrome.createGuide.brief.start', chromeZh['chrome.createGuide.brief.start']],
      ['settings.hostPlugin.slmFacade.summary', settingsZh['settings.hostPlugin.slmFacade.summary']],
      ['settings.hostPlugin.llmOnDevice.summary', settingsZh['settings.hostPlugin.llmOnDevice.summary']],
      ['settings.ondevice.hubPreview', settingsZh['settings.ondevice.hubPreview']],
      ['settings.ondevice.hint', settingsZh['settings.ondevice.hint']],
      ['settings.ondevice.current', settingsZh['settings.ondevice.current']],
      ['settings.ondevice.model.qwen35_4b', settingsZh['settings.ondevice.model.qwen35_4b']],
      ['settings.ondevice.model.qwen35_9b', settingsZh['settings.ondevice.model.qwen35_9b']],
      ['settings.ai.capability.text.hint', settingsZh['settings.ai.capability.text.hint']],
    ]
    for (const [key, value] of rows) {
      assert.doesNotMatch(value, /做一页/, key)
      assert.doesNotMatch(value, /跟默认/, key)
    }
    assert.doesNotMatch(chromeZh['chrome.createGuide.awaitSend'], /对照/)
    assert.doesNotMatch(chromeZh['chrome.createGuide.brief.loading'], /对照/)
    assert.match(chromeZh['chrome.createGuide.brief.loading'], /确认|开始制作/)
  })

  it('home empty CTA uses 创建, not 做一件 / 小事', () => {
    const keys = [
      'chrome.inUse.empty',
      'chrome.empty.home.body',
      'chrome.empty.home.make',
      'chrome.empty.home.line0',
      'chrome.empty.home.line1',
      'chrome.empty.widgets.body',
      'chrome.empty.widgets.make',
      'chrome.firstRun.makeLead',
      'chrome.firstRun.makeLeadTap',
      'chrome.firstRun.chip.self',
      'chrome.firstRun.bound',
      'chrome.firstRun.seed.self',
    ] as const
    for (const key of keys) {
      assert.doesNotMatch(chromeZh[key], /做一件|做第一件|做一页/, key)
      if (key !== 'chrome.empty.home.line1') {
        assert.doesNotMatch(chromeZh[key], /小事/, key)
      }
    }
    assert.equal(chromeZh['chrome.empty.home.line1'], '从一件小事开始创建。')
    assert.equal(chromeZh['chrome.empty.home.make'], '创建')
    assert.equal(chromeZh['chrome.empty.home.same'], '做同款')
    assert.equal(chromeZh['chrome.empty.home.remixTitle'], '从示例开始')
    assert.equal(chromeEn['chrome.empty.home.remixTitle'], 'Start from an example')
    assert.doesNotMatch(chromeZh['chrome.empty.home.body'], /示例提示词|不用填/)
    assert.equal(
      chromeZh['chrome.empty.home.body'],
      '可在「发现」点「做同款」，或自行创建。',
    )
    assert.equal(
      chromeZh['chrome.inUse.empty'],
      '首页暂无应用。可在「发现」点「做同款」，或自行创建。',
    )
    assert.doesNotMatch(chromeZh['chrome.empty.home.body'], /互联|我的设备|底栏/)
    assert.doesNotMatch(chromeZh['chrome.inUse.empty'], /互联|我的设备|底栏/)
    assert.doesNotMatch(
      chromeEn['chrome.empty.home.body'],
      /Linked|My devices|bottom strip/i,
    )
    assert.doesNotMatch(
      chromeEn['chrome.inUse.empty'],
      /Linked|My devices|bottom strip/i,
    )
    assert.equal(chromeZh['chrome.empty.widgets.make'], '创建')
    assert.equal(helpZh['help.article.start-first.title'], '创建第一个应用')
    assert.equal(
      chromeZh['chrome.createGuide.picker.customPlaceholder'],
      '描述你想做的轻应用…',
    )
    assert.doesNotMatch(
      chromeZh['chrome.createGuide.picker.customPlaceholder'],
      /一句话/,
    )
    assert.doesNotMatch(chromeZh['chrome.createGuide.picker.body'], /一句话|写一句/)
    assert.doesNotMatch(chromeZh['chrome.createGuide.picker.line2'], /一句话|写一句/)
    assert.doesNotMatch(helpZh['help.article.home-inuse.body'], /做一件|先摸一件/)
    assert.match(helpZh['help.article.discover-try.body'], /做同款/)
    assert.doesNotMatch(helpZh['help.article.discover-try.body'], /官方模板/)
    assert.doesNotMatch(helpZh['help.article.discover-try.body'], /下面还有/)
    assert.doesNotMatch(helpZh['help.article.home-dictate.body'], /做一件/)
    assert.doesNotMatch(libraryZh['library.home.widget.emptyBody'], /做一件/)
    assert.doesNotMatch(settingsZh['settings.nav.createGuide.preview'], /做一件/)
    assert.doesNotMatch(studioZh['studio.tip.firstSuccessModify.body'], /小事/)
  })
})

describe('create copy: test label', () => {
  it('locks 测试 and does not rename the test control to 体验', () => {
    assert.equal(studioZh['studio.createIm.preview'], '测试')
    assert.equal(studioEn['studio.createIm.preview'], 'Test')
    assert.equal(studioZh['studio.createIm.saveStatus.savedAt'], '{time}已保存')
    assert.equal(studioEn['studio.createIm.saveStatus.savedAt'], 'Saved {time}')
    assert.equal(studioZh['studio.createIm.workPhase.plan'], undefined)
    assert.equal(studioEn['studio.createIm.workPhase.making'], undefined)
    assert.notEqual(studioZh['studio.createIm.preview'], '体验')
    assert.notEqual(studioZh['studio.createIm.preview'], '试用')
  })
})

describe('create copy: fail/done status uses industry wording, not 做成/做好', () => {
  it('locks soft fail, create IM status, save, continue, and pack/repair', () => {
    assert.equal(errorsZh['errors.soft.generic'], '操作失败，请重试。')
    assert.equal(errorsEn['errors.soft.generic'], 'Something went wrong. Please try again.')
    assert.equal(studioZh['studio.createIm.process'], '过程')
    assert.equal(studioEn['studio.createIm.process'], 'Process')
    assert.equal(studioZh['studio.createIm.processEmpty'], '开始制作后，这里会显示制作过程。')
    assert.equal(
      studioEn['studio.createIm.processEmpty'],
      'Once making starts, the process log appears here.',
    )
    assert.equal(studioZh['studio.createIm.previewEmpty'], '第一版完成后，可在这里预览。')
    assert.equal(
      studioEn['studio.createIm.previewEmpty'],
      'After the first version is ready, try it here.',
    )
    assert.equal(
      studioZh['studio.createPlan.empty'],
      '还没有计划。先在对话中说明需求，确认后开始制作。',
    )
    assert.equal(
      studioEn['studio.createPlan.empty'],
      'No plan yet. Write what to include in chat, then confirm before making.',
    )
    assert.equal(
      studioZh['studio.createPlan.autoMakeAsk'],
      '计划已写好。以后计划写好后自动开始制作吗？',
    )
    assert.equal(
      studioEn['studio.createPlan.autoMakeAsk'],
      'Plan is ready. Start making automatically when a plan is ready?',
    )
    assert.equal(studioZh['studio.createPlan.autoMakeAccept'], '自动开始')
    assert.equal(studioEn['studio.createPlan.autoMakeAccept'], 'Yes, start now')
    assert.equal(studioZh['studio.createPlan.autoMakeDecline'], '手动开始')
    assert.equal(studioEn['studio.createPlan.autoMakeDecline'], "I'll tap Start")
    assert.equal(
      studioZh['studio.createPlan.autoMakeRunning'],
      '已自动开始',
    )
    assert.equal(
      studioEn['studio.createPlan.autoMakeRunning'],
      'Started automatically',
    )
    assert.equal(
      studioZh['studio.createPlan.autoMakeStartingIn'],
      '{seconds} 秒后开始制作',
    )
    assert.equal(
      studioEn['studio.createPlan.autoMakeStartingIn'],
      'Starting in {seconds}s',
    )
    assert.equal(studioZh['studio.createPlan.autoMakeWaitCancel'], '取消')
    assert.equal(studioEn['studio.createPlan.autoMakeWaitCancel'], 'Cancel')
    assert.equal(studioZh['studio.createPlan.autoMakeWaitHold'], '稍等')
    assert.equal(studioEn['studio.createPlan.autoMakeWaitHold'], 'Wait')
    assert.equal(studioZh['studio.createIm.hideProcess'], '隐藏')
    assert.equal(studioEn['studio.createIm.hideProcess'], 'Hide')
    assert.equal(studioZh['studio.createIm.status.failed'], '失败')
    assert.equal(studioEn['studio.createIm.status.failed'], 'Failed')
    assert.equal(studioZh['studio.createIm.saveStatus.failed'], '保存失败')
    assert.equal(studioEn['studio.createIm.saveStatus.failed'], 'Save failed')
    assert.equal(
      studioZh['studio.continue.hint.error'],
      '上一轮失败。点「继续」重试。',
    )
    assert.equal(
      studioEn['studio.continue.hint.error'],
      'The last round failed. Tap Continue to try again.',
    )
    assert.equal(errorsZh['errors.packApk.iconFailed'], '应用图标生成失败，请稍后重试。')
    assert.equal(
      errorsEn['errors.packApk.iconFailed'],
      'Could not generate the app icon. Please try again.',
    )
    assert.equal(libraryZh['library.apps.packApk.iconFailed'], '应用图标生成失败，请稍后再试。')
    assert.equal(libraryEn['library.apps.packApk.iconFailed'], errorsEn['errors.packApk.iconFailed'])
    assert.equal(libraryZh['library.apps.packApk.save'], '保存安装包')
    assert.equal(libraryEn['library.apps.packApk.save'], 'Save install package')
    assert.equal(
      libraryZh['library.apps.packApk.bodyDesktop'],
      '用手机扫码安装「{name}」。',
    )
    assert.equal(libraryZh['library.apps.packApk.checkin.title'], '安装为独立应用')
    assert.equal(libraryZh['library.apps.packApk.checkin.body'], '「{name}」已安装成功吗？')
    assert.equal(libraryZh['library.apps.packApk.checkin.done'], '已安装')
    assert.equal(libraryZh['library.apps.packApk.checkin.retry'], '重新安装')
    assert.equal(libraryZh['library.apps.packApk.checkin.later'], '以后再说')
    assert.equal(libraryEn['library.apps.packApk.checkin.title'], 'Install as standalone app')
    assert.equal(libraryEn['library.apps.packApk.checkin.body'], 'Is “{name}” installed?')
    assert.equal(libraryEn['library.apps.packApk.checkin.done'], 'It’s installed')
    assert.equal(libraryEn['library.apps.packApk.checkin.retry'], 'Install again')
    assert.equal(libraryEn['library.apps.packApk.checkin.later'], 'Not now')
    assert.doesNotMatch(libraryZh['library.apps.packApk.checkin.body'], /系统安装器|取消/)
    assert.doesNotMatch(libraryEn['library.apps.packApk.checkin.body'], /installer|cancel/i)
    assert.equal(libraryZh['library.apps.packApk.fit.works'], '对方能用：{list}')
    assert.equal(libraryZh['library.apps.packApk.fit.blocked'], '对方无法使用：{list}')
    assert.equal(
      libraryZh['library.apps.packApk.fit.needsSetup'],
      '对方需先下载模型：{list}',
    )
    assert.equal(chromeZh['chrome.boot.pageFailed'], '页面打开失败。')
    assert.doesNotMatch(chromeZh['chrome.boot.pageFailed'], /这一页|打不开/)
    assert.equal(errorsZh['errors.webPage.failed'], '页面打开失败')
    assert.doesNotMatch(errorsZh['errors.webPage.failed'], /打不开/)
    assert.equal(errorsZh['errors.player.needChat'], '应用需要 AI 对话能力。')
    assert.doesNotMatch(errorsZh['errors.player.needChat'], /模板|网关|设置/)
    assert.doesNotMatch(libraryZh['library.apps.packApk.fit.blocked'], /模板|正式|调试|打不开/)
    assert.equal(errorsZh['errors.cloud.repairInstallFailed'], '安装失败，请重试。')
  })

  it('locks done / unfinished chips and forbids leftover oral status', () => {
    assert.equal(studioZh['studio.status.agentDone'], '本轮已完成')
    assert.equal(studioEn['studio.status.agentDone'], 'This round is done')
    assert.equal(studioZh['studio.notify.run.done'], '修改已完成，点击查看')
    assert.equal(studioZh['studio.endCheck.completeFallback'], '本轮已完成')
    assert.equal(studioZh['studio.endCheck.incompleteFallback'], '本轮尚未完成')
    assert.equal(studioZh['studio.createIm.status.done'], '已完成')
    assert.equal(studioZh['studio.overlay.status.reply'], '已完成')
    assert.equal(studioZh['studio.overlay.status.continue'], '未完成')
    assert.equal(studioZh['studio.chrome.bubble.kind.continue'], '未完成')
    assert.equal(chromeZh['chrome.inUse.draftBadge'], '未完成')
    assert.equal(
      chromeZh['chrome.inUse.emptyStarterOpen'],
      '应用尚未完成，请继续创建。',
    )
    assert.equal(
      chromeEn['chrome.inUse.emptyStarterOpen'],
      'This app is still empty. Continue creating.',
    )
    assert.doesNotMatch(
      chromeZh['chrome.inUse.emptyStarterOpen'],
      /模板|空模板|write_file|创作页/,
    )
    assert.doesNotMatch(
      chromeEn['chrome.inUse.emptyStarterOpen'],
      /template|write_file|editor/i,
    )
    assert.equal(
      studioZh['studio.create.revealNotReady'],
      '正式版尚未准备好，完成后点这里即可进入。',
    )
    assert.equal(
      studioEn['studio.create.revealNotReady'],
      'The live app isn’t ready yet. Tap here once the first version is ready.',
    )
    assert.doesNotMatch(
      studioZh['studio.create.revealNotReady'],
      /敬请期待|还没准备好|Coming soon/i,
    )
    assert.doesNotMatch(
      studioEn['studio.create.revealNotReady'],
      /coming soon|敬请期待/i,
    )
    assert.equal(libraryZh['library.apps.emptyLine2'], '保存的应用会显示在这里。')
    assert.equal(settingsZh['settings.nav.createGuide'], '重看创建引导')
    assert.equal(studioZh['studio.tip.firstSuccessModify.title'], '应用已可使用')
    assert.doesNotMatch(
      studioZh['studio.tip.firstSuccessModify.body'],
      /联机|立体游戏|系统返回|录屏/,
    )
    assert.doesNotMatch(
      studioEn['studio.tip.firstSuccessModify.body'],
      /online games|3D games|System Back|screen-record/i,
    )
    assert.match(helpZh['help.article.make-preview.body'], /完成后，应用会出现在首页/)
    assert.match(helpZh['help.article.home-inuse.body'], /未完成的应用带有标记/)
    assert.match(helpZh['help.article.start-what.body'], /创建完成的应用保存在本机/)
    assert.match(helpZh['help.article.library-shelves.body'], /你创建或添加的/)
    assert.match(helpZh['help.article.create-play.body'], /完成后保存到应用库/)

    const oral = ORAL_STATUS_PATTERN
    const zhStatus = [
      errorsZh['errors.soft.generic'],
      studioZh['studio.status.agentDone'],
      studioZh['studio.notify.run.done'],
      studioZh['studio.notify.run.stopped'],
      studioZh['studio.endCheck.completeFallback'],
      studioZh['studio.endCheck.incompleteFallback'],
      studioZh['studio.endCheck.incompleteUser'],
      studioZh['studio.endCheck.effortCapUser'],
      studioZh['studio.continue.hint'],
      studioZh['studio.continue.hint.incomplete'],
      studioZh['studio.continue.hint.effort_cap'],
      studioZh['studio.continue.hint.aborted'],
      studioZh['studio.continue.hint.error'],
      studioZh['studio.status.agentStopped'],
      studioZh['studio.createIm.status.failed'],
      studioZh['studio.createIm.saveStatus.failed'],
      studioZh['studio.createIm.brainstormFail'],
      studioZh['studio.createPrefs.q.form'],
      studioZh['studio.ask.acceptLayout'],
      studioZh['studio.ask.layoutQuestion'],
      studioZh['studio.effort.hint.uncapped'],
      studioZh['studio.tip.firstSuccessModify.body'],
      studioZh['studio.chrome.bubble.kind.continue'],
      studioZh['studio.overlay.status.continue'],
      studioZh['studio.overlay.status.reply'],
      studioZh['studio.hud.killedWhileBusy'],
      studioZh['studio.previewCheck.otherPage'],
      chromeZh['chrome.inUse.draftBadge'],
      chromeZh['chrome.inUse.emptyStarterOpen'],
      chromeZh['chrome.ondeviceSetup.failed'],
      chromeZh['chrome.invoke.notice.generic'],
      chromeZh['chrome.media.scan.noCode'],
      libraryZh['library.apps.emptyLine2'],
      libraryZh['library.trial.resetOneSkipped'],
      helpZh['help.article.make-preview.body'],
      helpZh['help.article.home-inuse.body'],
      helpZh['help.article.start-what.body'],
      helpZh['help.article.library-shelves.body'],
      helpZh['help.article.ask-game.body'],
      helpZh['help.article.create-play.body'],
      helpZh['help.article.create-p3d.body'],
      helpZh['help.article.create-draw.body'],
      settingsZh['settings.nav.createGuide'],
      settingsZh['settings.ai.effort.uncapped.hint'],
      settingsZh['settings.hostPlugin.speechIme.summary'],
      settingsZh['settings.sessions.stop.incomplete'],
      settingsZh['settings.appLog.failed'],
      settingsZh['settings.ondevice.downloadFailed'],
      settingsZh['settings.speech.downloadFailed'],
      settingsZh['settings.speech.testAsrEmpty'],
      promptsZh['prompts.capabilityHeal.unresolved'],
      promptsZh['prompts.capabilityHeal.downloadFailed'],
    ]
    for (const value of zhStatus) {
      assert.doesNotMatch(value, oral)
    }
    assert.doesNotMatch(errorsEn['errors.soft.generic'], /This did not work|Did not finish/i)
  })

  it('create ask copy only says the next action', () => {
    assert.equal(
      studioZh['studio.ask.layoutQuestion'],
      '请查看「{name}」的版面。满意可继续，需要修改请直接说明。',
    )
    assert.equal(
      studioZh['studio.ask.previewQuestion'],
      '请试用「{name}」。满意可保留，需要修改请直接说明。',
    )
    assert.equal(studioZh['studio.ask.continueEdit'], '提出修改')
    assert.equal(studioZh['studio.createIm.useIdea'], '开始制作')
    assert.equal(studioZh['studio.createIm.forkIdea'], '新建对话制作')
    assert.equal(
      studioEn['studio.ask.layoutQuestion'],
      'Take a look at the “{name}” layout. Continue if it looks right, or say what to change.',
    )
    assert.equal(
      studioEn['studio.ask.previewQuestion'],
      'Try “{name}”. Keep it, or say what to change.',
    )
    assert.equal(studioEn['studio.createIm.useIdea'], 'Start making')
    assert.equal(studioEn['studio.createIm.forkIdea'], 'Create in a new chat')
    const forbidden =
      /还点不出结果|只有版面|已经能用了|doesn’t do anything|does not do anything|just the layout so far/i
    for (const value of [
      studioZh['studio.ask.layoutQuestion'],
      studioZh['studio.ask.previewQuestion'],
      studioEn['studio.ask.layoutQuestion'],
      studioEn['studio.ask.previewQuestion'],
    ]) {
      assert.doesNotMatch(value, forbidden)
    }
  })
})

describe('create copy: conversation does not announce effort tier', () => {
  const effortJargon =
    /\{label\}|Unlimited|不限时|力度|Effort:|thinking on|thinking off/i

  it('turn status is only the round and optional budget', () => {
    assert.equal(studioZh['studio.loop.turn'], '第 {turn} 轮')
    assert.equal(studioZh['studio.loop.turnWithBudget'], '第 {turn} 轮 · {budget}')
    assert.equal(studioEn['studio.loop.turn'], 'Turn {turn}')
    assert.equal(studioEn['studio.loop.turnWithBudget'], 'Turn {turn} · {budget}')
    assert.equal(interpolate(studioZh['studio.loop.turn'], { turn: 1 }), '第 1 轮')
    assert.equal(
      interpolate(studioZh['studio.loop.turnWithBudget'], {
        turn: 2,
        budget: '12k',
      }),
      '第 2 轮 · 12k',
    )
    assert.equal(interpolate(studioEn['studio.loop.turn'], { turn: 1 }), 'Turn 1')
    assert.equal(
      interpolate(studioEn['studio.loop.turnWithBudget'], {
        turn: 2,
        budget: '12k',
      }),
      'Turn 2 · 12k',
    )
    for (const value of [
      studioZh['studio.loop.turn'],
      studioZh['studio.loop.turnWithBudget'],
      studioEn['studio.loop.turn'],
      studioEn['studio.loop.turnWithBudget'],
    ]) {
      assert.doesNotMatch(value, effortJargon)
    }
  })

  it('does not keep unused effort-announce keys', () => {
    assert.equal(studioZh['studio.status.tierWithThinking'], undefined)
    assert.equal(studioZh['studio.status.tierWithoutThinking'], undefined)
    assert.equal(studioEn['studio.status.tierWithThinking'], undefined)
    assert.equal(studioEn['studio.status.tierWithoutThinking'], undefined)
  })

  it('run start no longer appends effort status into the transcript', () => {
    const src = readStudioAgentRunSource()
    assert.doesNotMatch(src, /tierWithThinking|tierWithoutThinking/)
    assert.doesNotMatch(src, /studio\.status\.tier/)
  })

  it('run complete does not append extracted-rules wrap-up into the transcript', () => {
    const src = readStudioAgentRunSource()
    assert.match(src, /completeStudioSession/)
    assert.doesNotMatch(src, /studio\.status\.harnessRulesExtracted/)
  })
})

describe('create copy: 帮我想一个 dedicated bar', () => {
  it('locks lucky / again / loading / done and bans agent-brief filler', () => {
    assert.equal(studioZh['studio.createIm.lucky'], '生成创意')
    assert.equal(studioEn['studio.createIm.lucky'], 'Get an idea')
    assert.equal(studioZh['studio.createIm.openIdeaTool'], '打开创意')
    assert.equal(studioEn['studio.createIm.openIdeaTool'], 'Open ideas')
    assert.equal(studioZh['studio.createIm.directionChip'], '把“{label}”主题融入创意')
    assert.equal(studioEn['studio.createIm.directionChip'], 'Put {label} into the idea')
    assert.doesNotMatch(studioZh['studio.createIm.directionChip'], /方向/)
    assert.doesNotMatch(studioEn['studio.createIm.directionChip'], /Toward/i)
    assert.equal(studioZh['studio.createIm.discard'], '丢弃')
    assert.equal(studioEn['studio.createIm.discard'], 'Discard')
    assert.equal(studioZh['studio.createIm.keep'], '收藏')
    assert.equal(studioEn['studio.createIm.keep'], 'Keep')
    assert.equal(studioZh['studio.createIm.execute'], '开始制作')
    assert.equal(studioEn['studio.createIm.execute'], 'Start')
    assert.equal(studioZh['studio.createIm.kit'], '配套能力')
    assert.equal(studioEn['studio.createIm.kit'], 'Kit')
    assert.equal(studioZh['studio.createIm.keepList'], '收藏列表')
    assert.equal(studioEn['studio.createIm.keepList'], 'Saved ideas')
    assert.doesNotMatch(studioZh['studio.createIm.keepList'], /已藏|^藏$/)
    assert.equal(studioZh['studio.createIm.browseDirs'], '浏览')
    assert.equal(studioEn['studio.createIm.browseDirs'], 'Browse')
    assert.equal(studioZh['studio.createIm.scopePicks'], '方向范围')
    assert.equal(studioEn['studio.createIm.scopePicks'], 'Directions')
    assert.equal(studioZh['studio.createIm.clearScope'], '清空方向')
    assert.equal(studioEn['studio.createIm.clearScope'], 'Clear directions')
    assert.equal(studioZh['studio.createIm.levelBack'], '返回上一层')
    assert.equal(studioEn['studio.createIm.levelBack'], 'Previous level')
    assert.equal(studioZh['studio.createIm.descendantPicked'], '下层已选')
    assert.equal(studioEn['studio.createIm.descendantPicked'], 'Selection below')
    assert.equal(studioZh['studio.createIm.expandLeaves'], '方向词')
    assert.equal(studioEn['studio.createIm.expandLeaves'], 'Direction words')
    assert.equal(studioZh['studio.createIm.leavesDone'], '完成')
    assert.equal(studioEn['studio.createIm.leavesDone'], 'Done')
    assert.equal(studioZh['studio.createIm.refreshRandom'], '换一条')
    assert.equal(studioEn['studio.createIm.refreshRandom'], 'Another')
    assert.equal(studioZh['studio.createIm.llmPickDirs'], undefined)
    assert.equal(studioZh['studio.createIm.randomDirs'], undefined)
    assert.equal(studioZh['studio.createIm.collapseLeaves'], '收起')
    assert.equal(studioEn['studio.createIm.collapseLeaves'], 'Collapse')
    assert.equal(studioZh['studio.createIm.spotTap'], '点击生成创意')
    assert.equal(studioEn['studio.createIm.spotTap'], 'Tap to generate')
    assert.equal(studioZh['studio.createIm.more'], '更多')
    assert.equal(studioZh['studio.createIm.setPrimary'], '主方向')
    assert.equal(studioZh['studio.createIm.pinPrimary'], '主方向')
    assert.equal(studioZh['studio.createIm.pinHelper'], '辅助方向')
    assert.equal(studioZh['studio.createIm.keepEmpty'], '还没有收藏')
    assert.equal(studioZh['studio.createIm.luckyAgain'], '换个创意')
    assert.equal(studioEn['studio.createIm.luckyAgain'], 'Another idea')
    assert.equal(studioZh['studio.createIm.luckyAgain.angle'], '换个角度')
    assert.equal(studioEn['studio.createIm.luckyAgain.angle'], 'Another angle')
    assert.equal(studioZh['studio.createIm.luckyAgain.bold'], '再大胆一点')
    assert.equal(studioEn['studio.createIm.luckyAgain.bold'], 'Something bolder')
    const luckyAgainCopy = [
      studioZh['studio.createIm.luckyAgain'],
      studioZh['studio.createIm.luckyAgain.angle'],
      studioZh['studio.createIm.luckyAgain.bold'],
      studioEn['studio.createIm.luckyAgain'],
      studioEn['studio.createIm.luckyAgain.angle'],
      studioEn['studio.createIm.luckyAgain.bold'],
    ]
    for (const value of luckyAgainCopy) {
      assert.doesNotMatch(value, /创意度|第\s*\d+\s*次|creativity|temperature/i)
    }
    // Scenario shorthand from chat (出一个/出多个) is not product button copy.
    assert.doesNotMatch(studioZh['studio.createIm.lucky'], /^出一个$/)
    assert.doesNotMatch(studioZh['studio.createIm.pushIdeas'], /^出多个$/)
    assert.match(studioZh['studio.createIm.lucky'], /生成创意/)
    assert.match(studioZh['studio.createIm.pushIdeas'], /推荐创意/)
    assert.equal(studioZh['studio.createIm.luckyDone'], '创意已生成')
    assert.equal(studioEn['studio.createIm.luckyDone'], 'Got an idea')
    assert.equal(studioZh['studio.createIm.extraNotes'], '输入要求')
    assert.equal(studioEn['studio.createIm.extraNotes'], 'Add a note')
    assert.equal(studioZh['studio.createIm.cancelInput'], '取消输入')
    assert.equal(studioEn['studio.createIm.cancelInput'], 'Cancel input')
    assert.equal(studioZh['studio.createIm.notesChip.clear'], '清除要求')
    assert.equal(studioEn['studio.createIm.notesChip.clear'], 'Remove note')
    assert.equal(studioZh['studio.createIm.notesChip.edit'], '修改要求')
    assert.equal(studioEn['studio.createIm.notesChip.edit'], 'Edit note')
    assert.equal(studioZh['studio.createIm.iterateConfirm'], '确定')
    assert.equal(studioEn['studio.createIm.iterateConfirm'], 'Confirm')
    assert.equal(studioZh['studio.createIm.scopeTab.theme'], '主题')
    assert.equal(studioEn['studio.createIm.scopeTab.theme'], 'Theme')
    assert.equal(studioZh['studio.createIm.brainstorm'], '推荐创意')
    assert.equal(studioEn['studio.createIm.brainstorm'], 'Suggest ideas')
    assert.equal(studioZh['studio.createIm.brainstormAgain'], '再推荐一批')
    assert.equal(studioEn['studio.createIm.brainstormAgain'], 'Suggest again')
    assert.equal(studioZh['studio.createIm.brainstormRemix'], '再推荐一批')
    assert.equal(studioEn['studio.createIm.brainstormRemix'], 'Suggest again')
    assert.equal(studioZh['studio.createIm.inspire'], '找灵感')
    assert.equal(studioEn['studio.createIm.inspire'], 'Find ideas')
    assert.equal(studioZh['studio.createIm.inspirePreview'], '预览')
    assert.equal(studioEn['studio.createIm.inspirePreview'], 'Idea preview')
    assert.equal(studioZh['studio.createIm.pushIdeas'], '推荐创意')
    assert.equal(studioEn['studio.createIm.pushIdeas'], 'Suggest ideas')
    assert.equal(studioZh['studio.createIm.pushIdeasAgain'], '再推荐一批')
    assert.equal(studioEn['studio.createIm.pushIdeasAgain'], 'Suggest again')
    // Legacy keys retained for typed aliases / old transcripts — not foot CTAs.
    assert.equal(studioZh['studio.createIm.useDirection'], '采用此方向')
    assert.equal(studioZh['studio.createIm.supplementScope'], '补充选题')
    assert.equal(studioZh['studio.createIm.divergeIdeas'], '扩展为创意')
    assert.equal(studioZh['studio.createIm.brainstormParts'], '随机词')
    assert.equal(studioEn['studio.createIm.brainstormParts'], 'Words')
    assert.equal(studioZh['studio.createIm.brainstormMixes'], '创意')
    assert.equal(studioEn['studio.createIm.brainstormMixes'], 'Ideas')
    assert.equal(studioZh['studio.createIm.sparkAdd'], '添加词语')
    assert.equal(studioEn['studio.createIm.sparkAdd'], 'Add word')
    assert.equal(studioZh['studio.createIm.sparkAddPlaceholder'], '输入词语')
    assert.equal(studioEn['studio.createIm.sparkAddPlaceholder'], 'Add a word')
    assert.equal(studioZh['studio.createIm.sparkClear'], '清空')
    assert.equal(studioEn['studio.createIm.sparkClear'], 'Clear')
    assert.equal(studioZh['studio.createIm.sparkRetry'], '重试')
    assert.equal(studioEn['studio.createIm.sparkRetry'], 'Retry')
    assert.equal(studioZh['studio.createIm.sparkDirection.fixed'], '固定方向')
    assert.equal(studioEn['studio.createIm.sparkDirection.fixed'], 'Fixed direction')
    assert.equal(studioZh['studio.createIm.sparkDirection.random'], '随机方向')
    assert.equal(studioEn['studio.createIm.sparkDirection.random'], 'Random direction')
    assert.equal(studioZh['studio.createIm.sparkForm.label'], '形态')
    assert.equal(studioEn['studio.createIm.sparkForm.label'], 'Form')
    assert.equal(studioZh['studio.createIm.sparkForm.either'], '不限')
    assert.equal(studioEn['studio.createIm.sparkForm.either'], 'Either')
    assert.equal(studioZh['studio.createIm.sparkForm.utility'], '偏工具')
    assert.equal(studioEn['studio.createIm.sparkForm.utility'], 'Tools')
    assert.equal(studioZh['studio.createIm.sparkForm.game'], '偏游戏')
    assert.equal(studioEn['studio.createIm.sparkForm.game'], 'Play')
    assert.equal(studioZh['studio.createIm.sparkStyle.label'], '收放')
    assert.equal(studioEn['studio.createIm.sparkStyle.label'], 'Spread')
    assert.equal(studioZh['studio.createIm.sparkStyle.contained'], '收敛')
    assert.equal(studioEn['studio.createIm.sparkStyle.contained'], 'Contained')
    assert.equal(studioZh['studio.createIm.sparkStyle.balanced'], '适中')
    assert.equal(studioEn['studio.createIm.sparkStyle.balanced'], 'Balanced')
    assert.equal(studioZh['studio.createIm.sparkStyle.open'], '发散')
    assert.equal(studioEn['studio.createIm.sparkStyle.open'], 'Open')
    assert.equal(studioZh['studio.createIm.medicalConfirm.title'], '涉及医疗场景')
    assert.equal(studioEn['studio.createIm.medicalConfirm.title'], 'Medical setting')
    assert.equal(
      studioZh['studio.createIm.medicalConfirm.body'],
      '内容可能涉及医院、候诊等场景，请确认是否继续。',
    )
    assert.equal(studioZh['studio.createIm.medicalConfirm.confirm'], '仍然使用')
    assert.equal(studioEn['studio.createIm.medicalConfirm.confirm'], 'Use anyway')
    assert.equal(studioZh['studio.createIm.medicalConfirm.cancel'], '取消')
    assert.equal(studioEn['studio.createIm.medicalConfirm.cancel'], 'Cancel')
    assert.doesNotMatch(studioZh['studio.createIm.sparkStyle.contained'], /务实|大胆/)
    assert.doesNotMatch(studioZh['studio.createIm.sparkStyle.open'], /换个角度|再大胆/)
    assert.doesNotMatch(studioZh['studio.createIm.sparkStyle.label'], /点子/)
    assert.doesNotMatch(studioZh['studio.createIm.scopeTab.theme'], /要素|用途|方向/)
    assert.doesNotMatch(studioEn['studio.createIm.scopeTab.theme'], /Pieces|Purpose|Direction/i)
    assert.doesNotMatch(studioZh['studio.createIm.brainstormMixes'], /搭配/)
    assert.doesNotMatch(studioZh['studio.createIm.extraNotes'], /额外要求/)
    assert.equal(studioZh['studio.createIm.scopeTab.capabilities'], '能力')
    assert.equal(studioEn['studio.createIm.scopeTab.capabilities'], 'Capabilities')
    assert.equal(studioZh['studio.createIm.scopeTab.actions'], '联动')
    assert.equal(studioEn['studio.createIm.scopeTab.actions'], 'Connect')
    assert.equal(studioZh['studio.createIm.actions.empty'], '暂无可调用的应用')
    assert.equal(studioEn['studio.createIm.actions.empty'], 'No apps to connect yet')
    assert.equal(studioZh['studio.createIm.scopeTab.prefs'], '偏好')
    assert.equal(studioEn['studio.createIm.scopeTab.prefs'], 'Preferences')
    assert.equal(studioZh['studio.createIm.scopeTabs'], '选题')
    assert.equal(studioZh['studio.createIm.chatPage'], '对话')
    assert.equal(studioEn['studio.createIm.chatPage'], 'Chat')
    assert.equal(studioZh['studio.createIm.ideaPage'], '创意')
    assert.equal(studioEn['studio.createIm.ideaPage'], 'Idea')
    assert.equal(studioZh['studio.createIm.pages'], '创作页')
    assert.equal(studioEn['studio.createIm.pages'], 'Create pages')
    assert.equal(studioEn['studio.createIm.scopeTabs'], 'Scope')
    assert.equal(studioZh['studio.createIm.iterateScope'], '增加能力')
    assert.equal(studioEn['studio.createIm.iterateScope'], 'Add capabilities')
    assert.notEqual(
      studioZh['studio.createIm.iterateScope'],
      studioZh['studio.createIm.scopeTabs'],
    )
    assert.doesNotMatch(studioZh['studio.createIm.iterateScope'], /^加/)
    assert.equal(studioZh['studio.createIm.scopePick.clear'], '移除')
    assert.equal(studioEn['studio.createIm.scopePick.clear'], 'Remove')
    assert.equal(studioZh['studio.createIm.scopePick.empty'], undefined)
    assert.doesNotMatch(
      studioZh['studio.createIm.scopePick.clear'],
      /还没选|已选/,
    )
    assert.doesNotMatch(studioZh['studio.createIm.scopeTab.theme'], /分类/)
    assert.equal(studioZh['studio.createIm.capabilityLane.device'], '本机')
    assert.equal(studioEn['studio.createIm.capabilityLane.device'], 'On device')
    assert.equal(studioZh['studio.createIm.capabilityLane.network'], '联网')
    assert.equal(studioEn['studio.createIm.capabilityLane.network'], 'Online')
    assert.equal(studioZh['studio.createIm.capabilityGroup.combo'], '组合')
    assert.equal(studioEn['studio.createIm.capabilityGroup.combo'], 'Combos')
    assert.equal(studioZh['studio.createIm.capabilityGroup.speech'], undefined)
    assert.equal(studioZh['studio.createIm.capabilityGroup.capture'], undefined)
    assert.equal(studioZh['studio.createIm.capabilityGroup.more'], undefined)
    const capabilityGroupZh: Record<string, string> = {
      look: '图像识别',
    }
    for (const group of IDEA_CAPABILITY_GROUPS) {
      assert.equal(
        studioZh[`studio.createIm.capabilityGroup.${group.id}`],
        capabilityGroupZh[group.id] ?? group.titleZh,
      )
      assert.equal(
        studioEn[`studio.createIm.capabilityGroup.${group.id}`],
        group.titleEn,
      )
    }
    const capabilityZh: Record<string, string> = {
      speech_recognize: '本机听写',
      speech_synthesis: '本机朗读',
      slm: '本机问答',
      translate: '本机翻译',
      detect: '人脸与物体检测',
      provide_actions: '供其他应用调用',
    }
    for (const row of IDEA_CAPABILITIES) {
      assert.equal(
        studioZh[`studio.createIm.capability.${row.id}`],
        capabilityZh[row.id] ?? row.titleZh,
      )
      assert.equal(
        studioEn[`studio.createIm.capability.${row.id}`],
        row.titleEn,
      )
    }
    for (const combo of IDEA_CAPABILITY_COMBOS) {
      assert.equal(studioZh[`studio.createIm.combo.${combo.id}`], combo.titleZh)
      assert.equal(studioEn[`studio.createIm.combo.${combo.id}`], combo.titleEn)
    }
    assert.equal(studioZh['studio.createIm.multiSelect'], '多选')
    assert.equal(studioEn['studio.createIm.multiSelect'], 'Multi-select')
    assert.equal(studioZh['studio.createIm.selectAll'], '全选')
    assert.equal(studioEn['studio.createIm.selectAll'], 'Select all')
    assert.equal(studioZh['studio.createIm.selectAllCategories'], '全选用途')
    assert.equal(studioEn['studio.createIm.selectAllCategories'], 'Select all purposes')
    assert.equal(studioZh['studio.tool.start.suggestIdea'], '正在生成创意…')
    assert.equal(studioEn['studio.tool.start.suggestIdea'], 'Getting an idea…')
    assert.equal(studioZh['studio.tool.action.updateIdea'], '更新创意')
    assert.equal(studioZh['studio.tool.start.updateIdea'], '正在更新创意…')
    assert.equal(studioZh['studio.tool.end.suggestIdea'], '已生成创意')
    assert.equal(studioZh['studio.tool.end.updateIdea'], '已更新创意')
    assert.equal(errorsZh['errors.soft.ideaParse'], '创意生成失败，请重试。')
    assert.equal(chromeZh['chrome.createGuide.picker.ideaFailed'], '创意生成失败，请稍后重试。')
    for (const [key, value] of Object.entries({
      ...studioZh,
      ...errorsZh,
      ...chromeZh,
    })) {
      if (typeof value !== 'string') continue
      if (
        /brainstormRemix|brainstormAgain|brainstormMixes|^studio\.createIm\.brainstorm$|pushIdeas|divergeIdeas/.test(
          key,
        )
      ) {
        continue
      }
      assert.doesNotMatch(value, /点子/, key)
    }
    assert.equal(studioZh['studio.fileRole.pageFrame'], '页面框架')
    assert.equal(studioZh['studio.fileRole.look'], '外观样式')
    assert.equal(studioZh['studio.fileRole.logic'], '交互逻辑')
    assert.equal(studioZh['studio.tool.action.interactPreview'], '查看预览')
    assert.doesNotMatch(studioZh['studio.tool.action.interactPreview'], /探页/)
    assert.doesNotMatch(studioZh['studio.tool.start.interactPreview'], /探页/)
    assert.doesNotMatch(studioZh['studio.tool.end.interactPreview'], /探页/)
    assert.equal(studioZh['studio.fileRole.plan'], '任务计划')
    assert.equal(studioZh['studio.fileRole.spec'], '蓝图')
    assert.doesNotMatch(studioZh['studio.fileRole.pageFrame'], /HTML|html|CSS|css|\.js/)
    assert.doesNotMatch(studioZh['studio.fileRole.look'], /HTML|html|CSS|css|\.js|组件/)
    assert.doesNotMatch(studioZh['studio.fileRole.logic'], /HTML|html|CSS|css|\.js|处理/)
    assert.doesNotMatch(studioZh['studio.fileRole.plan'], /HTML|html|CSS|css|\.js|md|plans/)
    assert.doesNotMatch(studioZh['studio.fileRole.spec'], /HTML|html|CSS|css|\.js|md|plan/)
    assert.equal(chromeZh['chrome.createGuide.picker.lucky'], '生成创意')
    assert.equal(chromeEn['chrome.createGuide.picker.lucky'], 'Get an idea')
    const banned = /不用补充|不是必须|不用写/
    const rows = [
      studioZh['studio.createIm.lucky'],
      studioZh['studio.createIm.extraNotes'],
      chromeZh['chrome.createGuide.picker.body'],
      chromeZh['chrome.createGuide.picker.needTopic'],
      chromeZh['chrome.createGuide.picker.customPlaceholder'],
      chromeZh['chrome.createGuide.picker.customHint'],
      chromeEn['chrome.createGuide.picker.body'],
      chromeEn['chrome.createGuide.picker.needTopic'],
    ]
    for (const value of rows) {
      assert.doesNotMatch(value, banned)
    }
  })
})

describe('create copy: points gate notice', () => {
  it('warns without briefing the estimate or offering a second path', () => {
    assert.match(studioZh['pointsGate.low.body'], /\{remaining\}/)
    assert.match(studioZh['pointsGate.low.bodyWithLast'], /\{last\}/)
    assert.match(studioZh['pointsGate.low.bodyWithLast'], /\{remaining\}/)
    assert.match(studioZh['pointsGate.exhausted.body'], /额度/)
    assert.match(studioZh['pointsGate.exhausted.bodyWithLast'], /\{last\}/)
    const banned = /不用填|80\s*万|800000|自备密钥|切换/
    for (const key of [
      'pointsGate.low.body',
      'pointsGate.low.bodyWithLast',
      'pointsGate.exhausted.body',
      'pointsGate.exhausted.bodyWithLast',
      'pointsGate.loggedOut.body',
    ] as const) {
      assert.doesNotMatch(studioZh[key], banned, key)
      assert.doesNotMatch(studioEn[key], /BYOK|800,000|switch to/i, key)
    }
  })
})

describe('create copy: English usage reads as credits, not points', () => {
  it('keeps official-model usage strings free of points (quota copy guard)', () => {
    const stripPlaceholders = (v: string) => v.replace(/\{[^}]*\}/g, '')
    const rows: Array<[string, string]> = Object.entries(studioEn).filter(([key]) =>
      /^(studio\.(points|usage|createQuota)\.|pointsGate\.|studio\.composer\.provider\.officialHint)/.test(key),
    )
    assert.ok(rows.length > 20, `guard covers the usage catalog, got ${rows.length}`)
    for (const [key, value] of rows) {
      assert.doesNotMatch(stripPlaceholders(value), /\bpoints\b/i, key)
    }
  })
})

describe('create copy: auto-fix hints only name entries that exist', () => {
  const quoted = (value: string, locale: 'zh' | 'en'): string[] =>
    locale === 'zh'
      ? [...value.matchAll(/「([^」]+)」/g)].map((m) => m[1])
      : [...value.matchAll(/“([^”]+)”/g)].map((m) => m[1])

  for (const [locale, dict] of [
    ['zh', studioZh],
    ['en', studioEn],
  ] as const) {
    it(`${locale}: quoted labels in studio.autofix.* are real UI strings`, () => {
      const rows = Object.entries(dict).filter(([key]) =>
        /^studio\.autofix\.(max|running|passDone)/.test(key),
      )
      assert.deepEqual(rows.map(([key]) => key).sort(), [
        'studio.autofix.maxReached',
        'studio.autofix.maxTotalReached',
        'studio.autofix.running',
      ])
      const labels = new Set(
        Object.entries(dict)
          .filter(([key]) => !key.startsWith('studio.autofix.'))
          .map(([, value]) => value),
      )
      for (const [key, value] of rows) {
        for (const label of quoted(value, locale)) {
          assert.ok(labels.has(label), `${key} points at missing entry: ${label}`)
        }
      }
    })
  }
})
