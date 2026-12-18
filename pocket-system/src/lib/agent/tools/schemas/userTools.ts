
export const USER_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'ask_user',
      description:
        '向用户提问。问题会显示在创作页。有 options 则暂停等用户选（换主路径、要不要接线）。没有 options 仍显示问题并暂停，等用户自由回答。purpose 可省略。purpose=plan 不暂停但仍显示，assumption 可省略（用问题本身）。开工或改应用请带 then（与 options 等长；点选项或输入与选项原文相同的文字都会发出动作）。提议对话/听写/朗读时传 options + rows（最多 3 行，只写对人有什么好处）。question/options/rows 必须生活化。',
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description:
              '给非技术用户的一句话问题，如「列表要显示客户名称还是公司简称？」',
          },
          rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: {
                  type: 'string',
                  description: '短名，如「自动整理」「按住说话」',
                },
                detail: {
                  type: 'string',
                  description: '对人有什么好处，如「写完收成一条」',
                },
              },
              required: ['label', 'detail'],
              additionalProperties: false,
            },
            description:
              '可选确认表，最多 3 行。只写生活化结果，禁止模型/接口/授权等说法。没有值得加的项不要传空表。',
          },
          options: {
            type: 'array',
            items: { type: 'string' },
            description: '有选项则暂停等用户选；没有选项仍显示问题并暂停',
          },
          then: {
            type: 'array',
            items: { type: 'string' },
            description:
              '可选。与 options 等长。用户点该选项、或输入与该选项原文相同的文字时，宿主发出动作 id（如 studio.app.make）。其它自由文本不发出动作。',
          },
          purpose: {
            type: 'string',
            enum: ['feedback', 'choice', 'plan'],
            description:
              '可省略。choice / 未写 purpose 会暂停并显示。plan 不暂停但仍显示。',
          },
          assumption: {
            type: 'string',
            description:
              'purpose=plan 时未答按什么继续；省略则用问题本身。',
          },
        },
        required: ['question'],
        additionalProperties: false,
      },
    },
  },
]
