import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  LIVE_LINE_MARQUEE_MIN_SEC,
  LIVE_LINE_MARQUEE_PX_PER_SEC,
  LIVE_WAIT_STALL_MS,
  LIVE_WAIT_TIP_MS,
  PROCESS_WAIT_TIP_KEYS,
  isLiveLineReplace,
  LIVE_THINKING_MSG_ID,
  liveLineMarqueeDurationSec,
  liveLineNeedsMarquee,
  isGenericProcessWaitLine,
  processDisplayedLiveText,
  processLiveActivityKey,
  processLiveThinkingMessage,
  processRunningLeadVisible,
  processRunningLiveText,
  processStalledRunningLiveText,
  processWaitFillerActive,
  processWaitLeadLabel,
  processWaitLeadVisible,
} from './processLiveLine.ts'
import { HUD_PLAIN_FORBIDDEN_RE } from '../../lib/studioHudPlain.ts'
import { CATALOGS } from '../../lib/i18n/catalog.ts'
import { t, setLocaleForTests } from '../../lib/i18n/runtime.ts'

describe('processLiveLine', () => {
  it('treats a streaming prefix as the same line', () => {
    assert.equal(isLiveLineReplace('正在写', '正在写 index'), false)
    assert.equal(isLiveLineReplace('正在写 index', '正在写 index.html'), false)
    assert.equal(isLiveLineReplace('先想', '先想'), false)
  })

  it('rolls when the latest line is a different sentence', () => {
    assert.equal(isLiveLineReplace('先想一步', '合计已写好'), true)
    assert.equal(isLiveLineReplace('正在写', '先想一步'), true)
  })

  it('does not roll empty to the first line', () => {
    assert.equal(isLiveLineReplace('', '先想'), false)
    assert.equal(isLiveLineReplace('先想', ''), false)
  })

  it('marquees only when the line overflows the clip', () => {
    assert.equal(liveLineNeedsMarquee(120, 100), true)
    assert.equal(liveLineNeedsMarquee(100, 100), false)
    assert.equal(liveLineNeedsMarquee(101, 100), false)
    assert.equal(liveLineNeedsMarquee(102, 100), true)
    assert.equal(liveLineNeedsMarquee(102, 100, true), true)
    assert.equal(liveLineNeedsMarquee(100, 100, true), false)
  })

  it('keeps pending dots after live text without overflow changing clip width', () => {
    const css = readStudioCss()
    const liveStart = css.indexOf('.studio-im-live {')
    const liveEnd = css.indexOf('}', liveStart)
    assert.ok(liveStart >= 0 && liveEnd > liveStart)
    const live = css.slice(liveStart, liveEnd + 1)
    assert.doesNotMatch(live, /width:\s*max-content/)
    assert.doesNotMatch(css, /\.studio-im-live\.is-overflow \.studio-im-live-clip/)
    const start = css.indexOf('.studio-im-live-clip {')
    const end = css.indexOf('}', start)
    assert.ok(start >= 0 && end > start)
    const block = css.slice(start, end + 1)
    assert.match(block, /flex:\s*0 1 auto/)
    assert.match(block, /width:\s*max-content/)
    assert.match(block, /min-width:\s*0/)
    assert.doesNotMatch(block, /flex:\s*1 1 0/)
    assert.doesNotMatch(block, /width:\s*auto/)
    const liveSrc = readFileSync(
      new URL('./StudioImProcessLive.tsx', import.meta.url),
      'utf8',
    )
    assert.match(liveSrc, /overflowRef\.current !== nextOverflow/)
    assert.match(liveSrc, /marqueeSecRef\.current !== nextSec/)
    assert.match(liveSrc, /ro\.observe\(measure\)/)
    assert.match(liveSrc, /if \(mark\) ro\.observe\(mark\)/)
    assert.doesNotMatch(liveSrc, /ro\.observe\(live\)/)
    assert.match(liveSrc, /gap \* \(tip \? 2 : 1\)/)
  })

  it('prefers the in-flight stream over the last committed line', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      processRunningLiveText('先看看工作区', '思考中…', '', '思考中…'),
      '先看看工作区',
    )
    assert.equal(
      processRunningLiveText('先看看工作区', '空应用，开始制作'),
      '空应用，开始制作',
    )
    assert.equal(processRunningLiveText('合计已写好', '  '), '合计已写好')
    assert.equal(processRunningLiveText('  ', '先想一步'), '先想一步')
    assert.equal(processRunningLiveText('', '  正在写 index  '), '正在写 index')
    assert.equal(
      processRunningLiveText('', '第一段\n\n正在写 index.html'),
      '正在写 index.html',
    )
    assert.equal(processRunningLiveText('', ''), '')
    assert.equal(processRunningLiveText('', undefined), '')
  })

  it('keeps streamed reasoning off the one-line bar', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      processRunningLiveText(
        '正在写 index.html',
        'The user asked for a counter. UI locale is en, so…',
        'thinking',
      ),
      '正在写 index.html',
    )
    assert.equal(
      processRunningLiveText('', 'The user asked for a counter…', 'thinking'),
      '',
    )
    assert.equal(
      processRunningLiveText('已写入', '空应用，开始制作计数器。', 'text'),
      '空应用，开始制作计数器。',
    )
    assert.equal(
      processRunningLiveText(
        '已写入',
        "I'll check the workspace first, then draft the plan.",
        'text',
      ),
      '已写入',
    )
  })

  it('only synthesizes a thinking bubble from streamed reasoning', () => {
    assert.equal(processLiveThinkingMessage('', '思考中…'), null)
    assert.equal(processLiveThinkingMessage('text', '先写正文'), null)
    assert.equal(processLiveThinkingMessage('thinking', '   '), null)
    const row = processLiveThinkingMessage(
      'thinking',
      '先改样式\n再写入口',
    )
    assert.ok(row)
    assert.equal(row.id, LIVE_THINKING_MSG_ID)
    assert.equal(row.kind, 'thinking')
    assert.equal(row.content, '先改样式\n再写入口')
  })

  it('holds wait copy until the live line has been silent', () => {
    assert.equal(LIVE_WAIT_STALL_MS, 3000)
    assert.equal(
      processLiveActivityKey('正在改界面…', '思考中…', '', '思考中…'),
      processLiveActivityKey('正在改界面…', '', '', '思考中…'),
    )
    assert.notEqual(
      processLiveActivityKey('正在改界面…', '空应用', 'text', '思考中…'),
      processLiveActivityKey('正在改界面…', '', '', '思考中…'),
    )
    assert.equal(
      processStalledRunningLiveText({
        lastLine: '正在改界面…',
        liveLine: '',
        waitText: '思考中…',
        stalled: false,
      }),
      '正在改界面…',
    )
    assert.equal(
      processStalledRunningLiveText({
        lastLine: '',
        liveLine: '',
        waitText: '思考中…',
        stalled: false,
      }),
      '',
    )
    assert.equal(isGenericProcessWaitLine('', '思考中…'), true)
    assert.equal(isGenericProcessWaitLine('正在想…', '思考中…'), true)
    assert.equal(isGenericProcessWaitLine('Getting an idea…', 'Thinking…'), true)
    assert.equal(isGenericProcessWaitLine('思考中…', '思考中…'), true)
    assert.equal(
      isGenericProcessWaitLine('正在写入 index.html', '思考中…'),
      false,
    )
    assert.equal(processRunningLeadVisible('思考中…', '思考中…'), false)
    assert.equal(processRunningLeadVisible('正在想…', '思考中…'), false)
    assert.equal(
      processRunningLeadVisible('正在写入 index.html', '思考中…'),
      true,
    )
    assert.equal(
      processStalledRunningLiveText({
        lastLine: '正在改界面…',
        liveLine: '',
        waitText: '思考中…',
        stalled: true,
      }),
      '思考中…',
    )
  })

  it('fills empty wait bars with a tip and keeps real activity', () => {
    assert.equal(LIVE_WAIT_TIP_MS, 8000)
    assert.equal(PROCESS_WAIT_TIP_KEYS.length, 12)
    assert.equal(
      PROCESS_WAIT_TIP_KEYS.some((key) => key.includes('changes')),
      false,
    )
    assert.equal(processWaitFillerActive('', '思考中…'), true)
    assert.equal(processWaitFillerActive('思考中…', '思考中…'), true)
    assert.equal(processWaitFillerActive('正在想…', '思考中…'), true)
    assert.equal(
      processWaitFillerActive('正在写入 index.html', '思考中…'),
      false,
    )
    assert.equal(
      processDisplayedLiveText('', '思考中…', '多数应用会改上几轮再定稿。'),
      '多数应用会改上几轮再定稿。',
    )
    assert.equal(
      processDisplayedLiveText(
        '思考中…',
        '思考中…',
        '多数应用会改上几轮再定稿。',
      ),
      '多数应用会改上几轮再定稿。',
    )
    assert.equal(
      processDisplayedLiveText(
        '正在写入 index.html',
        '思考中…',
        '多数应用会改上几轮再定稿。',
      ),
      '正在写入 index.html',
    )
    assert.equal(processDisplayedLiveText('', '思考中…', '  '), '思考中…')
    assert.equal(processWaitLeadVisible('', '思考中…', false), false)
    assert.equal(processWaitLeadVisible('思考中…', '思考中…', false), false)
    assert.equal(
      processWaitLeadVisible('正在写入 index.html', '思考中…', false),
      false,
    )
    assert.equal(
      processWaitLeadVisible('正在写入 index.html', '思考中…', true),
      true,
    )
    assert.equal(processWaitLeadLabel('', '思考中…', '进行中'), '思考中…')
    assert.equal(
      processWaitLeadLabel('正在写入 index.html', '思考中…', '进行中'),
      '进行中',
    )
  })

  it('wait tip copy exists in both locales and stays non-technical', () => {
    const oral =
      /没能完成|这次没做成|没做成|没(?!完成)[\u4e00-\u9fff]{1,2}成|没想出|没想出来|没读到|没写上|没发出|没装上|没送出|没清掉|没能|没听清|没认出|没准备成功|没下载成功|做好了|做好的|做好后|做好再|做成了|还没做完|未做完|接着做|没做完|做成哪种|做不出来|装不上|没保存上|第一次做成|做一页|随造|这次没|这次修改|这次申请|这次生成|这次制作|这次要带|这次分享|这次操作|这次调用|这次大约|这次投屏|这次上传|这次传输|这次打开|这次开机|这次扫到/
    const jargon = /commit|git|write_file|edit_file|已经改了|already has/i
    const lecture =
      /慢慢来|这很常见|不必这一轮|歇一下|就好|稍等就会|越具体|That's normal|No rush|take your time|doesn't have to|when you're ready/i
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocaleForTests(locale)
      for (const key of PROCESS_WAIT_TIP_KEYS) {
        const text = t(key)
        assert.ok(text.length > 0, `${locale} ${key}`)
        assert.equal(
          HUD_PLAIN_FORBIDDEN_RE.test(text),
          false,
          `${locale} ${key}: ${text}`,
        )
        assert.equal(oral.test(text), false, `${locale} ${key}: ${text}`)
        assert.equal(jargon.test(text), false, `${locale} ${key}: ${text}`)
        assert.equal(lecture.test(text), false, `${locale} ${key}: ${text}`)
      }
    }
    setLocaleForTests('zh-CN')
    assert.equal(t('studio.hud.wait.tipLabel'), '提示')
    setLocaleForTests('en')
    assert.equal(t('studio.hud.wait.tipLabel'), 'Tip')
    setLocaleForTests('zh-CN')
    assert.match(t('studio.hud.wait.tip.iterate'), /改上几轮/)
    assert.match(t('studio.hud.wait.tip.iterateOk'), /先出一版/)
    assert.match(t('studio.hud.wait.tip.iterateCloser'), /接近/)
    assert.match(t('studio.hud.wait.tip.iterateDraft'), /能用的一版/)
    assert.match(t('studio.hud.wait.tip.iterateRest'), /分几轮/)
    assert.match(t('studio.hud.wait.tip.specific'), /哪一页/)
    assert.equal(
      'studio.hud.wait.tip.changes' in CATALOGS['zh-CN'],
      false,
    )
    assert.equal(
      'studio.hud.wait.tip.changesOne' in CATALOGS['zh-CN'],
      false,
    )
    assert.equal('studio.hud.wait.tip.changes' in CATALOGS.en, false)
    assert.equal('studio.hud.wait.tip.changesOne' in CATALOGS.en, false)
    assert.match(t('studio.hud.wait.tip.plan'), /计划/)
    assert.match(t('studio.hud.wait.tip.preview'), /预览页/)
    assert.match(t('studio.hud.wait.tip.scope'), /用途/)
    assert.match(t('studio.hud.wait.tip.scope'), /能力/)
    assert.match(t('studio.hud.wait.tip.scope'), /联动/)
    assert.match(t('studio.hud.wait.tip.scope'), /偏好/)
    for (const key of PROCESS_WAIT_TIP_KEYS) {
      assert.equal(t(key).includes('提示'), false, key)
    }
    setLocaleForTests('en')
    assert.match(t('studio.hud.wait.tip.iterate'), /few passes/)
    assert.match(t('studio.hud.wait.tip.iterateCloser'), /closer/)
    assert.match(t('studio.hud.wait.tip.iterateRest'), /split changes/)
    assert.match(t('studio.hud.wait.tip.preview'), /Test page/)
    assert.match(t('studio.hud.wait.tip.scope'), /Purpose/)
    for (const key of PROCESS_WAIT_TIP_KEYS) {
      assert.equal(/^Tip\b/.test(t(key)), false, key)
    }
    setLocaleForTests('zh-CN')
  })

  it('keeps marquee duration at a floor and scales with width', () => {
    assert.equal(liveLineMarqueeDurationSec(80), LIVE_LINE_MARQUEE_MIN_SEC)
    assert.equal(
      liveLineMarqueeDurationSec(400),
      400 / LIVE_LINE_MARQUEE_PX_PER_SEC,
    )
    assert.equal(liveLineMarqueeDurationSec(400, 0), 400 / LIVE_LINE_MARQUEE_PX_PER_SEC)
  })
})
