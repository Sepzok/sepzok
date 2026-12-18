import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  illustratedJsonUrl,
  loadIllustratedHelp,
  resolveIllustratedArticle,
  resolveIllustratedImageUrl,
  usesHostedHelpDocAssets,
  type IllustratedArticle,
} from './illustrated.ts'

const zhAsset: IllustratedArticle = {
  articleId: 'make-preview',
  locale: 'zh-CN',
  steps: [{ title: '预览', image: '/help/doc_assets/zh-CN/make-preview/a.png' }],
}

describe('illustrated help', () => {
  it('keeps i18n when the other locale has assets', () => {
    assert.equal(
      resolveIllustratedArticle('make-preview', 'en', zhAsset),
      null,
    )
    assert.ok(resolveIllustratedArticle('make-preview', 'zh-CN', zhAsset))
  })

  it('does not fall through to another article', () => {
    assert.equal(
      resolveIllustratedArticle('start-first', 'zh-CN', zhAsset),
      null,
    )
  })

  it('loadIllustratedHelp returns null on 404', async () => {
    const loaded = await loadIllustratedHelp('make-preview', 'en', async () => {
      return new Response('missing', { status: 404 })
    })
    assert.equal(loaded, null)
  })

  it('builds a locale-specific url', () => {
    assert.equal(
      illustratedJsonUrl('en', 'make-preview'),
      '/help/doc_assets/en/make-preview/illustrated.json',
    )
  })

  it('rewrites screenshot urls on install-package hosts only', () => {
    const local = '/help/doc_assets/zh-CN/account-login/screenshots/login__after.png'
    assert.equal(usesHostedHelpDocAssets('localhost'), false)
    assert.equal(resolveIllustratedImageUrl(local, 'localhost'), local)
    assert.equal(usesHostedHelpDocAssets('appassets.androidplatform.net'), true)
    assert.equal(resolveIllustratedImageUrl(local, 'appassets.androidplatform.net'), local)
    assert.equal(resolveIllustratedImageUrl(local, 'appassets.sepzod.runtime'), local)
  })

  it('loadIllustratedHelp rewrites images for appassets hosts', async () => {
    const body = {
      articleId: 'account-login',
      locale: 'zh-CN',
      steps: [
        {
          title: '登录',
          image: '/help/doc_assets/zh-CN/account-login/screenshots/login__after.png',
        },
      ],
    }
    const loaded = await loadIllustratedHelp(
      'account-login',
      'zh-CN',
      async () =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      'appassets.androidplatform.net',
    )
    assert.ok(loaded)
    assert.equal(loaded!.steps[0]!.image, body.steps[0]!.image)
  })
})

describe('android sync strips help screenshots', () => {
  it('player drops help; full/ios use allowlist strip+assert; release scans APK', () => {
    const deny = readFileSync(
      join(process.cwd(), 'scripts/lib/android-pack-deny.mjs'),
      'utf8',
    )
    assert.match(deny, /illustrated\.json/)
    assert.match(deny, /isAllowedHelpDocAssetRel/)
    const syncPath = join(process.cwd(), 'scripts/sync-mobile-shell-assets.sh')
    if (existsSync(syncPath)) {
      const sync = readFileSync(syncPath, 'utf8')
      assert.match(sync, /"\$ASSETS\/help"/)
      assert.match(sync, /check-android-pack-deny\.mjs" --strip-and-assert "\$ASSETS"/)
      assert.doesNotMatch(sync, /-name '\*\.png'/)
      assert.doesNotMatch(
        sync.slice(sync.indexOf('ASSETS_KIND" = "player"')),
        /preserve.*help\/doc_assets/,
      )
    }
    const asmRoot = process.env.SEPZOK_ASSEMBLY_ROOT?.trim()
    const iosPath = asmRoot
      ? join(asmRoot, 'private/scripts/sync-ios-shell-assets.sh')
      : ''
    if (iosPath && existsSync(iosPath)) {
      const ios = readFileSync(iosPath, 'utf8')
      assert.match(ios, /check-android-pack-deny\.mjs" --strip-and-assert "\$WWW"/)
      assert.doesNotMatch(ios, /-name '\*\.png'/)
    }
    const releasePath = asmRoot
      ? join(asmRoot, 'private/scripts/release-mobile-shell-local.sh')
      : ''
    if (releasePath && existsSync(releasePath)) {
      const release = readFileSync(releasePath, 'utf8')
      assert.match(release, /upload-help-doc-assets-hosting\.sh/)
      assert.match(release, /check-android-pack-deny\.mjs" --apk/)
      assert.match(release, /check-apk-no-ondevice-engines\.sh/)
    }
  })
})
