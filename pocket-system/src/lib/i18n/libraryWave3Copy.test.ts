import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { chromeEn } from './locales/en/chrome.ts'
import { libraryEn } from './locales/en/library.ts'
import { settingsEn } from './locales/en/settings.ts'
import { chromeZh } from './locales/zh-CN/chrome.ts'
import { libraryZh } from './locales/zh-CN/library.ts'
import { settingsZh } from './locales/zh-CN/settings.ts'

describe('library Wave3 non-tech copy', () => {
  it('mine empty states include a next step', () => {
    for (const locale of [libraryZh, libraryEn]) {
      assert.match(locale['library.apps.empty'], /新建|内置|New|Built-in/i)
      assert.match(locale['library.layouts.empty'], /内置|Built-in/i)
      assert.match(locale['library.looks.empty'], /内置|Built-in/i)
      assert.match(locale['library.scenes.empty'], /内置|Built-in/i)
      assert.ok(locale['library.apps.emptyGoBuiltin']?.trim())
      assert.ok(locale['library.layouts.emptyGoBuiltin']?.trim())
      assert.match(locale['library.apps.emptyTitle'], /应用|apps/i)
      assert.match(locale['library.apps.emptyCreate'], /新建|New/i)
    }
  })

  it('home empty canvas names a next step', () => {
    assert.match(chromeZh['chrome.empty.home.make'], /创建/)
    assert.match(chromeZh['chrome.empty.home.discover'], /发现/)
    assert.equal(chromeZh['chrome.empty.home.remixTitle'], '从示例开始')
    assert.equal(chromeZh['chrome.empty.home.same'], '做同款')
    assert.match(chromeZh['chrome.createGuide.tip.workbench'], /做同款/)
    assert.match(chromeZh['chrome.createGuide.tip.workbenchOpen'], /做同款/)
    assert.doesNotMatch(chromeZh['chrome.createGuide.tip.workbench'], /内置和线上/)
    assert.match(chromeEn['chrome.empty.home.make'], /Make/i)
    assert.match(chromeEn['chrome.empty.home.discover'], /Discover/)
    assert.equal(chromeEn['chrome.empty.home.remixTitle'], 'Start from an example')
    assert.equal(chromeEn['chrome.empty.home.same'], 'Make this')
    assert.match(chromeEn['chrome.createGuide.tip.workbench'], /Make this/)
    assert.doesNotMatch(chromeEn['chrome.createGuide.tip.workbench'], /built-in and online/i)
    assert.equal(chromeZh['chrome.createGuide.picker.lucky'], '生成创意')
    assert.equal(chromeEn['chrome.createGuide.picker.lucky'], 'Get an idea')
    assert.match(chromeZh['chrome.createGuide.picker.body'], /分类|类型/)
    assert.doesNotMatch(
      chromeZh['chrome.createGuide.picker.body'],
      /模板|AI|地址|不用/,
    )
    assert.doesNotMatch(
      chromeEn['chrome.createGuide.picker.body'],
      /template|AI|URL|don't need/i,
    )
  })

  it('home widget empty states name Home Widget and the library', () => {
    assert.match(chromeZh['chrome.empty.widgets.title'], /小组件/)
    assert.match(chromeZh['chrome.empty.widgets.body'], /首页小组件/)
    assert.match(chromeZh['chrome.empty.widgets.body'], /应用库/)
    assert.doesNotMatch(chromeZh['chrome.empty.widgets.body'], /homeWidget|set_meta/)
    assert.doesNotMatch(chromeEn['chrome.empty.widgets.body'], /homeWidget|set_meta/)
    assert.match(libraryZh['library.home.widget.emptyTitle'], /可添加/)
    assert.match(libraryZh['library.home.widget.emptyBody'], /首页小组件/)
    assert.doesNotMatch(
      libraryZh['library.home.widget.emptyBody'],
      /homeWidget|set_meta/,
    )
  })

  it('detail data copy avoids sandbox jargon', () => {
    assert.doesNotMatch(libraryZh['library.detail.dataEmpty'], /沙箱/)
    assert.doesNotMatch(libraryEn['library.detail.dataEmpty'], /sandbox/i)
    assert.doesNotMatch(libraryZh['library.detail.dataLoading'], /沙箱/)
    assert.doesNotMatch(libraryEn['library.detail.dataLoading'], /sandbox/i)
  })

  it('experience framing avoids app-store trial / 试用模板 wording', () => {
    assert.match(libraryZh['library.trial.shelfHint'], /体验|添加到应用库/)
    assert.doesNotMatch(libraryZh['library.trial.shelfHint'], /试用模板/)
    assert.match(libraryEn['library.trial.shelfHint'], /Try out|Experience|Add to Library/i)
    assert.doesNotMatch(libraryEn['library.trial.shelfHint'], /\btrial\b/i)
    assert.equal(libraryZh['library.trial.resetOne'], '重置')
    assert.match(libraryZh['library.trial.resetOneTitle'], /\{name\}/)
    assert.match(libraryZh['library.trial.resetOneConfirm'], /体验数据/)
    assert.doesNotMatch(libraryZh['library.trial.resetOneConfirm'], /我的|跟进官方/)
    assert.doesNotMatch(libraryEn['library.trial.resetOneConfirm'], /\btrial\b/i)
    assert.equal(libraryZh['library.official.button.try'], '体验')
    assert.match(libraryEn['library.official.button.try'], /Try out/i)
    assert.doesNotMatch(libraryZh['library.official.toast.appInstalled'], /官方模板/)
    assert.doesNotMatch(libraryEn['library.official.toast.appInstalled'], /template/i)
    assert.equal(libraryZh['library.official.button.followUpdate'], '更新到官方新版')
    assert.equal(libraryZh['library.apps.action.restorePrevious'], '恢复到更新前')
    assert.equal(libraryZh['library.apps.action.restoreOlder'], '历史版本')
    assert.doesNotMatch(
      libraryZh['library.official.restoreOlderConfirm'],
      /schema|还原点|版本列表|migration/i,
    )
    assert.equal(libraryZh['library.official.toast.noPrevious'], '没有上一版本')
    assert.doesNotMatch(
      libraryZh['library.official.toast.noPrevious'],
      /还原点|sidecar/i,
    )
    assert.match(libraryZh['library.official.restorePreviousConfirm'], /更新前/)
    assert.doesNotMatch(libraryZh['library.official.restorePreviousConfirm'], /schema|还原点|版本列表/i)
    assert.doesNotMatch(
      libraryEn['library.official.restorePreviousConfirm'],
      /schema|restore point/i,
    )
    assert.equal(libraryZh['library.apps.action.checkOfficialUpdate'], '检查更新')
    assert.equal(libraryZh['library.toast.officialCopyCurrent'], '已是最新')
    assert.match(libraryZh['library.toast.officialCopyNeedOnline'], /请用随造打开已有的/)
    assert.doesNotMatch(libraryZh['library.toast.officialCopyNeedOnline'], /https?:\/\//)
    assert.doesNotMatch(libraryZh['library.toast.officialCopyNeedOnline'], /登录线上服务/)
    assert.equal(libraryZh['library.apps.updateAvailableBadge'], '更新')
    assert.equal(libraryZh['library.apps.newAppBadge'], '新')
    assert.equal(libraryEn['library.apps.newAppBadge'], 'New')
    assert.equal(libraryZh['library.apps.updateHintDismiss'], '知道了')
    assert.match(libraryZh['library.apps.updateHint'], /\{count\}/)
    assert.match(libraryZh['library.official.followUpdateConfirm'], /覆盖|换掉/)
    assert.match(libraryEn['library.official.followUpdateConfirm'], /overwritten|replaced/i)
    assert.doesNotMatch(libraryZh['library.apps.updateHint'], /\p{Extended_Pictographic}/u)
    assert.doesNotMatch(libraryEn['library.apps.updateHint'], /\p{Extended_Pictographic}/u)
  })

  it('app soft-delete copy uses recycle bin, not archive jargon', () => {
    const zhKeys = [
      'library.apps.archivedTitle',
      'library.apps.showArchived',
      'library.apps.subtitleArchived',
      'library.apps.action.archive',
      'library.apps.emptyArchive',
      'library.toast.archived',
      'library.toast.archiveNone',
      'library.purge.body',
      'library.assistant.planItem.archive',
      'library.assistant.summary.archive',
      'library.assistant.error.alreadyArchived',
      'library.assistant.error.notArchived',
      'library.org.error.purgeNotArchived',
    ] as const
    for (const key of zhKeys) {
      assert.doesNotMatch(libraryZh[key], /归档/)
    }
    assert.doesNotMatch(settingsZh['settings.nav.archived'], /归档/)
    assert.doesNotMatch(settingsZh['settings.nav.archived.preview'], /归档/)
    assert.doesNotMatch(settingsZh['settings.archived.empty'], /归档/)
    assert.doesNotMatch(settingsZh['settings.page.archived'], /归档/)
    assert.match(libraryZh['library.apps.archivedTitle'], /回收站/)
    assert.match(libraryZh['library.apps.action.archive'], /删除/)
    assert.match(chromeZh['chrome.createGuide.tip.library'], /创建|对话|继续/)
    assert.doesNotMatch(chromeZh['chrome.createGuide.tip.library'], /第一行|右上角|听写/)
    assert.doesNotMatch(libraryEn['library.apps.action.archive'], /Archive/i)
    assert.equal(libraryZh['library.toolbar.more'], '更多')
    assert.equal(libraryEn['library.toolbar.more'], 'More')
    assert.match(libraryEn['library.apps.archivedTitle'], /Recently deleted/)
    assert.match(settingsEn['settings.nav.archived'], /Recently deleted/)
    assert.match(chromeEn['chrome.createGuide.tip.library'], /Create|chat|continue/i)
    assert.doesNotMatch(chromeEn['chrome.createGuide.tip.library'], /first|dictation/i)
  })

  it('apps page copy has Done and no emoji', () => {
    assert.equal(libraryZh['library.apps.done'], '完成')
    assert.equal(libraryZh['library.apps.manage.tapIcon'], '点图标管理')
    assert.equal(libraryEn['library.apps.manage.tapIcon'], 'Tap an icon to manage')
    assert.equal(libraryZh['library.apps.sheet.moreBelow'], '更多')
    assert.equal(libraryEn['library.apps.sheet.moreBelow'], 'More')
    assert.doesNotMatch(libraryZh['library.apps.manage.tapIcon'], /单击|下面还有|打开选项/)
    assert.doesNotMatch(libraryZh['library.apps.sheet.moreBelow'], /下面还有|滑动|还有选项/)
    assert.doesNotMatch(libraryEn['library.apps.sheet.moreBelow'], /below|scroll/i)
    assert.equal(libraryZh['library.chats.title'], '轻应用')
    assert.equal(libraryZh['library.chats.new'], '新对话')
    assert.equal(libraryZh['library.chats.empty'], '还没有对话')
    assert.equal(libraryZh['library.chats.voice'], '对话')
    assert.equal(libraryEn['library.chats.voice'], 'Conversation')
    assert.equal(libraryZh['library.chats.voice.empty'], '暂无对话')
    assert.doesNotMatch(libraryZh['library.chats.empty'], /右上角|第一行/)
    assert.doesNotMatch(libraryZh['library.chats.voice.empty'], /底栏|按住/)
    assert.doesNotMatch(libraryZh['library.chats.voice'], /语音输入/)
    assert.doesNotMatch(libraryEn['library.chats.voice'], /Speech input/i)
    assert.doesNotMatch(libraryZh['library.chats.voice.greeting'], /本机模型/)
    assert.doesNotMatch(libraryZh['library.chats.voice.greeting'], /描述你的需求/)
    assert.equal(libraryZh['library.chats.voice.greeting'], '直接说需求，或点下面试试。')
    assert.equal(libraryEn['library.chats.voice.greeting'], 'Say what you need, or try a prompt below.')
    assert.equal(libraryZh['library.chats.voice.prompts'], '试试这样问')
    assert.equal(libraryEn['library.chats.voice.prompts'], 'Try asking')
    assert.equal(libraryZh['library.chats.voice.prompt.capabilities'], '随造能帮我做什么')
    assert.equal(libraryZh['library.chats.voice.prompt.createExample'], '帮我做一个待办应用')
    assert.equal(libraryZh['library.chats.voice.prompt.quota'], '我的额度还剩多少')
    assert.equal(libraryZh['library.chats.voice.prompt.editLastApp'], '帮我修改「{name}」')
    assert.equal(libraryEn['library.chats.voice.prompt.capabilities'], 'What can Sepzok help me with')
    assert.equal(libraryEn['library.chats.voice.prompt.createExample'], 'Help me make a to-do app')
    assert.equal(libraryEn['library.chats.voice.prompt.quota'], 'How much credit do I have left')
    assert.equal(libraryEn['library.chats.voice.prompt.editLastApp'], 'Help me edit “{name}”')
    assert.doesNotMatch(libraryZh['library.chats.voice.prompt.quota'], /积分/)
    assert.equal(libraryZh['library.chats.voice.greeting.ondevice'], '可以问我怎么使用随造。')
    assert.equal(libraryZh['library.chats.voice.prompt.discover'], '我还没想好做什么应用')
    assert.equal(libraryZh['library.chats.voice.prompt.organize'], '帮我整理首页的应用')
    assert.equal(libraryZh['library.chats.voice.prompt.moreIdeas'], '再给我几个可以做的应用想法')
    assert.equal(libraryZh['library.chats.voice.prompt.howCreate'], '怎么创建应用')
    assert.equal(libraryZh['library.chats.voice.prompt.howManage'], '怎么整理首页的应用')
    assert.equal(libraryZh['library.chats.voice.prompt.quotaOut'], '额度用完了怎么办')
    assert.doesNotMatch(libraryZh['library.chats.voice.prompt.quotaOut'], /积分/)
    assert.equal(chromeZh['chrome.dock.dictation'], '对话')
    assert.equal(chromeEn['chrome.dock.dictation'], 'Conversation')
    assert.equal(chromeZh['chrome.ondeviceSetup.asr'], '听写')
    assert.equal(chromeEn['chrome.ondeviceSetup.asr'], 'Dictation')
    assert.doesNotMatch(chromeZh['chrome.ondeviceSetup.body'], /语音输入/)
    assert.doesNotMatch(chromeEn['chrome.ondeviceSetup.body'], /speech input/i)
    assert.equal(libraryZh['library.chats.delete'], '删除')
    assert.equal(libraryZh['library.chats.edit'], '编辑')
    assert.equal(libraryZh['library.chats.done'], '完成')
    assert.equal(libraryZh['library.apps.layout.grid'], '宫格')
    assert.equal(libraryZh['library.apps.layout.list'], '列表')
    assert.equal(libraryZh['library.toolbar.createApp'], '创建应用')
    assert.equal(libraryEn['library.toolbar.createApp'], 'Create app')
    for (const locale of [libraryZh, libraryEn]) {
      for (const key of [
        'library.apps.done',
        'library.apps.manage.tapIcon',
        'library.apps.sheet.moreBelow',
        'library.chats.title',
        'library.chats.new',
        'library.chats.empty',
        'library.chats.voice.empty',
        'library.chats.voice.threadEmpty',
        'library.chats.voice.greeting',
        'library.chats.voice.prompts',
        'library.chats.voice.prompt.capabilities',
        'library.chats.voice.prompt.createExample',
        'library.chats.voice.prompt.quota',
        'library.chats.voice.prompt.editLastApp',
        'library.chats.appDeleted',
        'library.chats.appDeletedUnknown',
        'library.chats.delete',
        'library.chats.edit',
        'library.chats.done',
        'library.chats.toast.removed',
        'library.chats.toast.removeNone',
        'library.apps.layout.grid',
        'library.apps.layout.list',
      ] as const) {
        assert.ok(locale[key]?.trim())
        assert.doesNotMatch(locale[key], /\p{Extended_Pictographic}/u)
      }
      assert.equal(locale['library.chats.voice.shortcuts'], undefined)
      assert.equal(locale['library.chats.voice.shortcut.createApp'], undefined)
      assert.equal(locale['library.chats.voice.shortcut.editLastApp'], undefined)
      assert.equal(locale['library.chats.voice.shortcut.manageApps'], undefined)
      assert.equal(locale['library.chats.voice.shortcut.viewQuota'], undefined)
      assert.equal(locale['library.chats.voice.suggest.createApp'], undefined)
      assert.equal(locale['library.chats.voice.suggest.points'], undefined)
      assert.equal(locale['library.chats.voice.suggest.homeApps'], undefined)
      assert.equal(locale['library.chats.voice.link.manageApps'], undefined)
      assert.equal(locale['library.chats.voice.link.create'], undefined)
    }
  })

  it('apps search copy exists and has no emoji', () => {
    for (const locale of [libraryZh, libraryEn]) {
      assert.ok(locale['library.search.open']?.trim())
      assert.ok(locale['library.search.close']?.trim())
      assert.ok(locale['library.search.clear']?.trim())
      assert.ok(locale['library.search.apps']?.trim())
      assert.ok(locale['library.apps.emptySearch']?.trim())
      for (const key of [
        'library.search.open',
        'library.search.close',
        'library.search.clear',
        'library.search.apps',
        'library.apps.emptySearch',
      ] as const) {
        assert.doesNotMatch(locale[key], /\p{Extended_Pictographic}/u)
      }
    }
  })

  it('builtin/online empty shelves tell creators what to do next', () => {
    assert.match(libraryZh['library.shelf.empty.builtin.apps'], /我的|新建/)
    assert.match(libraryZh['library.shelf.empty.online.apps'], /内置/)
    assert.match(libraryEn['library.shelf.empty.online.apps'], /Built-in/i)
    assert.doesNotMatch(libraryZh['library.error.sampleSkinMissing'], /\bnpm\b/)
    assert.doesNotMatch(libraryEn['library.error.sampleSkinMissing'], /\bnpm\b/)
  })

  it('builtin shelf is labeled examples, not apps', () => {
    assert.equal(libraryZh['library.shelf.builtinApps'], '官方模板')
    assert.equal(libraryEn['library.shelf.builtinApps'], 'Built-in examples')
    assert.doesNotMatch(libraryZh['library.shelf.empty.builtin.apps'], /内置应用/)
    assert.doesNotMatch(libraryEn['library.shelf.empty.builtin.apps'], /Built-in apps/)
    assert.equal(libraryZh['library.official.shelfRole.example'], '示例')
    assert.equal(libraryEn['library.official.shelfRole.example'], 'Example')
  })
})
