
export const WORKSPACE_FILE_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'list_files',
      description: '列出当前轻应用工作区中的全部文件路径与字节大小。大文件请用 grep_file 定位，或 read_file 带 offset 精读。',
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
      name: 'read_file',
      description:
        '读取工作区文件。返回带行号内容。找符号/文案请先 grep_file。单次最多约 12000 字符；超长会 truncated 并给 offset 续读。大文件请先 grep 定位再带 offset 精读，禁止为通读连续翻页。修改前必须先读。',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: '相对路径，如 index.html、styles.css、main.js',
          },
          offset: {
            type: 'integer',
            description: '起始行号（1-based，含）。省略则从第 1 行',
          },
          limit: {
            type: 'integer',
            description: '最多返回行数。省略则尽量多读（仍受字符上限约束）',
          },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'grep_file',
      description:
        '在工作区文件中搜索字符串（默认字面量）。返回 path:line 与上下各 2 行上下文。定位符号/文案时必须优先用此工具，再用 read_file 确认片段，禁止无目的通读大文件。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '搜索词或正则' },
          path: {
            type: 'string',
            description: '可选，限定单个文件；省略则搜全部文件',
          },
          regex: {
            type: 'boolean',
            description: '为 true 时按正则解释 query；默认 false（字面量）',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'explore_readonly',
      description:
        '只读探索工作区。立刻回任务 id，完成后注入摘要。最多同时 2 个。不要用来写文件。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '可选搜索词。省略则只列文件。',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'write_file',
      description:
        '创建或完整覆盖单个文件。覆盖已有文件前必须先 read_file。小改动请用 edit_file。上一轮被截断时用 append=true 续写，不要重写已写入部分。单次正文须能一次完整落地；大功能拆模块。.js / HTML 内经典 script 会做语法校验，非法则拒绝写入（append 未写完时可先落地再续写）。覆盖 HTML 时不得去掉 JS/测试仍用字符串引用的 id（byId/getElementById/#id）；要删控件先改 JS/测试再改 HTML。成功回执含带行号的落地全文（不截断），刚写过的不必立刻再读。官方素材包（ensure_asset_module 写入的 lib/starterAssets*.js、lib/cc0*.js、lib/vfxKit.js、lib/portraitKit.js 等）禁止 write/edit/delete，只用 ensure_asset_module。对话历史里较早的 write_file 回执可能被压缩成 path 与压缩标记，那不是 contents，不要抄。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '相对路径' },
          contents: {
            type: 'string',
            description:
              '文件正文；append=true 时为追加片段。必须是真实正文，不要抄历史里的压缩标记',
          },
          append: {
            type: 'boolean',
            description:
              '为 true 时追加到已有文件末尾（文件不存在则创建）。用于截断后续写，勿与整文件覆盖混用。',
          },
        },
        required: ['path', 'contents'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'edit_file',
      description:
        '精确字符串替换。默认原文须唯一；replace_all=true 时替换全部。修改前必须先 read_file。index.html / styles.css / main.js 仍是空白起始文件时不要 edit_file，请用 write_file 整文件覆盖。替换后若 .js / HTML 经典 script 语法非法则拒绝写入。改 HTML 时不得去掉 JS/测试仍用字符串引用的 id；要删控件先改 JS/测试。官方素材包路径禁止 edit，只用 ensure_asset_module。对话历史里上次 edit_file 可能只剩 path 与压缩标记，那不是 old_string，不要抄。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '相对路径' },
          old_string: {
            type: 'string',
            description: '要被替换的原文（文件里的真实片段，不是历史里的压缩标记）',
          },
          new_string: { type: 'string', description: '替换后的文本' },
          replace_all: {
            type: 'boolean',
            description: '为 true 时替换全部匹配；默认 false（须唯一）',
          },
        },
        required: ['path', 'old_string', 'new_string'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'delete_file',
      description:
        '删除工作区中的文件。不可删除最后一个 html 入口。官方素材包路径禁止删除。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '相对路径' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'rename_file',
      description:
        '在项目根内重命名或移动文件。path / to 均为相对项目根的路径。越界失败。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '原相对路径' },
          to: { type: 'string', description: '新相对路径' },
        },
        required: ['path', 'to'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'run_command',
      description:
        '在项目根目录执行一条 shell 命令，返回 stdout、stderr 与退出码。命令在项目根外失败可见。',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: '要执行的命令' },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'show_diff',
      description: '展示本轮已改动的文件路径与摘要。无改动时说明尚无变更。',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
]
