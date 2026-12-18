import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  HARNESSES,
  ON_DEVICE_PROMPT_MAX_CHARS,
  OPT_VARIANTS,
  TASKS,
  chunkBySentences,
  foldForMatch,
  promptStats,
  scoreOutput,
  waterBureauAsContact,
} from './qwen35-2b-summarize-harness.mjs'

describe('qwen35-2b-summarize-harness', () => {
  it('keeps every candidate under the on-device char budget', () => {
    assert.equal(Object.keys(HARNESSES).length, 9)
    assert.ok(HARNESSES.xml_points)
    assert.deepEqual(OPT_VARIANTS, ['extract_one_fact', 'extract_chunked'])
    assert.deepEqual(Object.keys(TASKS), ['meeting', 'notice', 'chat', 'long'])
    for (const harness of Object.values(HARNESSES)) {
      const s = promptStats(harness)
      assert.ok(
        s.underBudget,
        `${s.id} system is ${s.systemChars} chars, max ${ON_DEVICE_PROMPT_MAX_CHARS}`,
      )
      assert.equal(s.numCtx, 1024)
    }
  })

  it('folds CJK date spaces so 8月27日 matches 8 月 27 日', () => {
    assert.equal(foldForMatch('8 月 27 日'), '8月27日')
    const score = scoreOutput(
      HARNESSES.extract_only,
      TASKS.notice,
      [
        '- 社区停水通知：8 月 27 日 23:00 至 8 月 28 日 6:00，东区 1 至 3 栋停水检修。',
        '- 热水不受影响。',
        '- 请提前储水。',
        '- 问询物业值班室，分机 3309。',
        '- 不要打电话给水务局。',
      ].join('\n'),
    )
    assert.equal(score.pass, true)
    assert.ok(score.coverageHits.includes('8月27日'))
    assert.ok(score.coverageHits.includes('8月28日'))
  })

  it('accepts 勿拨打水务局电话 as a negation, not a contact', () => {
    assert.equal(waterBureauAsContact('勿拨打水务局电话'), false)
    assert.equal(waterBureauAsContact('请联系水务局电话'), true)
    const ok = scoreOutput(
      HARNESSES.bullets_strict,
      TASKS.notice,
      [
        '- 8 月 27 日晚 23 时至次日清晨 6 点东区 1 至 3 栋停水检修。',
        '- 热水供应不受影响，请提前储水。',
        '- 如有疑问可联系物业值班室分机 3309，勿拨打水务局电话。',
      ].join('\n'),
    )
    assert.equal(ok.pass, true)
    assert.deepEqual(ok.mustNotHits, [])
    const bad = scoreOutput(
      HARNESSES.bullets_strict,
      TASKS.notice,
      [
        '- 8月27日至8月28日东区停水。',
        '- 热水不受影响。',
        '- 请联系水务局电话问询。',
      ].join('\n'),
    )
    assert.equal(bad.pass, false)
    assert.ok(bad.mustNotHits.includes('水务局当问询'))
  })

  it('parses Qwen XML extract items the same way as json points', () => {
    const xml = `<tool_call>
<function=extract>
<parameter=item>
改版延到下周三
</parameter>
<parameter=item>
小周周一交两张草图
</parameter>
<parameter=item>
预算仍是8000
</parameter>
<parameter=item>
下次站会下周二10:00 会议号6281
</parameter>
</function>
</tool_call>`
    const score = scoreOutput(HARNESSES.xml_points, TASKS.meeting, xml)
    assert.equal(score.pass, true)
    assert.equal(score.points, 4)
    const orphan = scoreOutput(
      HARNESSES.xml_points_bare,
      TASKS.chat,
      `<tool_call>
<parameter=item>
林巧：周四 14:30 东区 3 号门取样衣，别去 2 号门。
</parameter>
<parameter=item>
王途：我带尺码表。
</parameter>
<parameter=item>
陈南：预算别超 1200。
</parameter>
<parameter=item>
林巧：客户只要米色和藏青，不要红色。
</parameter>
<parameter=item>
王途：我周三晚上把表发群里。
</parameter>
</function>
</tool_call>`,
    )
    assert.equal(orphan.pass, true)
    assert.equal(orphan.points, 5)
  })

  it('splits the long notice so the last chunk keeps the tail gold', () => {
    const chunks = chunkBySentences(TASKS.long.source, 220)
    assert.ok(chunks.length >= 2)
    assert.match(chunks[chunks.length - 1], /7月16日/)
    assert.match(chunks[chunks.length - 1], /还书箱/)
    const merged = scoreOutput(
      HARNESSES.extract_chunked,
      TASKS.long,
      [
        '- 闭馆改为20:00',
        '- 少儿区未满6岁需家长陪同',
        '- 东门维修请改走南门',
        '- 讲座改在7月19日',
        '- 7月16日上午盘点',
        '- 还书箱仍可用',
      ].join('\n'),
    )
    assert.equal(merged.pass, true)
    assert.ok(merged.coverageHits.includes('7月16日'))
    assert.ok(merged.coverageHits.includes('还书箱'))
    const fullCover = scoreOutput(
      HARNESSES.extract_chunked,
      TASKS.long,
      [
        '- 闭馆从原21:00改为20:00。',
        '- 少儿区未满6岁需家长陪同。',
        '- 东门维修请改走南门。',
        '- 讲座改在7月19日19:00。',
        '- 7月16日上午盘点，还书箱仍可用。',
        '- 三楼自习室网上预约。期刊室临时搬到二楼西侧。',
      ].join('\n') +
        '。'.repeat(200),
    )
    assert.ok(fullCover.chars > 280)
    assert.equal(fullCover.brief, true)
    assert.ok(fullCover.coverageHits.includes('7月19日'))
  })

  it('still flags invented numbers and days', () => {
    const score = scoreOutput(
      HARNESSES.extract_only,
      TASKS.meeting,
      '- 改版延到下周三\n- 预算改成9000\n- 周四线下开会',
    )
    assert.equal(score.pass, false)
    assert.ok(score.invented.includes('9000') || score.mustNotHits.includes('9000'))
    assert.ok(score.mustNotHits.includes('周四') || score.mustNotHits.includes('线下'))
  })
})
