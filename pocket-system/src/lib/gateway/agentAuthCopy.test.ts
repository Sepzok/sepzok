import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { errorsEn } from '../i18n/locales/en/errors.ts'
import { errorsZh } from '../i18n/locales/zh-CN/errors.ts'
import { AGENT_SYSTEM_PROMPT } from '../systemPrompt.ts'

describe('Agent auth settings path copy', () => {
  it('agentNoCapabilities uses 本机互联 / Agent 授权', () => {
    const zh = errorsZh['errors.gateway.agentNoCapabilities']
    assert.match(zh, /本机服务/)
    assert.match(zh, /Agent 授权/)
    assert.doesNotMatch(zh, /execute_kw/)
    assert.doesNotMatch(zh, /本机网关/)
    assert.doesNotMatch(zh, /Agent 权限/)

    const en = errorsEn['errors.gateway.agentNoCapabilities']
    assert.match(en, /Local services/)
    assert.match(en, /Agent permissions/)
    assert.doesNotMatch(en, /execute_kw/)
    assert.doesNotMatch(en, /Local gateway/i)
    assert.doesNotMatch(en, /Agent grants/i)
  })

  it('systemPrompt guides to 设置 → 本机互联', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /设置 → 本机互联/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /execute_kw/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /设置 → 高级 → 本机互联/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /本机网关/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /Agent 权限/)
  })
})
