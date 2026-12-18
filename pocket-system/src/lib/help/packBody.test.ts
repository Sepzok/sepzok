import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { CATALOGS } from '../i18n/catalog.ts'
import {
  HELP_PACK_BODY_ARTICLE_IDS,
  helpArticleTitleKey,
  helpArticlePreviewKey,
  helpBodyParagraphs,
} from './catalog.ts'
import {
  helpArticleBodyKeyForPack,
  helpArticlePreviewKeyForPack,
  helpBodyPackVariant,
} from './packBody.ts'

const CN_BANNED_INTL = /Paddle|App Store|Google Play|7-day trial|billing email/i
const INTL_BANNED_CN = /微信|支付宝|12377|12315|12321/

describe('help pack body', () => {
  it('selects cn vs intl variant from legal pack', () => {
    installChannelSlot({ legalPack: 'zh-CN' })
    assert.equal(helpBodyPackVariant(), 'cn')
    assert.equal(helpArticleBodyKeyForPack('account-billing'), 'help.article.account-billing.body.cn')
    installChannelSlot({ legalPack: 'en' })
    assert.equal(helpBodyPackVariant(), 'intl')
    assert.equal(helpArticleBodyKeyForPack('account-billing'), 'help.article.account-billing.body.intl')
    installChannelSlot(null)
  })

  it('selects cn vs intl preview for split pack articles', () => {
    installChannelSlot({ legalPack: 'zh-CN' })
    assert.equal(
      helpArticlePreviewKeyForPack('support-login'),
      'help.article.support-login.preview.cn',
    )
    installChannelSlot({ legalPack: 'en' })
    assert.equal(
      helpArticlePreviewKeyForPack('support-login'),
      'help.article.support-login.preview.intl',
    )
    installChannelSlot(null)
  })

  it('has pack titles, previews, and both body variants for every pack article', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      const catalog = CATALOGS[locale]
      for (const articleId of HELP_PACK_BODY_ARTICLE_IDS) {
        assert.ok(catalog[helpArticleTitleKey(articleId)], `${locale} ${articleId} title`)
        assert.ok(catalog[helpArticlePreviewKey(articleId)], `${locale} ${articleId} preview`)
        const bodyCn = catalog[`help.article.${articleId}.body.cn`]
        const bodyIntl = catalog[`help.article.${articleId}.body.intl`]
        assert.ok(bodyCn, `${locale} ${articleId} body.cn`)
        assert.ok(bodyIntl, `${locale} ${articleId} body.intl`)
        assert.ok(
          helpBodyParagraphs(bodyCn).length >= 2,
          `${locale} ${articleId} body.cn paragraphs`,
        )
        assert.ok(
          helpBodyParagraphs(bodyIntl).length >= 2,
          `${locale} ${articleId} body.intl paragraphs`,
        )
        assert.doesNotMatch(bodyCn, CN_BANNED_INTL, `${locale} ${articleId} body.cn intl terms`)
        assert.doesNotMatch(bodyIntl, INTL_BANNED_CN, `${locale} ${articleId} body.intl cn terms`)
        assert.doesNotMatch(bodyCn, /！|!/, `${locale} ${articleId} body.cn bang`)
        assert.doesNotMatch(bodyIntl, /！|!/, `${locale} ${articleId} body.intl bang`)
        if (articleId === 'support-login') {
          const previewCn = catalog['help.article.support-login.preview.cn']
          const previewIntl = catalog['help.article.support-login.preview.intl']
          assert.ok(previewCn, `${locale} support-login preview.cn`)
          assert.ok(previewIntl, `${locale} support-login preview.intl`)
          assert.doesNotMatch(previewIntl, /SMS|短信/, `${locale} support-login preview.intl sms`)
        }
      }
    }
  })
})