import { FINISH_NEXT_STEP_ASK_ZH } from './finishNextSteps.ts'

/** `finish` tool schema (kept out of schemas.ts for the line budget). */
export const FINISH_TOOL = {
  type: 'function' as const,
  function: {
    name: 'finish',
    description:
      `本轮收尾并停止循环。summary 写给非技术用户：做了什么/怎么用，勿堆工具名与路径。写过文件：功能项须完成或跳过并写 skipReason；todo/doing 不能 finish。空白起始页 / 空白世界仍不能 finish。预览由宿主在 check_preview 真通过后勾。讨论未写文件可直接调用。summary 只写结果，不要教用户点哪个按钮；要改直接再说。需要用户做选择时用 ask_user（带 options）。改过应用时默认填 next_steps（2–3 条，每条不超过 ${FINISH_NEXT_STEP_ASK_ZH} 个字，点一下原样发给你；纯问答可省略）。`,
    parameters: {
      type: 'object',
      properties: {
        summary: {
          type: 'string',
          description: '给用户的简短总结（改了什么，或问答结论；跟用户可见语言；非技术口语）',
        },
        next_steps: {
          type: 'array',
          items: { type: 'string' },
          description:
            `可选。最多 3 条，每条不超过 ${FINISH_NEXT_STEP_ASK_ZH} 个字；勿重复 summary、勿含工具名或路径；无自然后续就省略。`,
        },
      },
      required: ['summary'],
      additionalProperties: false,
    },
  },
}
