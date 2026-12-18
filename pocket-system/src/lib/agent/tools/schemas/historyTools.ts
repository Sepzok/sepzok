
export const HISTORY_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'search_app_history',
      description:
        '搜索当前正在改的这个应用的对话历史（当前对话 + 已归档会话）。窗口外或新开一轮时，摘要不够再查。只查本应用，不要用来读别的应用。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description:
              '关键词。省略则列出本应用会话，并给出当前对话最近几句用户要求。',
          },
          limit: {
            type: 'integer',
            description: '最多返回条数，默认 8',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'read_app_history',
      description:
        '按段读取当前应用某次对话全文。sessionId 省略或 live 表示当前对话；id 来自 search_app_history。不要整包通读。',
      parameters: {
        type: 'object',
        properties: {
          sessionId: {
            type: 'string',
            description: '会话 id（search_app_history 返回；省略=当前对话）',
          },
          offset: {
            type: 'integer',
            description: '从第几条消息开始，默认 0',
          },
          limit: {
            type: 'integer',
            description: '本段条数，默认 12',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'list_installed_apps',
      description:
        '列出本机已安装轻应用的元数据（id/name/description/icon 等 AppSummary）。不含源码与本地数据。参考其它应用前先 list，再 summarize_installed_app（须用户授权 summarize_code）。',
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
      name: 'summarize_installed_app',
      description:
        '经用户授权后，由宿主总结/脱敏另一应用的代码，返回结构化摘要（永不返回原文 files 或 storage）。需要：本机 AppAccessGrant(summarize_code) + Agent 的 sepzok-llm chat_completions。当前正在编辑的应用请直接 read_file。摘要标记为不可信第三方内容。',
      parameters: {
        type: 'object',
        properties: {
          targetAppId: {
            type: 'string',
            description: '目标应用 id（来自 list_installed_apps）',
          },
        },
        required: ['targetAppId'],
        additionalProperties: false,
      },
    },
  },
]
