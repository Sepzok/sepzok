import assert from 'node:assert/strict'
import { register } from 'node:module'
import { describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { CATALOGS } from '../i18n/catalog.ts'
import {
  HELP_ARTICLE_IDS,
  HELP_SECTION_IDS,
  HELP_SECTIONS,
  helpArticleBodyKey,
  helpArticleUsesPackBody,
  helpArticleById,
  helpArticleVisible,
  helpArticlePreviewKey,
  helpArticleTitleKey,
  helpBodyParagraphs,
  helpSectionById,
  helpSectionPreviewKey,
  helpSectionTitleKey,
  isHelpArticleId,
  isHelpSectionId,
  helpOverlayTitleKey,
  peelHelpView,
  resolveHelpView,
} from './catalog.ts'
import { helpArticleBodyKeyForPack } from './packBody.ts'

describe('help catalog', () => {
  it('covers every article exactly once', () => {
    const listed = HELP_SECTIONS.flatMap((section) => [...section.articles])
    assert.deepEqual([...listed].sort(), [...HELP_ARTICLE_IDS].sort())
    assert.equal(new Set(listed).size, listed.length)
    assert.equal(HELP_SECTIONS.length, HELP_SECTION_IDS.length)
  })

  it('looks up section and article', () => {
    assert.equal(isHelpSectionId('start'), true)
    assert.equal(isHelpSectionId('nope'), false)
    assert.equal(isHelpArticleId('start-what'), true)
    assert.equal(isHelpArticleId('start'), false)
    assert.deepEqual(helpSectionById('discover').articles, [
      'discover-try',
      'open-app-replica',
    ])
    assert.equal(helpSectionById('ask').articles[0], 'ask-how')
    assert.equal(helpSectionById('ask').articles[1], 'ask-invoke')
    assert.equal(helpArticleById('ask-how').settingsPage, undefined)
    const speech = helpArticleById('ai-speech')
    assert.equal(speech.sectionId, 'ai')
    assert.equal(speech.settingsPage, 'speech')
    assert.equal(helpArticleById('connect-cast').settingsPage, undefined)
    assert.equal(helpArticleById('create-play').settingsPage, undefined)
    assert.equal(helpArticleById('library-restore').settingsPage, undefined)
    assert.equal(helpArticleById('make-repair').settingsPage, undefined)
    assert.equal(helpArticleById('more-audit').settingsPage, 'network-audit')
    assert.equal(helpArticleById('account-login').settingsPage, 'online-account')
    assert.equal(isHelpArticleId('account-selfhost'), false)
    assert.equal(isHelpArticleId('ask-cloud'), false)
  })

  it('falls back to the index when section or article id is missing', () => {
    assert.deepEqual(resolveHelpView({ page: 'help' }), { page: 'help' })
    assert.deepEqual(
      resolveHelpView({ page: 'help-section', sectionId: 'home' }),
      { page: 'help-section', sectionId: 'home' },
    )
    assert.deepEqual(
      resolveHelpView({ page: 'help-article', articleId: 'home-scan' }),
      {
        page: 'help-article',
        sectionId: 'home',
        articleId: 'home-scan',
      },
    )
    assert.deepEqual(
      resolveHelpView({ page: 'help-section' }),
      { page: 'help' },
    )
    assert.deepEqual(
      resolveHelpView({ page: 'help-article', articleId: 'missing' }),
      { page: 'help' },
    )
    assert.deepEqual(
      resolveHelpView({
        page: 'help-article',
        sectionId: 'home',
      }),
      { page: 'help' },
    )
  })

  it('peels article → section → index → close', () => {
    assert.deepEqual(
      peelHelpView({
        page: 'help-article',
        sectionId: 'home',
        articleId: 'home-scan',
      }),
      { page: 'help-section', sectionId: 'home' },
    )
    assert.deepEqual(peelHelpView({ page: 'help-section', sectionId: 'home' }), {
      page: 'help',
    })
    assert.equal(peelHelpView({ page: 'help' }), null)
    assert.equal(helpOverlayTitleKey({ page: 'help' }), 'settings.page.help')
    assert.equal(
      helpOverlayTitleKey({ page: 'help-section', sectionId: 'home' }),
      'help.section.home.title',
    )
  })

  it('keeps the update article hidden in builds without the update plugin', (t) => {
    t.after(() => installChannelSlot(null))
    for (const state of ['off', 'on'] as const) {
      installChannelSlot({ capabilities: { appUpdate: state } })
      assert.equal(helpArticleVisible('account-update'), false)
      assert.equal(helpSectionById('account').articles.includes('account-update'), false)
      assert.deepEqual(resolveHelpView({ page: 'help-article', articleId: 'account-update' }), { page: 'help' })
    }
  })

  it('shows the update article only with both plugin and channel support', async (t) => {
    t.after(() => installChannelSlot(null))
    // Scope the plugin alias to fresh modules so the default build remains untouched.
    const catalog = new URL('./catalog.ts?update-fixture', import.meta.url).href
    const mode = new URL('../distribution/mode.ts?update-fixture', import.meta.url).href
    const query = new URL('../capability/query.ts', import.meta.url).href
    const provider = `import { capabilityOn } from ${JSON.stringify(query)}
      export const appUpdateEnabled = () => capabilityOn('ai.byok')`
    const loader = `
      let fixture
      export function initialize(data) { fixture = data }
      export function resolve(specifier, context, next) {
        if (context.parentURL === fixture.catalog && specifier === '../distribution/mode.ts') {
          return { url: fixture.mode, shortCircuit: true }
        }
        if (context.parentURL === fixture.mode && specifier === './appUpdateCapabilityAbsent.ts') {
          return { url: fixture.provider, shortCircuit: true }
        }
        return next(specifier, context)
      }`
    register('data:text/javascript,' + encodeURIComponent(loader), {
      data: { catalog, mode, provider: 'data:text/javascript,' + encodeURIComponent(provider) },
    })
    const withPlugin: typeof import('./catalog.ts') = await import(catalog)
    const article = { page: 'help-article', articleId: 'account-update' } as const
    for (const state of ['off', 'on', 'stub'] as const) {
      installChannelSlot({ capabilities: { 'ai.byok': state } })
      const visible = state === 'on'
      assert.equal(withPlugin.helpArticleVisible('account-update'), visible)
      assert.equal(withPlugin.helpSectionById('account').articles.includes('account-update'), visible)
      assert.deepEqual(withPlugin.resolveHelpView(article), visible ? { ...article, sectionId: 'account' } : { page: 'help' })
    }
  })

  it('splits article body on blank lines', () => {
    assert.deepEqual(helpBodyParagraphs('一段\n\n二段\n\n\n三段'), [
      '一段',
      '二段',
      '三段',
    ])
  })
})

describe('help copy', () => {
  it('has title, preview, and body for every section and article', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      const catalog = CATALOGS[locale]
      assert.ok(catalog['help.hint'])
      assert.ok(catalog['help.openSettings'])
      for (const sectionId of HELP_SECTION_IDS) {
        assert.ok(catalog[helpSectionTitleKey(sectionId)], sectionId)
        assert.ok(catalog[helpSectionPreviewKey(sectionId)], sectionId)
      }
      for (const articleId of HELP_ARTICLE_IDS) {
        const title = catalog[helpArticleTitleKey(articleId)]
        const preview = catalog[helpArticlePreviewKey(articleId)]
        assert.ok(title, `${locale} ${articleId} title`)
        assert.ok(preview, `${locale} ${articleId} preview`)
        if (helpArticleUsesPackBody(articleId)) {
          assert.ok(
            catalog[`help.article.${articleId}.body.cn`],
            `${locale} ${articleId} body.cn`,
          )
          assert.ok(
            catalog[`help.article.${articleId}.body.intl`],
            `${locale} ${articleId} body.intl`,
          )
          assert.equal(
            Object.prototype.hasOwnProperty.call(
              catalog,
              helpArticleBodyKey(articleId),
            ),
            false,
            `${locale} ${articleId} must not use legacy .body`,
          )
        } else {
          const body = catalog[helpArticleBodyKey(articleId)]
          assert.ok(body, `${locale} ${articleId} body`)
          assert.ok(
            helpBodyParagraphs(body).length >= 2,
            `${locale} ${articleId} needs at least two paragraphs`,
          )
        }
      }
    }
  })

  it('avoids shell jargon and 这场 / 本场 in help copy', () => {
    const banned = /壳|这场|本场/
    for (const [key, value] of Object.entries(CATALOGS['zh-CN'])) {
      if (!key.startsWith('help.')) continue
      assert.doesNotMatch(value, banned, key)
    }
  })

  it('tells users how to try demos that have no settings item', () => {
    const zh = CATALOGS['zh-CN']
    assert.match(zh['help.article.ask-how.body'], /应用 → 内置/)
    assert.match(zh['help.article.ask-home.body'], /添加到应用库/)
    assert.match(zh['help.article.ask-home.body'], /应用 → 内置 → 能力/)
    assert.match(zh['help.article.ask-home.body'], /首页快捷操作/)
    assert.match(zh['help.article.ask-home.body'], /扫码打开/)
    assert.match(zh['help.article.ask-home.body'], /demosc:/)
    assert.match(zh['help.article.ask-list.body'], /添加到应用库/)
    assert.match(zh['help.article.ask-list.body'], /首页摘要/)
    assert.match(zh['help.article.ask-remind.body'], /应用 → 内置 → 提醒/)
    assert.match(zh['help.article.ask-remind.body'], /首页信息栏演示/)
    assert.match(zh['help.article.ask-ai.body'], /中英互译/)
    assert.match(zh['help.article.ask-keyboard.body'], /设置 → 开发者选项 → 键盘/)
    assert.match(zh['help.article.ask-keyboard.body'], /随造听写/)
    assert.match(zh['help.article.ask-search.body'], /联网搜索/)
    assert.match(zh['help.article.ask-search.body'], /应用 → 内置/)
    assert.equal(
      Object.prototype.hasOwnProperty.call(zh, 'help.article.ask-cloud.body'),
      false,
    )
    assert.equal(
      Object.prototype.hasOwnProperty.call(zh, 'help.article.account-selfhost.body'),
      false,
    )
    assert.match(zh['help.article.ask-weixin.body'], /我的设备/)
    assert.match(zh['help.article.ask-weixin.body'], /随造账号/)
    assert.doesNotMatch(zh['help.article.ask-weixin.body'], /我的服务/)
    assert.doesNotMatch(zh['help.article.library-shelves.body'], /下载官方应用/)
    assert.doesNotMatch(zh['help.article.account-login.body'], /线上应用/)
    assert.match(zh['help.article.account-backup.body'], /云备份/)
    assert.equal(
      Object.prototype.hasOwnProperty.call(zh, 'help.article.cloud-processes.body'),
      false,
    )
    assert.equal(
      Object.prototype.hasOwnProperty.call(
        CATALOGS.en,
        'help.article.account-selfhost.body',
      ),
      false,
    )
    assert.match(zh['help.article.ask-connections.body'], /已配对连接/)
    assert.match(zh['help.article.ask-device.body'], /常亮和震动/)
    assert.match(zh['help.article.library-restore.body'], /回收站/)
    assert.match(zh['help.article.make-repair.body'], /官方修复/)
    assert.match(zh['help.article.make-plan-history.body'], /历史版本/)
    assert.match(zh['help.article.make-plan-history.body'], /任务计划/)
    assert.match(CATALOGS.en['help.article.make-plan-history.body'], /Version history/)
    assert.match(zh['help.article.account-feedback.body'], /反馈与举报/)
    assert.match(zh['help.article.account-feedback.body'], /12377/)
    assert.match(zh['help.article.account-feedback.body'], /我的反馈/)
    assert.match(CATALOGS.en['help.article.account-feedback.body'], /Feedback & report/)
    assert.match(zh['help.article.more-audit.body'], /设置 → 隐私 → 联网/)
    assert.match(CATALOGS.en['help.article.ask-game.body'], /2D canvas game/)
    assert.match(zh['help.article.ask-look.body'], /浅色和深色/)
    assert.doesNotMatch(zh['help.article.ask-look.body'], /页样式/)
    assert.match(zh['help.article.ask-studio.body'], /场景联动/)
  })

  it('includes the new account and support compliance topics', () => {
    installChannelSlot({ legalPack: 'zh-CN' })
    assert.equal(helpSectionById('support').articles[0], 'support-login')
    assert.match(
      CATALOGS['zh-CN'][helpArticleBodyKeyForPack('account-close')],
      /注销账号/,
    )
    assert.match(
      CATALOGS['zh-CN'][helpArticleBodyKeyForPack('account-refund')],
      /14 天/,
    )
    installChannelSlot({ legalPack: 'en' })
    assert.match(
      CATALOGS.en[helpArticleBodyKeyForPack('account-billing')],
      /Paddle/,
    )
    installChannelSlot(null)
  })

  it('tells how to have Studio open an installed app now', () => {
    const zh = CATALOGS['zh-CN']
    const en = CATALOGS.en
    assert.equal(isHelpArticleId('ask-invoke'), true)
    assert.match(zh['help.article.ask-invoke.title'], /让创作助手打开应用/)
    assert.match(zh['help.article.ask-invoke.body'], /让创作助手立即打开/)
    assert.match(zh['help.article.ask-invoke.body'], /打开首页快捷操作，写笔记：买牛奶/)
    assert.match(zh['help.article.ask-invoke.body'], /用笔记应用记下：明天下午开会/)
    assert.match(zh['help.article.ask-invoke.body'], /跨应用代码参考/)
    assert.match(zh['help.article.home-dictate.body'], /打开首页快捷操作，写笔记：买牛奶/)
    assert.match(zh['help.article.home-dictate.title'], /按住说话/)
    assert.match(zh['help.article.home-dictate.body'], /按住说话/)
    assert.doesNotMatch(zh['help.article.home-dictate.body'], /包包|彩蛋|七下|摇一摇/)
    assert.doesNotMatch(zh['help.article.home-dictate.body'], /点听写打开菜单|点一下听写打开菜单/)
    assert.match(zh['help.article.ask-how.body'], /让创作助手打开应用/)
    assert.match(en['help.article.ask-invoke.title'], /Have Studio open it now/)
    assert.match(en['help.article.ask-invoke.body'], /Open Home quick actions, jot a note: buy milk/)
    assert.match(en['help.article.ask-invoke.body'], /Use that notes app to jot: meeting tomorrow afternoon/)
    assert.match(en['help.article.home-dictate.body'], /Open Home quick actions, jot a note: buy milk/)
    assert.match(en['help.article.home-dictate.title'], /Hold to talk/)
    assert.match(en['help.article.home-dictate.body'], /hold to talk/i)
    assert.doesNotMatch(en['help.article.home-dictate.body'], /Popal|easter egg|seven times|Shake can/i)
    assert.doesNotMatch(en['help.article.home-dictate.body'], /Tap it to open the menu/)
    assert.match(en['help.article.ask-how.body'], /Have Studio open it now/)
  })
})
