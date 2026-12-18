
export const IDEA_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'suggest_idea',
      description:
        '想一条可立刻动手做的想法，并在对话贴想法卡。用户说帮我想一个/再想一个/出个点子，或补充题材语气时调用。不要只口头说想法。贴卡后不要在对话里再抄一遍标题和简介。',
      parameters: {
        type: 'object',
        properties: {
          note: {
            type: 'string',
            description: '用户补充的题材或语气，如轻松一点、记花销',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'update_idea',
      description:
        '就地更新当前想法卡（标题+目标）。用户还在改想法、尚未说要做时调用。不要另出一张卡，不要写文件。',
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: '更新后的短标题',
          },
          goal: {
            type: 'string',
            description: '更新后的一句话目标',
          },
        },
        required: ['title', 'goal'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'adopt_idea',
      description:
        '用户口头明确要做当前想法时调用。空应用仍须等用户发出要做的需求后才能写文件；不能代替发出需求。宿主已进入执行时不必再调。',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
]
