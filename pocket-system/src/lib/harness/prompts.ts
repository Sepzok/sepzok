import type { HarnessRule, HarnessSessionMessage } from './types'

export const HARNESS_EVOLVE_SYSTEM = `你是随造 Harness 规则蒸馏器。从对话增量中提炼**跨任务通用**的技能、偏好与约束。

只输出 JSON（不要 markdown 围栏），形状：
{"proposals":[{"action":"add"|"skip"|"merge","title":"...","body":"...","category":"skill"|"preference"|"constraint","mergeRuleId":"可选"}]}

规则：
- action=add：新通用规则；title 短中文；body 1–4 句可执行说明；必须带 category
- action=skip：增量无新通用教训（可用一条 skip）
- action=merge：强化已有规则时填 mergeRuleId（必须来自「已有规则」列表；仅同域 studio/ai-chat 或 shared 池内）；带 category
- category：skill 技能 / preference 偏好 / constraint 约束
- 禁止单次任务细节、具体文件名/业务数据、密钥
- 每批最多 5 条 proposals；宁缺毋滥
- 规则会带 audience（studio / ai-chat / shared）；勿把 Studio 编码习惯写进 ai-chat 专属规则`

export const HARNESS_GROOM_SYSTEM = `你是随造 Harness 规则梳理器。审阅整表：合并重复、收紧表述、去掉单次任务/密钥/不当条目，并补齐 category。

只输出 JSON（不要 markdown 围栏），形状：
{"proposals":[{"action":"update"|"merge"|"drop","id":"...","title":"...","body":"...","category":"skill"|"preference"|"constraint","mergeRuleId":"可选"}]}

规则：
- 只引用「当前规则」列表里的 id；未点名的规则原样保留
- update：改 title/body/category（须带 id）
- merge：把 id 并入 mergeRuleId，并删除 id；可带合并后的 title/body/category
- drop：仅当单次任务细节、密钥、与平台硬约束冲突、或已被 merge 吸收的重复
- 宁缺毋滥；不要为了分类而改写无问题的正文
- 停用规则也要审`

export function buildEvolveUserPrompt(options: {
  delta: HarnessSessionMessage[]
  existingRules: HarnessRule[]
}): string {
  const { delta, existingRules } = options
  const transcript = delta
    .map((m) => `[${m.role}] ${m.content.slice(0, 2000)}`)
    .join('\n')
  const rulesBlock =
    existingRules.length === 0
      ? '（无）'
      : existingRules
          .map(
            (r) =>
              `- id=${r.id} audience=${r.audience ?? '（推断）'} category=${r.category ?? '未分类'} enabled=${r.enabled} title=${JSON.stringify(r.title)} body=${JSON.stringify(r.body.slice(0, 400))}`,
          )
          .join('\n')
  return `## 已有规则
${rulesBlock}

## 待分析对话增量（仅此片段，勿重复分析更早内容）
${transcript || '（空）'}

请输出 proposals JSON。`
}

export function buildGroomUserPrompt(rules: HarnessRule[]): string {
  const block =
    rules.length === 0
      ? '（无）'
      : rules
          .map((r) => {
            const category = r.category ?? '未分类'
            const audience = r.audience ?? '（未标）'
            return `- id=${r.id} enabled=${r.enabled} audience=${audience} category=${category} title=${JSON.stringify(r.title)} body=${JSON.stringify(r.body)}`
          })
          .join('\n')
  return `## 当前规则
${block}

请输出 proposals JSON。只引用上列 id。`
}
