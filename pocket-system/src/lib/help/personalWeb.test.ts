import assert from 'node:assert/strict'
import { test } from 'node:test'

test('personal creation keeps recovery advice local and hides unsupported help routes', async () => {
  Object.assign(globalThis, { __PERSONAL_WEB__: true })
  const { helpArticleVisible, resolveHelpView } = await import('./catalog.ts')
  for (const articleId of ['account-backup', 'library-pin', 'library-transfer'] as const) {
    assert.equal(helpArticleVisible(articleId), false)
    assert.deepEqual(resolveHelpView({ page: 'help-article', articleId }), { page: 'help' })
  }
  const { helpEn } = await import('../i18n/locales/en/help.ts')
  const { helpZh } = await import('../i18n/locales/zh-CN/help.ts')
  const { settingsEn } = await import('../i18n/locales/en/settings.ts')
  const { settingsZh } = await import('../i18n/locales/zh-CN/settings.ts')
  const { chromeEn } = await import('../i18n/locales/en/chrome.ts')
  const { chromeZh } = await import('../i18n/locales/zh-CN/chrome.ts')
  for (const copy of [
    { ...helpEn, ...settingsEn, ...chromeEn },
    { ...helpZh, ...settingsZh, ...chromeZh },
  ]) {
    for (const key of [
      'chrome.channelGuide.loginBody', 'chrome.intlSetup.cloud.guide.official.body',
      'settings.hub.dataPrivacy.preview', 'help.article.start-what.body',
      'help.article.account-login.preview', 'help.article.account-login.body',
      'help.article.library-restore.body', 'help.article.support-restore.preview',
      'help.article.support-restore.body.intl',
    ]) {
      assert.ok(copy[key], key)
      assert.doesNotMatch(copy[key], /backup|reinstall|备份|重装/i)
    }
    assert.match(copy['help.article.support-restore.body.intl'], /Do not uninstall|请勿卸载/)
    assert.ok(copy['help.article.account-close.body.intl'].includes('https://en.sepzok.com/account-delete.en.html'))
  }
})
