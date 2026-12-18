
export const DIRECTION_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'list_direction_nodes',
      description:
        '列出创作方向词目录的一层子节点。L0 为并列的「应用」与「游戏」（游戏不是应用的下层）。省略 parentId 列出 L0；再按 id 往下钻。想点子/推一批时用目录词作种子，禁止场合/感觉等六类零件。',
      parameters: {
        type: 'object',
        properties: {
          parentId: {
            type: 'string',
            description: '父节点 id；省略则列 L0（应用|游戏）',
          },
          tree: {
            type: 'string',
            enum: ['app', 'game'],
            description: '可选：只看应用树或游戏树',
          },
          limit: {
            type: 'integer',
            description: '最多返回条数，默认 80',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'expand_direction_node',
      description:
        '在某一方向词节点下展开更低一层。不传 labels 则列已有子节点；传 labels 则登记当次种子（L5+，不写入固定目录）。禁止回到六类感觉零件。',
      parameters: {
        type: 'object',
        properties: {
          parentId: {
            type: 'string',
            description: '要展开的节点 id（来自 list_direction_nodes）',
          },
          labels: {
            type: 'array',
            items: { type: 'string' },
            description: '可选：当次更低一层方向词（不进固定表）',
          },
          limit: {
            type: 'integer',
            description: '最多返回条数，默认 24',
          },
        },
        required: ['parentId'],
        additionalProperties: false,
      },
    },
  },
]
