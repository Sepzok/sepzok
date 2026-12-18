import { readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import { CREATE_GUIDE_EXAMPLES } from './catalog.ts'
import {
  PROMO_REMIX_CARDS,
  generatedFeedItem,
  hasRemixLayoutPreview,
  homeRemixCardTitle,
  homeRemixIdeaGoal,
  homeRemixSeedPrompt,
  homeRemixUserPrompt,
  isDiscoverRemixExampleId,
  listDiscoverFeedItems,
  listDiscoverRemixItems,
  listHomeRemixItems,
  remixPreviewShape,
} from './homeRemix.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('home remix catalog', () => {
  it('home remix is the four promo-film recordings', () => {
    const items = listHomeRemixItems()
    assert.deepEqual(
      items.map((row) => row.replayId),
      ['promo-s1-rest', 'promo-s2-whack', 'promo-s3-ledger', 'promo-s4-list'],
    )
    assert.equal(PROMO_REMIX_CARDS.length, 4)
    assert.equal(
      homeRemixSeedPrompt(items[0], 'zh-CN'),
      '组间休息一分半，到点震一下，最后十秒报数',
    )
    assert.equal(homeRemixCardTitle(items[0], 'zh-CN'), '组间计时')
    assert.equal(homeRemixSeedPrompt(items[2], 'zh-CN'), '做一个记花销：能分类记账。')
    assert.deepEqual(items.map((item) => item.preview), ['rest', 'whack', 'ledger', 'list'])
    for (const item of items) {
      for (const locale of ['zh-CN', 'en'] as const) {
        const summary = homeRemixUserPrompt(item, locale)
        assert.ok(summary.trim())
        assert.notEqual(summary, homeRemixSeedPrompt(item, locale))
        assert.equal(homeRemixSeedPrompt(item, locale), locale === 'en' ? item.promptEn : item.promptZh)
      }
    }
    const feed = listDiscoverFeedItems()
    assert.equal(feed.length, 4)
    assert.equal(feed[0].source, 'promo')
    assert.ok(!feed.some((row) => row.replayId === 'sepzok-ledger'))
    for (const item of items) {
      assert.doesNotMatch(
        homeRemixUserPrompt(item, 'zh-CN'),
        /localStorage|read_platform_example|set_meta|回放/,
      )
    }
  })

  it('matches the word direction and totals of the localised promo apps', () => {
    const preview = read('../../components/HomeRemixPreview.tsx')
    assert.ok(preview.includes("zh ? 'apple' : '苹果'"))
    assert.ok(preview.includes("['train', 'apple', 'quiet']"))
    assert.ok(preview.includes("zh ? '¥186' : '$186.00'"))
    assert.ok(preview.includes("zh ? '¥12' : '12'"))
  })

  it('promo cards are distinct apps: no repeated name, no card prompt that builds another card', () => {
    const zh = PROMO_REMIX_CARDS.map((row) => row.nameZh)
    const en = PROMO_REMIX_CARDS.map((row) => row.nameEn)
    assert.equal(new Set(zh).size, zh.length)
    assert.equal(new Set(en).size, en.length)
    const prompts = PROMO_REMIX_CARDS.map((row) => row.promptZh)
    assert.equal(new Set(prompts).size, prompts.length)
    // 购物清单 may mention the ledger it feeds, but must not ask to build a second one.
    const list = PROMO_REMIX_CARDS.find((row) => row.replayId === 'promo-s4-list')!
    assert.doesNotMatch(list.promptZh, /做一个记花销/)
  })

  it('does not dump the full create-guide list onto home', () => {
    assert.ok(CREATE_GUIDE_EXAMPLES.length > listHomeRemixItems().length)
    assert.equal(
      listHomeRemixItems().some((row) => row.replayId.startsWith('webgl-')),
      false,
    )
  })

  it('Discover catalog lists every light everyday example and skips 3D / actor2d', () => {
    const items = listDiscoverRemixItems()
    assert.ok(items.length >= 20)
    assert.ok(items.length > listHomeRemixItems().length)
    const ids = new Set(items.map((row) => row.exampleId))
    assert.ok(ids.has('xiangqi-drill'))
    assert.ok(ids.has('req-board'))
    assert.ok(ids.has('color-cards'))
    assert.ok(ids.has('sepzok-ledger'))
    const ledger = items.find((row) => row.exampleId === 'sepzok-ledger')
    assert.equal(homeRemixCardTitle(ledger!, 'en'), 'Ledger')
    assert.notEqual(homeRemixCardTitle(ledger!, 'en'), '家庭账本')
    assert.equal(ids.has('webgl-lite'), false)
    assert.equal(ids.has('actor2d-studio'), false)
    assert.equal(ids.has('actor2d-player'), false)
    for (const item of items) {
      assert.ok(isDiscoverRemixExampleId(item.exampleId), item.exampleId)
      assert.ok(!item.example.heavy)
      assert.doesNotMatch(item.exampleId, /^(webgl-|actor2d-)/)
      const seed = homeRemixSeedPrompt(item, 'zh-CN')
      assert.equal(seed, item.example.prompt)
      assert.equal(homeRemixSeedPrompt(item, 'en'), item.example.promptEn)
      if (hasRemixLayoutPreview(item)) {
        assert.doesNotMatch(
          homeRemixUserPrompt(item, 'zh-CN'),
          /localStorage|read_platform_example|set_meta/,
        )
        assert.notEqual(homeRemixUserPrompt(item, 'zh-CN'), item.example.prompt)
        continue
      }
      assert.equal(item.preview, undefined)
      assert.equal(homeRemixUserPrompt(item, 'zh-CN'), item.example.prompt)
      assert.equal(homeRemixUserPrompt(item, 'zh-CN'), homeRemixIdeaGoal(item, 'zh-CN'))
      assert.equal(homeRemixSeedPrompt(item, 'zh-CN'), homeRemixIdeaGoal(item, 'zh-CN'))
      assert.doesNotMatch(
        homeRemixUserPrompt(item, 'zh-CN'),
        /read_platform_example|set_meta/,
      )
    }
    assert.equal(remixPreviewShape('ledger'), 'tall')
    assert.equal(remixPreviewShape('tiles'), 'square')
    const xiangqi = items.find((row) => row.exampleId === 'xiangqi-drill')
    assert.equal(hasRemixLayoutPreview(xiangqi!), false)
  })

  it('empty home is one remix gallery plus scope chrome; templates stay on Discover', () => {
    const home = readInUseHomeViewSource()
    const gallery = read('../../components/HomeRemixGallery.tsx')
    const preview = read('../../components/HomeRemixPreview.tsx')
    const swipe = read('../../app/HostSwipePage.tsx')
    const css = read('../../styles/home-remix.css')
    const homeCss = read('../../styles/in-use-home.css')
    const tips = read('../home/homeInfoTips.ts')
    const zh = read('../i18n/locales/zh-CN/chrome.ts')
    assert.doesNotMatch(home, /guestEmpty/)
    // Gallery is chosen by the host supplying onRemix, never by aiReady / login.
    assert.match(
      home,
      /pocketEmpty && onRemix[\s\S]*<HomeRemixGallery onDiscover=\{onDiscover\} onSame=\{onRemix\}/,
    )
    assert.doesNotMatch(
      home,
      /<HomeRemixGallery[^>]*onCreate=\{onCreate\}/,
    )
    assert.doesNotMatch(home, /aiReady|hasCreateWriter/)
    assert.match(home, /HomeRemixGallery/)
    assert.doesNotMatch(home, /onCreateFromPrompt/)
    assert.match(home, /const pocketEmpty = cells\.length === 0/)
    assert.match(home, /PocketEmptyState/)
    assert.match(home, /home-empty-scope-chrome/)
    assert.match(gallery, /chrome\.empty\.home\.discover/)
    assert.match(home, /HomePagerChrome/)
    assert.doesNotMatch(home, /apps\.length === 0 && !draft/)
    assert.match(gallery, /homeRemixSeedPrompt\(item, locale\)/)
    assert.match(gallery, /homeRemixCardTitle\(item, locale\)/)
    assert.match(gallery, /homeRemixUserPrompt\(item, locale\)/)
    assert.match(gallery, /name:\s*homeRemixCardTitle\(item, locale\)/)
    assert.match(gallery, /listHomeRemixItems/)
    assert.match(gallery, /hasRemixLayoutPreview\(item\)/)
    assert.match(gallery, /home-remix-card--idea/)
    assert.match(gallery, /layout \? \(/)
    assert.match(gallery, /hasRemixLayoutPreview\(item\) \? item\.preview/)
    assert.doesNotMatch(home, /listDiscoverRemixItems|generateDiscoverIdeaBatch/)
    assert.doesNotMatch(gallery, /item\.example\.prompt/)
    assert.doesNotMatch(preview, /<img\b/)
    assert.doesNotMatch(preview, /cat-games|cat-tools|data-preview=\{kind\}/)
    assert.match(preview, /data-preview="ledger"/)
    assert.match(preview, /data-preview="list"/)
    assert.match(preview, /remix-shot-checks/)
    assert.match(css, /--remix-list:/)
    assert.match(css, /\.remix-shot--list\s*\{/)
    assert.doesNotMatch(css, /traffic-light|phone-frame|notch|url-pill/)
    assert.match(
      homeCss,
      /\.in-use-home--launcher \.home-remix\s*\{[^}]*flex:\s*0 1 auto[^}]*margin-top:\s*auto/s,
    )
    assert.doesNotMatch(
      homeCss,
      /\.in-use-home--launcher \.home-remix\s*\{[^}]*margin-block:\s*auto/s,
    )
    assert.match(homeCss, /\.home-empty-scope-chrome\s*\{[^}]*height:\s*auto/s)
    assert.match(home, /home-empty-scope-chrome/)
    assert.match(tips, /chrome\.home\.info\.tip\.scope/)
    assert.match(zh, /可在「发现」点「做同款」/)
    assert.match(zh, /chrome\.empty\.home\.remixTitle['"]:\s*'从示例开始'/)
    assert.doesNotMatch(zh, /底栏可切换「我的设备」与「互联」/)
    // Empty home is a starter gallery: short title, no hero dual CTAs, one-line prompts.
    assert.match(gallery, /chrome\.empty\.home\.remixTitle/)
    assert.doesNotMatch(gallery, /chrome\.empty\.home\.body/)
    assert.doesNotMatch(gallery, /chrome\.empty\.home\.make/)
    assert.doesNotMatch(gallery, /variant=["']primary["']/)
    assert.doesNotMatch(gallery, /home-remix-actions/)
    // 去发现 sits in the gallery header: the foot was covered by the dock.
    assert.match(gallery, /home-remix-lead[\s\S]*home-remix-more/)
    assert.doesNotMatch(gallery, /home-remix-foot/)
    assert.match(gallery, /home-remix-more-discover/)
    assert.match(gallery, /chrome\.empty\.home\.discover/)
    assert.match(css, /\.home-remix:not\(\.home-remix--embed\) \.home-remix-prompt[\s\S]*line-clamp:\s*1/)
    assert.doesNotMatch(css, /\.home-remix-foot\s*\{/)
    assert.match(css, /\.home-remix-more\s*\{/)
    assert.doesNotMatch(css, /\.home-remix-actions\s*\{/)
    assert.match(swipe, /opts\?\.replayId/)
    assert.match(swipe, /loadPromoReplayFixture/)
    assert.match(swipe, /productRemixFixture/)
    assert.match(swipe, /setRemixError/)
    assert.doesNotMatch(swipe, /guestEmpty/)
    assert.match(swipe, /view === 'discover'[\s\S]*onCreateFromPrompt/)
    assert.doesNotMatch(
      swipe,
      /InUseHomeView[\s\S]*onCreateFromPrompt[\s\S]*onDiscover/,
    )
    const launcher = read('../../app/useStudioLauncher.ts')
    assert.match(
      launcher,
      /const requestedName = opts\?\.name\?\.trim\(\)\s+const created = createEmptyApp\(requestedName \|\| t\('library\.apps\.defaultName'\)\)/,
    )
    const router = read('../../app/AppRouter.tsx')
    assert.match(router, /autoSubmit=\{entry\.autoSubmit\}/)
    assert.match(router, /initialDraft=\{entry\.autoSubmit \? '' : entry\.seedDraft\}/)
  })

  it('Discover pins import actions above the catalog waterfall', () => {
    const discover = read('../../views/DiscoverView.tsx')
    const gallery = read('../../components/HomeRemixGallery.tsx')
    const remixCss = read('../../styles/home-remix.css')
    const libraryCss = readLibraryCss()
    const discoverCss = read('../../styles/discover.css')
    const embedCss = read('../../styles/home-remix-embed.css')
    assert.match(discover, /HomeRemixGallery/)
    assert.match(discover, /embed/)
    assert.match(discover, /onCreateFromPrompt/)
    assert.match(discover, /isOfficialBuiltinShelfEnabled/)
    assert.match(
      discover,
      /discover-pin[\s\S]*library\.menu\.nearby[\s\S]*library\.menu\.importFile[\s\S]*library\.menu\.importClipboard[\s\S]*HomeRemixGallery embed onSame=\{onCreateFromPrompt\}/,
    )
    assert.match(
      discover,
      /isOfficialBuiltinShelfEnabled\(\)[\s\S]*library\.shelf\.builtinApps/,
    )
    assert.doesNotMatch(discover, /geekLocalToolsEnabled/)
    assert.doesNotMatch(discover, /onOpenLibrary/)
    assert.doesNotMatch(discover, /settings\.nav\.keyboard/)
    assert.doesNotMatch(discover, /settings\.nav\.speech/)
    assert.doesNotMatch(discover, /settings\.page\.ai\.ondevice/)
    assert.doesNotMatch(discover, /settings\.nav\.gateway/)
    assert.doesNotMatch(discover, /library\.apps\.action\.packApk/)
    assert.doesNotMatch(discover, /chrome\.tab\.browse|discover-segment|浏览\/导入/)
    assert.match(gallery, /embed \? null/)
    assert.doesNotMatch(
      gallery,
      /embed \|\| \(!onCreate && !onDiscover\) \? null/,
    )
    assert.match(gallery, /listDiscoverFeedItems/)
    assert.match(gallery, /generateDiscoverIdeaBatch/)
    assert.match(gallery, /hasApiKey/)
    assert.doesNotMatch(gallery, /IntersectionObserver|cooldownRef|useEffect|void appendMore\(/)
    assert.match(gallery, /disabled=\{busy\} onClick=\{appendMore\}/)
    assert.match(gallery, /chrome\.empty\.home\.generateMore/)
    assert.match(gallery, /loadingRef\.current = true[\s\S]*finally [\s\S]*loadingRef\.current = false/)
    assert.doesNotMatch(gallery, /feedLenRef/)
    assert.doesNotMatch(gallery, /feed\.length > feedLenRef/)
    assert.doesNotMatch(gallery, /requestAnimationFrame/)
    assert.doesNotMatch(gallery, /from '\.\.\/lib\/cloud\/serviceProfile/)
    assert.doesNotMatch(gallery, /armedRef/)
    assert.doesNotMatch(gallery, /shuffleDiscoverRemixItems/)
    assert.doesNotMatch(gallery, /canRequestDiscoverIdeaBatch/)
    assert.match(gallery, /home-remix-sentinel/)
    assert.match(gallery, /chrome\.createGuide\.picker\.ideaLoading/)
    assert.doesNotMatch(gallery, /正在用模型|token|LLM/)
    assert.match(
      discoverCss,
      /\.discover-pin\s*\{[^}]*position:\s*sticky[^}]*top:\s*0/s,
    )
    assert.match(embedCss, /\.home-remix--embed\s*\{[^}]*flex:\s*0 0 auto/s)
    assert.match(embedCss, /\.home-remix--embed\s*\{[^}]*overflow:\s*visible/s)
    // Two equal-height columns: appending cards must not reflow existing ones.
    assert.match(
      embedCss,
      /\.home-remix--embed \.home-remix-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s,
    )
    assert.doesNotMatch(embedCss, /columns:\s*2/)
    assert.match(gallery, /home-remix-embed\.css/)
    assert.match(remixCss, /data-shape='tall'\]\s*\{[^}]*aspect-ratio:\s*4\s*\/\s*5/s)
    assert.match(remixCss, /data-shape='square'\]\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*1/s)
    assert.match(remixCss, /\.home-remix-card--idea\s*\{[^}]*grid-template-rows:\s*auto 1fr auto/s)
    assert.doesNotMatch(remixCss, /\.home-remix-card--idea[^{]*aspect-ratio/)
    const src = read('./homeRemix.ts')
    assert.doesNotMatch(src, /cat-games|previewKindForCategory|clipCardLine/)
    const idea = generatedFeedItem({
      id: 'idea-1-0',
      title: '残局速记',
      goal: '本地象棋残局，点选走子，可悔棋重开。',
      category: 'games',
    })
    assert.equal(hasRemixLayoutPreview(idea), false)
    assert.equal(homeRemixUserPrompt(idea, 'zh-CN'), idea.goal)
    assert.equal(homeRemixIdeaGoal(idea, 'zh-CN'), idea.goal)
    assert.equal(
      homeRemixSeedPrompt(idea, 'zh-CN'),
      `请做一个轻量本地应用：${idea.goal}。`,
    )
  })
})
