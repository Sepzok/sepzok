import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const legalRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public/legal/zh-CN')

describe('zh-CN user agreement and refund policy copy', () => {
  const agreement = readFileSync(join(legalRoot, 'user-agreement.html'), 'utf8')
  const refund = readFileSync(join(legalRoot, 'refund-policy.html'), 'utf8')

  it('user agreement: fourteen chapter headings and key compliance copy', () => {
    const chapterSnippets = [
      '定义与协议范围',
      '账号',
      '服务内容',
      '官方 AI 与生成内容',
      '您的轻应用与内容',
      '内容安全、举报与处置',
      '付费服务与额度',
      '知识产权',
      '个人信息保护',
      '服务终止',
      '免责声明与责任限制',
      '协议变更',
      '通知、法律适用与争议解决',
      '联系与投诉',
    ]
    for (const title of chapterSnippets) {
      assert.match(agreement, new RegExp(title))
    }
    assert.match(agreement, /不自动续费/)
    assert.match(agreement, /12377/)
    assert.match(agreement, /\/legal\/zh-CN\/refund-policy\.html/)
    assert.doesNotMatch(agreement, /产品说明稿/)
    assert.match(agreement, /更新日期：2026年12月11日/)
  })

  it('refund policy: pinned domestic checkout copy, no trial or billing email', () => {
    assert.match(refund, /<h2>首月价<\/h2>/)
    assert.match(refund, /每个随造账号限用一次/)
    assert.match(refund, /随造账号绑定的手机号/)
    assert.match(refund, /支付渠道/)
    assert.match(refund, /常见为支付宝/)
    assert.match(refund, /订单号或扣款日期/)
    assert.doesNotMatch(refund, /试用/)
    assert.doesNotMatch(refund, /账单邮箱/)
    assert.doesNotMatch(refund, /产品说明稿/)
    assert.match(refund, /更新日期：2026年12月11日/)
  })
})