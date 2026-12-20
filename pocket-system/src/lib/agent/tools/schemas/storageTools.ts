
export const STORAGE_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'list_app_storage',
      description:
        '列出当前轻应用本机记录的键名与字节大小（不含值）。改存储结构前先看现有键。换格式后用 run_data_migration。',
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
      name: 'read_app_storage',
      description:
        '读取当前轻应用本机记录的一个键。单次最多约 8000 字符，超长截断。先 list_app_storage。',
      parameters: {
        type: 'object',
        properties: {
          key: { type: 'string', description: '存储键名' },
        },
        required: ['key'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'run_data_migration',
      description:
        '按工作区 data-schema.json 与 migrations/<n>.js 升级或回退本机记录。省略 to 则升到工作区期望格式。须同时提供 up 与 down。缺少 down 时拒绝回退，不清空记录。先 list_app_storage / read_app_storage 再写脚本。',
      parameters: {
        type: 'object',
        properties: {
          to: {
            type: 'integer',
            description: '目标格式正整数。省略则用工作区 data-schema.json',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'run_db_migration',
      description:
        '按工作区 db-schema.json 与 db-migrations/<n>.js 试运行对象库升级，不改正式数据。省略 to 时使用当前清单版本。勿用 run_data_migration 改对象库。',
      parameters: {
        type: 'object',
        properties: {
          to: {
            type: 'integer',
            description: '目标对象库格式正整数。省略则用工作区 db-schema.json',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'list_app_versions',
      description:
        '列出当前轻应用本机记下的以前版本（不含文件正文）。还原用 restore_app_version。',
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
      name: 'restore_app_version',
      description:
        '把当前轻应用换回 list_app_versions 里的一版（页面与记录）。有记录快照则用快照，否则按 migrations 的 down/up 改记录。缺少 down 则失败，不清空。',
      parameters: {
        type: 'object',
        properties: {
          versionId: {
            type: 'string',
            description: '版本 id（来自 list_app_versions）',
          },
        },
        required: ['versionId'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'commit_app_version',
      description:
        '把当前工作区与记录记成一版，便于之后换回。label 可选短名。',
      parameters: {
        type: 'object',
        properties: {
          label: { type: 'string', description: '可选短名' },
        },
        additionalProperties: false,
      },
    },
  },
]
