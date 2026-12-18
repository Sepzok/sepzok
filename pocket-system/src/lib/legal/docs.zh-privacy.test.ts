import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const legalRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../public/legal')

describe('zh-CN privacy and lists (2026-12-15)', () => {
  const privacy = readFileSync(join(legalRoot, 'zh-CN/privacy-policy.html'), 'utf8')
  const sharing = readFileSync(join(legalRoot, 'zh-CN/third-party-sharing.html'), 'utf8')
  const list = readFileSync(join(legalRoot, 'zh-CN/personal-info-list.html'), 'utf8')
  const children = readFileSync(join(legalRoot, 'zh-CN/children-privacy.html'), 'utf8')
  const userAgreement = readFileSync(join(legalRoot, 'zh-CN/user-agreement.html'), 'utf8')

  it('privacy policy meta and banned maintainer copy', () => {
    assert.match(privacy, /更新日期：2026年12月15日/)
    for (const page of [privacy, sharing, list]) {
      assert.doesNotMatch(page, /产品说明稿/)
    }
  })

  it('privacy policy covers required chapter keywords', () => {
    assert.match(privacy, /个人信息处理者/)
    assert.match(privacy, /保存期限/)
    assert.match(privacy, /撤回同意/)
    assert.match(privacy, /共享诊断/)
    assert.match(privacy, /2\.9 应用在后台或静默状态时/)
    assert.match(privacy, /号码认证 SDK（含友盟组件）只在您发起登录时运行/)
    assert.match(list, /共享会话内容/)
    assert.doesNotMatch(privacy, /帮助提升体验/)
    assert.doesNotMatch(list, /帮助提升体验/)
    assert.doesNotMatch(userAgreement, /帮助提升体验/)
    assert.match(privacy, /15 个工作日/)
    assert.match(privacy, /未成年人/)
    assert.match(privacy, /14 周岁/)
    assert.match(privacy, /12377/)
    assert.match(privacy, /1\. 我们是谁/)
    assert.match(privacy, /2\. 我们如何收集和使用个人信息/)
    assert.match(privacy, /3\. 本地存储/)
    assert.match(privacy, /4\. 我们如何共享、转让、公开披露/)
    assert.match(privacy, /5\. 我们如何保存和保护/)
    assert.match(privacy, /6\. 您的权利/)
    assert.match(privacy, /7\. 未成年人与儿童个人信息/)
    assert.match(privacy, /8\. 个人信息出境/)
    assert.match(privacy, /9\. 自动化决策/)
    assert.match(privacy, /10\. 您访问我们的官网时/)
    assert.match(privacy, /11\. 政策更新/)
    assert.match(privacy, /12\. 联系与投诉/)
    assert.match(privacy, /安全与审计日志/)
    assert.match(privacy, /不少于 6 个月/)
    assert.match(privacy, /一般 180 天/)
    assert.match(privacy, /AI 安全护栏/)
    assert.match(list, /安全与审计日志/)
    assert.match(list, /180 天/)
    assert.match(sharing, /输入\/输出内容安全审核/)
  })

  it('children statement covers guardian consent and rights', () => {
    assert.match(children, /儿童隐私保护声明/)
    assert.match(children, /更新日期：2026年12月11日/)
    assert.match(children, /监护人单独同意/)
    assert.match(children, /不满 14 周岁/)
    assert.match(children, /不专门面向不满 14 周岁儿童/)
    assert.match(privacy, /不专门面向不满 14 周岁儿童/)
    assert.match(userAgreement, /不专门面向不满 14 周岁儿童/)
    assert.match(children, /contact@sepzok\.com/)
    assert.match(children, /12377/)
    assert.match(children, /儿童隐私保护声明/)
    assert.match(privacy, /\/legal\/zh-CN\/children-privacy\.html/)
  })

  it('personal-info list permissions match China shipping', () => {
    assert.match(list, /CAMERA/)
    assert.match(list, /POST_NOTIFICATIONS/)
    assert.doesNotMatch(list, /RECORD_AUDIO/)
  })

  it('third-party list names domestic processors and omits ad SDKs', () => {
    assert.match(sharing, /阿里云/)
    assert.match(sharing, /腾讯云/)
    assert.doesNotMatch(sharing, /微信支付|财付通/)
    assert.match(sharing, /支付宝/)
    for (const page of [privacy, sharing, list]) {
      assert.doesNotMatch(page, /穿山甲|csjplatform|巨量引擎|看视频领额度/)
    }
  })
})