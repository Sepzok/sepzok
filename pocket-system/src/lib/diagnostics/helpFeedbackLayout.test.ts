import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import { helpEn } from '../i18n/locales/en/help.ts'
import { settingsEn } from '../i18n/locales/en/settings.ts'
import { helpZh } from '../i18n/locales/zh-CN/help.ts'
import { settingsZh } from '../i18n/locales/zh-CN/settings.ts'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

const shortActionKeys = [
  'settings.userFeedback.addFromAlbum',
  'settings.userFeedback.recapture',
  'settings.userFeedback.exportLocal',
  'settings.userFeedback.goLogin',
  'settings.userFeedback.sentClear',
  'settings.userFeedback.pagePrev',
  'settings.userFeedback.pageNext',
  'settings.diagnostics.export',
  'settings.diagnostics.clear',
] as const

const shortCaptionKeys = [
  'settings.userFeedback.shotEmpty',
  'settings.userFeedback.path.official',
  'settings.userFeedback.path.login',
  'settings.userFeedback.path.local',
  'settings.userFeedback.sentEmpty',
  'settings.userFeedback.sentCount',
  'settings.diagnostics.journal.count',
  'settings.diagnostics.journal.empty',
] as const

describe('help & feedback layout copy', () => {
  it('keeps action labels short enough for a phone column', () => {
    for (const key of shortActionKeys) {
      assert.ok(settingsZh[key].length <= 6, `${key} zh is too long: ${settingsZh[key]}`)
      assert.ok(settingsEn[key].length <= 14, `${key} en is too long: ${settingsEn[key]}`)
    }
  })

  it('keeps helper captions to one short line', () => {
    for (const key of shortCaptionKeys) {
      assert.doesNotMatch(settingsZh[key], /。/)
      assert.ok(settingsZh[key].length <= 18, `${key} zh is too long: ${settingsZh[key]}`)
      assert.ok(settingsEn[key].length <= 48, `${key} en is too long: ${settingsEn[key]}`)
    }
  })
})

describe('help & feedback overflow CSS', () => {
  it('keeps shared dialog width stable instead of shrink-to-fit', () => {
    const shell = readStyleBundle(join(here, '../../styles/shell-nav.css'))
    assert.match(shell, /\.modal-backdrop\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/)
    assert.match(shell, /\.modal-backdrop\s*\{[^}]*justify-items:\s*stretch/)
    assert.doesNotMatch(shell, /\.modal-backdrop\s*\{[^}]*place-items:\s*center/)
    assert.match(shell, /\.modal\s*\{[^}]*width:\s*min\(36rem,\s*100%\)/)
    assert.match(shell, /\.modal\s*\{[^}]*max-width:\s*min\(36rem,\s*100%\)/)
    assert.match(shell, /\.modal\s*\{[^}]*margin-inline:\s*auto/)
    assert.match(shell, /\.modal\s*\{[^}]*min-width:\s*0/)
  })

  it('keeps long report categories readable in the scrollable modal', () => {
    const shell = readStyleBundle(join(here, '../../styles/shell-nav.css'))
    assert.match(shell, /\.user-feedback-cats\.is-report\s*\{[^}]*repeat\(2, minmax\(0, 1fr\)\)/)
    assert.match(shell, /\.is-report:lang\(zh\)\s*\{[^}]*repeat\(5, minmax\(0, 1fr\)\)/)
    assert.match(shell, /\.user-feedback-cats \.studio-tab\s*\{[^}]*white-space: normal;[^}]*overflow-wrap: anywhere/)
  })

  it('stacks feedback actions and lets labels wrap', () => {
    const shell = readStyleBundle(join(here, '../../styles/shell-nav.css'))
    assert.match(shell, /\.user-feedback-cats\s*\{[^}]*grid-template-columns:\s*repeat\(3/)
    assert.match(shell, /\.user-feedback-shot-actions\s*\{[^}]*grid-template-columns:\s*repeat\(2/)
    assert.match(shell, /\.user-feedback-shot-actions \.btn[\s\S]*?white-space:\s*normal/)
    assert.match(shell, /\.user-feedback-actions\s*\{[^}]*display:\s*grid/)
    assert.match(shell, /\.user-feedback-actions \.btn[\s\S]*?white-space:\s*normal/)
    assert.doesNotMatch(shell, /\.user-feedback-modal \.modal-actions \.btn[\s\S]*white-space:\s*nowrap/)
    const modal = readFileSync(
      join(here, '../../components/StudioOfficialRepairModal.tsx'),
      'utf8',
    )
    assert.match(modal, /SettingsToggleRow/)
    assert.doesNotMatch(modal, /studio-repair-consent/)
  })

  it('pins sent-list toggle and stacks journal toolbar', () => {
    const settings = readSettingsCss()
    assert.match(
      settings,
      /\.help-feedback-sent-head\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/,
    )
    assert.match(
      settings,
      /\.help-feedback-sent-actions\s*\{[^}]*align-items:\s*start/,
    )
    assert.match(
      settings,
      /\.help-feedback-sent-pager\s*\{[^}]*grid-template-columns:\s*auto\s+minmax\(0,\s*1fr\)\s+auto/,
    )
    assert.match(settings, /\.help-journal-toolbar\s*\{[^}]*grid-template-columns:\s*1fr/)
    assert.match(settings, /\.help-journal-toolbar \.btn[\s\S]*?white-space:\s*normal/)
    assert.match(settings, /\.help-journal-toolbar \.btn[\s\S]*?overflow-wrap:\s*break-word/)
    assert.match(
      settings,
      /\.help-journal-toolbar\s*\{[^}]*grid-template-columns:\s*repeat\(2,/,
    )
    assert.match(settings, /\.issue-journal-filter\s*\{[^}]*min-height:\s*var\(--touch\)/)
    assert.match(settings, /\.issue-journal-filter\s*\{[^}]*white-space:\s*normal/)
    assert.match(settings, /\.issue-journal-toggle\s*\{[^}]*align-self:\s*start/)
    assert.match(settings, /\.issue-journal-toggle\s*\{[^}]*white-space:\s*normal/)
  })

  it('stacks diagnostic-export actions so long labels wrap instead of clipping', () => {
    const settings = readSettingsCss()
    assert.match(
      settings,
      /\.modal\.diagnostic-export-modal \.modal-actions-end\s*\{[^}]*flex-wrap:\s*wrap/,
    )
    assert.match(
      settings,
      /\.modal\.diagnostic-export-modal \.modal-actions-end\s*\{[^}]*flex:\s*1 1 100%/,
    )
    assert.match(
      settings,
      /\.modal\.diagnostic-export-modal \.modal-actions \.btn[\s\S]*?flex:\s*1 1 100%/,
    )
    assert.match(
      settings,
      /\.modal\.diagnostic-export-modal \.modal-actions \.btn[\s\S]*?white-space:\s*normal/,
    )
    assert.match(
      settings,
      /\.modal\.diagnostic-export-modal \.modal-actions \.btn[\s\S]*?overflow-wrap:\s*break-word/,
    )
    assert.match(
      settings,
      /\.diagnostic-export-body \.theme-switcher\s*\{[^}]*flex-wrap:\s*wrap/,
    )
  })
})

describe('settings root send-feedback', () => {
  it('routes guides and feedback through one Help & feedback hub', () => {
    const settings = [
      '../../views/SettingsView.tsx',
      '../../views/settings/kernelPages.tsx',
    ]
      .map((rel) => readFileSync(join(here, rel), 'utf8'))
      .join('\n')
    const help = readFileSync(
      join(here, '../../components/online-settings/HelpFeedbackPanel.tsx'),
      'utf8',
    )
    assert.match(settings, /case 'help-feedback':/)
    assert.match(settings, /registryRows\('help-feedback'\)/)
    assert.match(settings, /listSettingsHubRows\(runtimeInput, 'help-feedback'\)/)
    assert.match(settings, /findSettingsPageBody\('online-data', runtimeInput\)/)
    assert.match(settings, /<HelpFeedbackPanel/)
    assert.match(settings, /feedbackBody \? null : registryRows\('help-feedback'\)/)
    assert.doesNotMatch(settings, /requestOpenUserFeedback/)
    assert.match(help, /requestOpenUserFeedback\(\{ source: 'settings' \}\)/)
    assert.doesNotMatch(help, /sessionId/)
    const hub = readFileSync(
      join(here, '../../components/online-settings/hubs.tsx'),
      'utf8',
    )
    assert.doesNotMatch(hub, /online-data/)
    assert.doesNotMatch(hub, /settings\.page\.online\.data/)
    const identity = readFileSync(
      join(here, '../../components/online-settings/OnlineIdentityCard.tsx'),
      'utf8',
    )
    assert.match(identity, /onNavigate\('online-account'\)/)
    const connection = readFileSync(
      join(here, '../../components/online-settings/OnlineConnectionPage.tsx'),
      'utf8',
    )
    assert.doesNotMatch(connection, /pairInbox|online-pair-inbox/)
    const app = readAppSource()
    assert.doesNotMatch(app, /startPairInboxWatch/)
    assert.match(
      app,
      /<ScreenshotFeedbackHost[\s\S]*onGoLogin=\{\(\) => \{[\s\S]*settingsPage: 'online-account'/,
    )
  })

  it('titles the online-data alias as my feedback, not a second send layer', () => {
    const registry = readFileSync(
      join(here, '../../lib/settingsRegistry.ts'),
      'utf8',
    )
    assert.match(registry, /route\('online-data', 'help-feedback', \{[\s\S]*titleKey: 'settings\.userFeedback\.sentTitle'/)
    assert.doesNotMatch(registry, /route\('online-data', 'help-feedback', \{[\s\S]*titleKey: 'settings\.userFeedback\.navTitle'/)
    const pageTitle = readFileSync(
      join(here, '../../views/settings/pageTitle.ts'),
      'utf8',
    )
    assert.match(pageTitle, /case 'online-data':[\s\S]*settings\.userFeedback\.sentTitle/)
  })

  it('refreshes cloud work status from the sent-list header', () => {
    const help = readFileSync(
      join(here, '../../components/online-settings/HelpFeedbackPanel.tsx'),
      'utf8',
    )
    assert.match(help, /refreshSentList/)
    assert.match(help, /settings\.common\.refresh/)
    assert.match(help, /settings\.common\.loading/)
    assert.match(help, /help-feedback-sent-refresh/)
    assert.match(help, /cloudListMyFeedback\(\)/)
    assert.match(help, /settings\.userFeedback\.sentRefreshed/)
    assert.equal(settingsZh['settings.userFeedback.sentRefreshed'], '已更新处理进度')
    assert.equal(settingsEn['settings.userFeedback.sentRefreshed'], 'Work status updated')
  })

  it('updates the list chip after follow-up and while the page stays open', () => {
    const help = readFileSync(
      join(here, '../../components/online-settings/HelpFeedbackPanel.tsx'),
      'utf8',
    )
    assert.match(help, /preferFresherCloudRows/)
    assert.match(help, /visibilitychange/)
    assert.match(help, /setInterval/)
    assert.match(help, /cloudFollowUpFeedback/)
    assert.match(help, /feedbackDisplayStatus\(remote\)/)
  })

  it('shows a sent-list count and pages the merged list', () => {
    const help = readFileSync(
      join(here, '../../components/online-settings/HelpFeedbackPanel.tsx'),
      'utf8',
    )
    assert.match(help, /settings\.userFeedback\.sentCount/)
    assert.match(help, /sliceFeedbackListPage/)
    assert.match(help, /help-feedback-sent-pager/)
    assert.match(help, /settings\.userFeedback\.pagePrev/)
    assert.match(help, /settings\.userFeedback\.pageNext/)
    assert.match(help, /settings\.userFeedback\.pageStatus/)
    assert.match(help, /pageItems\.map/)
    assert.equal(settingsZh['settings.userFeedback.category.repair'], '送修')
    assert.equal(settingsEn['settings.userFeedback.category.repair'], 'Repair')
    assert.equal(settingsZh['settings.userFeedback.category.generation'], '生成内容不当')
    assert.equal(settingsEn['settings.userFeedback.category.generation'], 'Bad generation')
    assert.equal(settingsZh['settings.userFeedback.category.illegal'], '违法不良信息')
    assert.equal(settingsEn['settings.userFeedback.category.illegal'], 'Illegal or harmful')
    assert.equal(settingsZh['settings.userFeedback.category.fraud'], '欺诈仿冒')
    assert.equal(settingsEn['settings.userFeedback.category.rights'], 'Infringement')
    assert.equal(settingsZh['settings.userFeedback.sentCount'], '{count} 条')
    assert.equal(settingsEn['settings.userFeedback.sentCount'], '{count} items')
    assert.equal(settingsZh['settings.userFeedback.path.local'], '将导出到本机')
    assert.equal(settingsZh['settings.userFeedback.path.login'], '登录后发送到随造')
    assert.equal(settingsZh['settings.userFeedback.goLogin'], '去登录')
    assert.doesNotMatch(settingsZh['settings.userFeedback.path.local'], /未开通/)
    assert.doesNotMatch(settingsZh['settings.userFeedback.err.officialOff'], /帮助提升体验/)
    assert.doesNotMatch(settingsEn['settings.userFeedback.err.officialOff'], /Help improve/)
    assert.equal(settingsZh['settings.userFeedback.pagePrev'], '上一页')
    assert.equal(settingsEn['settings.userFeedback.pagePrev'], 'Previous')
  })

  it('uses pack title helper for the sent-list headline, never the category', () => {
    const help = readFileSync(
      join(here, '../../components/online-settings/HelpFeedbackPanel.tsx'),
      'utf8',
    )
    assert.match(help, /resolveFeedbackListTitle/)
    assert.match(help, /remote\?\.title \|\| row\.title/)
    assert.doesNotMatch(
      help,
      /<strong>\{t\(`settings\.userFeedback\.category\.\$\{row\.category\}`\)\}<\/strong>/,
    )
  })

  it('lets the user install a repaired app from the same feedback row', () => {
    const help = readFileSync(
      join(here, '../../components/online-settings/HelpFeedbackPanel.tsx'),
      'utf8',
    )
    assert.match(help, /cloudGetRepairPackage/)
    assert.match(help, /applyRepairPackage/)
    assert.match(help, /settings\.userFeedback\.repair\.install/)
    assert.match(help, /help-feedback-repair-install/)
    assert.match(help, /<Modal/)
    assert.match(help, /onOpenApp/)
    assert.match(help, /persistRepairThreadToApp/)
    assert.match(help, /diagnosticId:\s*remote\.id/)
    assert.match(help, /thread:\s*remote\.thread/)
    assert.match(help, /remote\.source !== 'studio-repair'/)
    assert.equal(settingsZh['settings.userFeedback.repair.confirm'], '安装')
    assert.equal(settingsEn['settings.userFeedback.repair.confirm'], 'Install')
    assert.equal(settingsZh['settings.userFeedback.repair.ready'], '可安装')
    assert.doesNotMatch(settingsZh['settings.userFeedback.repair.body'], /服务器|云|包格式/)
  })

  it('keeps the compose field in the leftover band while the IME is open', () => {
    const shell = readStyleBundle(join(here, '../../styles/shell-nav.css'))
    assert.match(
      shell,
      /html\.keyboard-open \.modal-backdrop\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)/,
    )
    assert.match(
      shell,
      /html\.keyboard-open \.modal\s*\{[^}]*max-height:\s*100%/,
    )
    assert.doesNotMatch(
      shell,
      /html\.keyboard-open \.modal\s*\{[^}]*max-height:\s*calc\(\s*var\(--vvh/,
    )
    assert.match(
      shell,
      /html\.keyboard-open \.user-feedback-modal \.user-feedback-shot[\s\S]*display:\s*none/,
    )
    const modal = readFileSync(
      join(here, '../../components/UserFeedbackModal.tsx'),
      'utf8',
    )
    assert.match(modal, /user-feedback-modal/)
    assert.match(modal, /settings\.userFeedback\.messageLabel/)
    assert.match(modal, /<TextArea/)
    assert.match(modal, /user-feedback-session/)
    assert.match(modal, /feedbackSessionAttachStartsOn\(sessionId, appId\)/)
    assert.match(modal, /resolveFeedbackSessionForPack/)
    assert.match(modal, /buildUserFeedbackPack\([\s\S]*session/)
    assert.match(modal, /attachFeedbackLlmTrace/)
    assert.match(modal, /disabled=\{attachSession && !sessionsLoaded\}/)
    assert.match(modal, /setSessionsLoading\(false\)/)
    assert.doesNotMatch(modal, /<select/)
    assert.doesNotMatch(modal, /buildSessionStatPayload/)
    assert.match(
      modal,
      /user-feedback-session[\s\S]*user-feedback-shot/,
    )
    assert.doesNotMatch(
      shell,
      /html\.keyboard-open \.user-feedback-modal \.user-feedback-session/,
    )
    const viewport = readFileSync(join(here, '../viewport.ts'), 'utf8')
    assert.match(viewport, /scrollFeedbackComposer/)
    assert.match(viewport, /user-feedback-modal/)
    assert.match(viewport, /help-feedback-thread/)
  })

  it('does not swap the collapsed list preview for a has-reply label', () => {
    const help = readFileSync(
      join(here, '../../components/online-settings/HelpFeedbackPanel.tsx'),
      'utf8',
    )
    assert.doesNotMatch(help, /hasReply/)
    assert.doesNotMatch(help, /latestReply/)
    assert.match(help, /issue-journal-preview">\{row\.message\}/)
    assert.ok(!('settings.userFeedback.hasReply' in settingsZh))
    assert.ok(!('settings.userFeedback.hasReply' in settingsEn))
  })

  it('points light-app 反馈与举报 to host surfaces and 12377 in help', () => {
    assert.match(helpZh['help.article.account-feedback.body'], /反馈与举报/)
    assert.match(helpZh['help.article.account-feedback.body'], /确认/)
    assert.match(helpZh['help.article.account-feedback.body'], /12377/)
    assert.match(helpZh['help.article.account-feedback.body'], /我的反馈/)
    assert.match(helpEn['help.article.account-feedback.body'], /Feedback & report/)
    assert.match(helpEn['help.article.account-feedback.body'], /12377/)
  })
})

describe('run log page', () => {
  it('supports selecting journal rows and sending them to official feedback', () => {
    const page = readFileSync(
      join(here, '../../components/online-settings/OnlineJournalPage.tsx'),
      'utf8',
    )
    assert.match(page, /requestOpenUserFeedback/)
    assert.match(page, /journalIssues:\s*buildFeedbackJournalIssues/)
    assert.match(page, /settings\.diagnostics\.journal\.sendFeedback/)
  })

  it('keeps send-to-official on the export modal, not the toolbar', () => {
    const modal = readFileSync(
      join(here, '../../components/DiagnosticExportModal.tsx'),
      'utf8',
    )
    assert.match(modal, /settings\.diagnosticExport\.sendOfficial/)
    assert.match(modal, /settings\.diagnosticExport\.exportLocal/)
    const page = readFileSync(
      join(here, '../../components/online-settings/OnlineJournalPage.tsx'),
      'utf8',
    )
    assert.doesNotMatch(page, /settings\.diagnosticExport\.sendOfficial/)
  })
})

it('keeps attachment controls stationary while feedback sessions load', () => {
  const shell = readStyleBundle(join(here, '../../styles/shell-nav.css'))
  assert.match(shell, /\.user-feedback-session > \[role="status"\],\s*\.user-feedback-session > \.user-feedback-session-picked,\s*\.user-feedback-session > \.user-feedback-session-list \{[^}]*height: min\([^}]*overflow: auto/)
})
