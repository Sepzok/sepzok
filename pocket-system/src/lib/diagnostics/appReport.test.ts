import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { PocketApp } from '../../types.ts'
import {
  APP_REPORT_CATEGORIES,
  APP_REPORT_FORMAT,
  APP_REPORT_SOURCE,
  appReportFileNames,
  appReportProvenance,
  buildAppReportPack,
  resolveAppReportSendPath,
  validateAppReportForm,
  wrapGenerationReportPack,
  clipAppReportDetail,
  APP_REPORT_DETAIL_MAX,
} from './appReport.ts'

function app(partial: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'app_1',
    name: '试一试',
    files: { 'index.html': '<p>hi</p>', 'main.js': '' },
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  } as PocketApp
}

describe('appReportProvenance', () => {
  it('maps official-copy and trial source to existing AppOrigin values', () => {
    assert.equal(appReportProvenance(undefined), 'self')
    assert.equal(
      appReportProvenance({
        type: 'official-copy',
        templateId: 'weixin-chat',
        templateVersion: '1',
        copiedAt: 1,
      }),
      'official',
    )
    assert.equal(
      appReportProvenance({
        type: 'official-trial',
        templateId: 'demo',
        templateVersion: '1',
        source: 'builtin',
        createdAt: 1,
        expiresAt: 2,
      }),
      'builtin',
    )
    assert.equal(
      appReportProvenance({
        type: 'legacy-preset',
        templateId: 'today-workbench',
      }),
      'official',
    )
  })
})

describe('validateAppReportForm', () => {
  it('requires details only for other', () => {
    assert.equal(validateAppReportForm({ category: 'illegal', message: '' }).ok, true)
    assert.equal(validateAppReportForm({ category: 'other', message: '' }).ok, false)
    assert.equal(validateAppReportForm({ category: 'other', message: '抄了我的图' }).ok, true)
  })
})

describe('buildAppReportPack', () => {
  it('writes sepzok-app-report-v1 with names only, not file bodies', () => {
    const pack = buildAppReportPack({
      app: app(),
      surface: 'library',
      category: 'illegal',
      message: '',
    })
    assert.equal(pack.format, APP_REPORT_FORMAT)
    assert.equal(pack.source, APP_REPORT_SOURCE)
    assert.equal(pack.surface, 'library')
    assert.equal(pack.category, 'illegal')
    assert.ok(pack.message.trim())
    assert.deepEqual(pack.app.fileNames, ['index.html', 'main.js'])
    assert.equal(JSON.stringify(pack).includes('<p>hi</p>'), false)
    assert.equal(pack.app.provenance, 'self')
  })

  it('keeps category enum stable', () => {
    assert.deepEqual(
      [...APP_REPORT_CATEGORIES],
      ['generation', 'illegal', 'fraud', 'rights', 'other'],
    )
  })

  it('wraps the old generation reporter as sepzok-app-report-v1', () => {
    const pack = wrapGenerationReportPack({
      appId: 'app_9',
      appName: '试一试',
      reason: '生成了不该出现的内容',
    })
    assert.equal(pack.format, APP_REPORT_FORMAT)
    assert.equal(pack.source, APP_REPORT_SOURCE)
    assert.equal(pack.surface, 'studio')
    assert.equal(pack.category, 'generation')
    assert.equal(pack.message, '生成了不该出现的内容')
    assert.equal(pack.app.id, 'app_9')
  })

  it('attaches a redacted process dump for the official trace intent', () => {
    const pack = buildAppReportPack({
      app: app(),
      surface: 'studio',
      category: 'generation',
      message: '失败：设置应用图标',
      intent: 'trace',
      detail: 'Tool set_icon\nArgs {"icon":"settings","token":"abc"}\nError\n需要 id',
    })
    assert.equal(pack.intent, 'trace')
    assert.equal(pack.category, 'generation')
    assert.equal(pack.message, '失败：设置应用图标')
    assert.match(pack.detail || '', /"icon":"settings"/)
    assert.match(pack.detail || '', /\[REDACTED\]/)
    assert.doesNotMatch(pack.detail || '', /token":"abc/)
    assert.equal(
      clipAppReportDetail(`${'x'.repeat(APP_REPORT_DETAIL_MAX + 20)}`).length,
      APP_REPORT_DETAIL_MAX,
    )
  })
})

describe('appReportFileNames', () => {
  it('sorts and caps names', () => {
    assert.deepEqual(appReportFileNames({ b: '1', a: '2' }), ['a', 'b'])
  })
})

describe('resolveAppReportSendPath', () => {
  it('uses official when logged in; login when not; local when cloud off', () => {
    assert.equal(
      resolveAppReportSendPath({
        cloudEnabled: true,
        loggedIn: true,
        apiBase: 'https://example.test',
        profile: 'official',
      }),
      'official',
    )
    assert.equal(
      resolveAppReportSendPath({
        cloudEnabled: true,
        loggedIn: false,
        apiBase: 'https://example.test',
        profile: 'official',
      }),
      'login',
    )
    assert.equal(
      resolveAppReportSendPath({
        cloudEnabled: false,
        loggedIn: false,
        apiBase: null,
        profile: 'offline',
      }),
      'local',
    )
  })
})

describe('AppReportModal trace intent', () => {
  it('hides report category chips and keeps process dump off the note field', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const modal = readFileSync(
      join(here, '../../components/AppReportModal.tsx'),
      'utf8',
    )
    assert.match(modal, /isTrace \? t\('studio.report.traceTitle'\)/)
    assert.match(modal, /isTrace \? null/)
    assert.match(modal, /user-feedback-cats is-report/)
    assert.match(modal, /detail: attachedDetail/)
    assert.match(modal, /intent: isTrace \? 'trace' : 'report'/)
    assert.doesNotMatch(modal, /setMessage\(attachedDetail/)
  })
})
