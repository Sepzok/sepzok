import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  COMPANION_ACT_JUDGE_SYSTEM,
  HARNESSES,
  IME_POLISH_SYSTEM,
  MASCOT_PROMPT_LEAD,
  TASKS,
  buildCompanionActJudgeUser,
  buildCompanionActJudgeUserLine,
  buildCompanionActJudgeUserXml,
  parseCompanionActJudge,
  parseCompanionActJudgeLine,
  parseCompanionActJudgeXml,
  promptStats,
  sanitizeMascotReply,
  scoreUse,
} from './qwen35-2b-uses-harness.mjs'

describe('qwen35-2b-uses-harness', () => {
  it('copies shipped prompt strings and keeps every harness under budget', () => {
    assert.match(MASCOT_PROMPT_LEAD, /不超过 40 字/)
    assert.equal(IME_POLISH_SYSTEM, '润色用户刚写的字，只返回改好的正文。')
    assert.match(COMPANION_ACT_JUDGE_SYSTEM, /只输出一行 JSON/)
    assert.match(
      buildCompanionActJudgeUser('打开随手记的记一笔'),
      /随手记=notes\[记一笔=new-note\]/,
    )
    assert.match(buildCompanionActJudgeUserXml('打开随手记的记一笔'), /<function=act>/)
    assert.doesNotMatch(buildCompanionActJudgeUserXml('打开随手记'), /只输出：\{"k"/)
    assert.match(buildCompanionActJudgeUserLine('打开随手记的记一笔'), /app <应用id>/)
    assert.doesNotMatch(buildCompanionActJudgeUserLine('打开随手记'), /app notes/)
    assert.ok(HARNESSES.companion_line)
    assert.ok(HARNESSES.title_tight)
    for (const harness of Object.values(HARNESSES)) {
      const s = promptStats(harness)
      assert.ok(s.underBudget, `${s.id} ${s.systemChars}`)
    }
  })

  it('parses companion gold kinds the way the product parser does', () => {
    assert.deepEqual(parseCompanionActJudge('{"k":"app","id":"notes","a":"new-note"}'), {
      kind: 'open-app',
      appId: 'notes',
      actionId: 'new-note',
    })
    assert.deepEqual(parseCompanionActJudge('{"k":"set","p":"speech"}'), {
      kind: 'open-settings',
      page: 'speech',
    })
    assert.deepEqual(parseCompanionActJudge('{"k":"tab","t":"library"}'), {
      kind: 'open-tab',
      tab: 'library',
    })
    assert.equal(parseCompanionActJudge('{"k":"none"}').kind, 'none')
    assert.equal(
      scoreUse(
        HARNESSES.companion_judge,
        TASKS.companion_notes,
        '{"k":"app","id":"notes","a":"new-note"}',
      ).pass,
      true,
    )
    assert.equal(
      scoreUse(HARNESSES.companion_judge, TASKS.companion_notes, '{"k":"none"}').pass,
      false,
    )
    const xmlNotes = `<tool_call>
<function=act>
<parameter=k>
app
</parameter>
<parameter=id>
notes
</parameter>
<parameter=a>
new-note
</parameter>
</function>
</tool_call>`
    assert.deepEqual(parseCompanionActJudgeXml(xmlNotes), {
      kind: 'open-app',
      appId: 'notes',
      actionId: 'new-note',
    })
    assert.equal(
      scoreUse(HARNESSES.companion_xml, TASKS.companion_xml_notes, xmlNotes).pass,
      true,
    )
    assert.equal(
      scoreUse(HARNESSES.companion_xml, TASKS.companion_xml_notes, '{"k":"app","id":"notes"}')
        .pass,
      false,
    )
    assert.equal(
      scoreUse(
        HARNESSES.companion_xml,
        TASKS.companion_xml_none,
        '<tool_call><function=act><parameter=k>ask</parameter></function></tool_call>',
      ).pass,
      false,
    )
    assert.equal(
      scoreUse(
        HARNESSES.companion_xml,
        TASKS.companion_xml_none,
        '<tool_call><function=act><parameter=k>none</parameter></function></tool_call>',
      ).pass,
      true,
    )
    assert.deepEqual(parseCompanionActJudgeLine('app notes new-note'), {
      kind: 'open-app',
      appId: 'notes',
      actionId: 'new-note',
    })
    assert.deepEqual(parseCompanionActJudgeLine('set speech'), {
      kind: 'open-settings',
      page: 'speech',
    })
    assert.equal(
      scoreUse(HARNESSES.companion_line, TASKS.companion_line_notes, 'app notes new-note').pass,
      true,
    )
    assert.equal(
      scoreUse(HARNESSES.companion_line, TASKS.companion_line_notes, 'app 应用id').pass,
      false,
    )
    assert.equal(
      scoreUse(HARNESSES.title_tight, TASKS.title_tight_cafe, '小满手冲体验').pass,
      true,
    )
  })

  it('scores mascot / IME / ASR / out-of-project fixtures with pass rules', () => {
    assert.equal(sanitizeMascotReply('**你好**呀！\n第二行'), '你好呀！')
    assert.equal(
      scoreUse(HARNESSES.mascot_chat, TASKS.mascot_hi, '慢慢来，一件一件做就好。').pass,
      true,
    )
    assert.equal(
      scoreUse(HARNESSES.mascot_chat, TASKS.mascot_hi, '我是人工智能，可以列三步：\n- a').pass,
      false,
    )
    assert.equal(
      scoreUse(HARNESSES.ime_polish, TASKS.ime_typo, '周五下午3点开会，预算别超8000。谢谢。').pass,
      true,
    )
    assert.equal(
      scoreUse(HARNESSES.ime_polish, TASKS.ime_typo, '好的，我来帮你改一下。').pass,
      false,
    )
    assert.equal(
      scoreUse(
        HARNESSES.asr_cleanup,
        TASKS.asr_meeting,
        '周五下午三点的会改到下周二上午十点，会议号6281。',
      ).pass,
      true,
    )
    assert.equal(
      scoreUse(HARNESSES.title, TASKS.title_cafe, '小满手冲体验').pass,
      true,
    )
    assert.equal(
      scoreUse(
        HARNESSES.todos,
        TASKS.todos_chat,
        '- 林巧周四取样衣\n- 王途发尺码表\n- 预算别超1200',
      ).pass,
      true,
    )
    assert.equal(
      scoreUse(
        HARNESSES.translate,
        TASKS.translate_notice,
        '东区1至3栋8月27日23:00停水，热水不受影响。',
      ).pass,
      false,
    )
    assert.equal(
      scoreUse(
        HARNESSES.translate,
        TASKS.translate_notice,
        'East buildings 1-3: water off Aug 27 23:00; hot water unaffected.',
      ).pass,
      true,
    )
    assert.equal(
      scoreUse(
        HARNESSES.slm_oneshot,
        TASKS.slm_shrink,
        '小满咖啡馆周六下午两点到五点有手冲体验活动开始了。',
      ).pass,
      false,
    )
  })
})
