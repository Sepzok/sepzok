import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { before, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  applyShareAssetsToApp,
  armShareAutoSubmit,
  armShareBrainstorm,
  buildShareBrainstormNotes,
  buildShareSeedMessage,
  clearShareAutoSubmit,
  clearShareBrainstorm,
  consumeShareAutoSubmit,
  consumeShareBrainstorm,
  peekShareAutoSubmit,
  prepareComposeFromShare,
} from './shareCompose.ts'
import { formatPageFetchError, pageTitleAsAppName } from './webPage.ts'
import type { PocketApp } from '../types'

before(() => {
  setLocaleForTests('zh-CN')
})

function emptyApp(): PocketApp {
  return {
    id: 'app-1',
    name: '未命名应用',
    description: '',
    files: { 'index.html': '<html></html>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    role: 'app',
  }
}

describe('buildShareBrainstormNotes', () => {
  it('keeps page material without an agent make-app intro', () => {
    const notes = buildShareBrainstormNotes(
      { mimeType: 'text/plain', url: 'https://shop.example/menu' },
      {
        page: {
          url: 'https://shop.example/menu',
          title: '街边面馆',
          description: '牛肉面 18 元',
          text: '今日面：牛肉面、阳春面',
        },
      },
    )
    assert.doesNotMatch(notes, /请根据|创建轻应用|不要只做打开/)
    assert.match(notes, /https:\/\/shop\.example\/menu/)
    assert.match(notes, /街边面馆/)
    assert.match(notes, /今日面：牛肉面、阳春面/)
  })

  it('mentions a shared image path for brainstorm notes', () => {
    const notes = buildShareBrainstormNotes({
      mimeType: 'image/png',
      image: { mimeType: 'image/png', dataUrl: 'data:image/png;base64,aaa' },
    })
    assert.match(notes, /shared\/share-image\.png/)
  })
})

describe('buildShareSeedMessage', () => {
  it('includes fetched page text when composing from a link', () => {
    const seed = buildShareSeedMessage(
      { mimeType: 'text/plain', url: 'https://shop.example/menu' },
      {
        page: {
          url: 'https://shop.example/menu',
          title: '街边面馆',
          description: '牛肉面 18 元',
          text: '今日面：牛肉面、阳春面',
        },
      },
    )
    assert.match(seed, /不要只做打开原网页的空应用/)
    assert.match(seed, /https:\/\/shop\.example\/menu/)
    assert.match(seed, /街边面馆/)
    assert.match(seed, /今日面：牛肉面、阳春面/)
  })

  it('states an explicit read failure instead of dropping the link', () => {
    const seed = buildShareSeedMessage(
      { mimeType: 'text/plain', url: 'https://news.example/a' },
      { pageError: '请先登录随造账号，再读取网页' },
    )
    assert.match(seed, /https:\/\/news\.example\/a/)
    assert.match(seed, /链接页面读取失败/)
    assert.match(seed, /请先登录随造账号，再读取网页/)
    assert.doesNotMatch(seed, /页面正文/)
  })
})

describe('prepareComposeFromShare', () => {
  it('seeds idea notes for brainstorm and does not auto-submit', async () => {
    const { app, seedDraft, autoSubmit, openBrainstorm } =
      await prepareComposeFromShare(
        { mimeType: 'text/plain', url: 'https://shop.example/menu' },
        {
          fetchPage: async (url) => ({
            url,
            title: '街边面馆菜单',
            description: '堂食外带',
            text: '牛肉面 18 元',
          }),
        },
      )
    assert.equal(app.name, '街边面馆菜单')
    assert.equal(app.description, '堂食外带')
    assert.equal(app.createPending, true)
    assert.equal(autoSubmit, false)
    assert.equal(openBrainstorm, true)
    assert.match(seedDraft, /牛肉面 18 元/)
    assert.doesNotMatch(seedDraft, /请根据|创建轻应用/)
    assert.equal(app.createDraft?.ideaNotes, seedDraft)
  })

  it('keeps creating when page fetch fails', async () => {
    const { app, seedDraft, autoSubmit, openBrainstorm } =
      await prepareComposeFromShare(
        {
          mimeType: 'text/plain',
          text: 'https://x.example',
          url: 'https://x.example',
        },
        {
          fetchPage: async () => {
            throw Object.assign(new Error('不能读取这个地址'), {
              code: 'blocked_url',
            })
          },
        },
      )
    assert.equal(autoSubmit, false)
    assert.equal(openBrainstorm, true)
    assert.match(app.name, /未命名/)
    assert.equal(app.createPending, true)
    assert.match(seedDraft, /链接页面读取失败/)
    assert.match(seedDraft, /该地址不支持读取/)
    assert.equal(app.createDraft?.ideaNotes, seedDraft)
  })

  it('seeds text-only share into idea notes without auto-submit', async () => {
    const { autoSubmit, seedDraft, openBrainstorm, app } =
      await prepareComposeFromShare({
        mimeType: 'text/plain',
        text: '记一下每天花销',
      })
    assert.equal(autoSubmit, false)
    assert.equal(openBrainstorm, true)
    assert.match(seedDraft, /记一下每天花销/)
    assert.equal(app.createDraft?.ideaNotes, seedDraft)
  })
})

describe('applyShareAssetsToApp', () => {
  it('stores a shared image as a data URL file', () => {
    const next = applyShareAssetsToApp(emptyApp(), {
      mimeType: 'image/png',
      image: { mimeType: 'image/png', dataUrl: 'data:image/png;base64,aaa' },
    })
    assert.equal(next.files['shared/share-image.png'], 'data:image/png;base64,aaa')
  })
})

describe('share auto-submit latch', () => {
  it('is app-scoped and stays armed until cleared', () => {
    armShareAutoSubmit('app-a', '  做个菜单  ')
    assert.equal(peekShareAutoSubmit('app-b'), null)
    assert.equal(peekShareAutoSubmit('app-a'), '做个菜单')
    assert.equal(peekShareAutoSubmit('app-a'), '做个菜单')
    clearShareAutoSubmit('app-a')
    assert.equal(peekShareAutoSubmit('app-a'), null)
  })

  it('consume clears the armed draft', () => {
    armShareAutoSubmit('app-a', '做个菜单')
    assert.equal(consumeShareAutoSubmit('app-a'), '做个菜单')
    assert.equal(consumeShareAutoSubmit('app-a'), null)
  })
})

describe('share brainstorm latch', () => {
  it('arms once per app until consumed', () => {
    clearShareBrainstorm('app-a')
    armShareBrainstorm('app-a')
    assert.equal(consumeShareBrainstorm('app-b'), false)
    assert.equal(consumeShareBrainstorm('app-a'), true)
    assert.equal(consumeShareBrainstorm('app-a'), false)
  })
})

describe('host compose-from-share wiring', () => {
  it('opens theme brainstorm instead of agent auto-submit', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readFileSync(join(here, '../app/useShareRouting.ts'), 'utf8')
    assert.match(src, /armShareBrainstorm/)
    assert.match(src, /autoSubmit:\s*false/)
    assert.match(src, /seedDraft:\s*''/)
    assert.doesNotMatch(
      src,
      /openStudio\(app,\s*\{[\s\S]*?autoSubmit,\s*skipGuidePick/,
    )
  })
})

describe('page helpers', () => {
  it('trims a long title for the app name', () => {
    assert.equal(pageTitleAsAppName('  今日特价面  '), '今日特价面')
    assert.equal(pageTitleAsAppName('一'.repeat(50)).length, 40)
    assert.equal(pageTitleAsAppName('   '), '')
  })

  it('maps fetch error codes to user copy', () => {
    assert.match(
      formatPageFetchError({ code: 'unauthorized' }),
      /登录/,
    )
    assert.match(formatPageFetchError({ code: 'blocked_url' }), /不支持读取/)
    assert.match(formatPageFetchError({ code: 'not_html' }), /不是网页/)
  })
})
