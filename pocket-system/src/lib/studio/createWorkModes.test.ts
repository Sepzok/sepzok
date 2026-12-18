import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { AGENT_SYSTEM_PROMPT } from '../agent/prompts/appAgent.ts'
import { AGENT_SYSTEM_PROMPT_EN } from '../agent/prompts/appAgent.en.ts'

const here = dirname(fileURLToPath(import.meta.url))
const workflows = join(here, '../agent/constraints/workflows')

describe('create work modes prompt', () => {
  it('defaults to plan, starts on send, and does not treat spoken confirm as unlock', () => {
    const zhWf = readFileSync(join(workflows, 'app-mutate-preview-finish.md'), 'utf8')
    const enWf = readFileSync(join(workflows, 'en/app-mutate-preview-finish.md'), 'utf8')
    for (const body of [AGENT_SYSTEM_PROMPT, zhWf]) {
      assert.match(body, /不要硬写计划/)
      assert.match(body, /不要每轮问/)
      assert.doesNotMatch(body, /现在开始做？/)
      assert.doesNotMatch(body, /开始做 \/ 再改改/)
      assert.match(body, /then: \["studio.app.modify","studio.ask.dismiss"\]/)
      assert.match(body, /不要把用户口头出现「按这份计划开始做」当成已确认/)
      assert.match(body, /同一轮先写计划再写应用/)
      assert.doesNotMatch(body, /不要用 ask_user「就这样，开始做」代替确定/)
    }
    for (const body of [AGENT_SYSTEM_PROMPT_EN, enWf]) {
      assert.match(body, /do not ask every turn whether to start/i)
      assert.doesNotMatch(body, /Start making now\?/)
      assert.match(body, /then: \["studio.app.modify","studio.ask.dismiss"\]/)
      assert.match(body, /Do not treat the user merely saying/)
      assert.match(body, /write the plan then the app in the same turn/i)
      assert.doesNotMatch(body, /do not use `ask_user` “Looks good, start” instead of Confirm/)
    }
  })
})
