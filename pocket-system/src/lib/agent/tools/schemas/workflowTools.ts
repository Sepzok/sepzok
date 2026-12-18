
export const WORKFLOW_TOOLS = [
    {
    type: 'function' as const,
    function: {
      name: 'list_agent_workflows',
      description:
        '列出多步流程包 id（改应用预览门禁、立体游戏、按键输入法、布局坑等）。system 或本列表已点名的 id 直接 read_agent_workflow；不知道有哪些再 list。',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'read_agent_workflow',
      description:
        '读取流程包正文。id 来自 system 索引或 list_agent_workflows（如 app-mutate-preview-finish、heavy-webgl-skeleton、ime-keyboard-skeleton、host-capability-fit）。已点名的 id 直接本工具，勿先 list。',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'workflow id',
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'list_official_templates',
      description:
        '列出内置例子整包（Studio 参考，不含云架 / GitHub samples）。可按 kind/tier/domain 过滤。已点名 builtin templateId 时直接 read_official_template_file；否则先 list。短 API 仍用 read_platform_example。',
      parameters: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            description: 'app|home|skin|scene|domain（可省略）',
          },
          tier: {
            type: 'string',
            description: 'simple|standard|complex（可省略）',
          },
          domain: {
            type: 'string',
            description: '如 platform、tools、games（可省略）',
          },
          query: {
            type: 'string',
            description: '名称/描述关键词（可省略）',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'read_official_template_file',
      description:
        '读取内置例子包内单个文件（Studio 整包参考）。templateId 须是 builtin，如 demo-remind。云架 / pocket-samples 不在目录里，短 API 用 read_platform_example。',
      parameters: {
        type: 'object',
        properties: {
          templateId: {
            type: 'string',
            description: '官方模板 id',
          },
          path: {
            type: 'string',
            description: '包内路径，如 index.html、main.js、styles.css',
          },
        },
        required: ['templateId', 'path'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'search_harness_rules',
      description:
        '搜索本机 Harness 习得规则（Studio + 共用域；不含 AI 对话专属）。跨任务偏好/既往约定需要时先 search 再 read_harness_rule；勿假设规则已注入 system prompt。与平台硬约束冲突以平台为准。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '关键词或短语，匹配标题/正文',
          },
          limit: {
            type: 'integer',
            description: '最多返回条数，默认 5',
          },
        },
        required: ['query'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'read_harness_rule',
      description:
        '按 id 读取 Harness 规则全文（Studio + 共用域）。非本域、已停用或不存在时返回明确错误。',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: '规则 id（来自 search_harness_rules）',
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
    },
  },
]
