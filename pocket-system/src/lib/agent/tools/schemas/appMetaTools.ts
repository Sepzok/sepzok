
export const APP_META_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'set_meta',
      description:
        '更新入口、能力与横屏等；名称、简介、图标写在计划上，请用 update_create_plan，不要传 name / description。轻应用可设 acceptShare、acceptScan（首页扫码按 prefixes 打开本应用，{prefixes:["mynote:"]}；null 清除）、acceptKeyboard（true 后出现在设置 → 键盘，点选才占用；null 清除）、quickActions（应用列表操作按钮下拉，{id,label,description?}[]，最多 6 项；description 可选给模型；null 清除）、homeWidget（首页仪表盘小组件 {entry,size:s|m|l}，入口须为已有文件，建议 widget.html；null 清除）、requestedCapabilities、packageKey / packageVersion / ports（领域包端口，其它应用经宿主 emit 推入收件箱或 pull 读快照）、preferredOrientation（横屏游戏用 landscape，宿主在 standalone 层强制显示，工作台为竖屏门闸，勿让用户改系统旋转）、category（短分类名，跟用户可见语言；null 清除）、themeColor（#hex）与 colorScheme（light|dark）以同步系统状态栏。工具/表单/清单默认浅色 light，未点名不要深色底。皮肤模式同样使用 colorScheme/themeColor。',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: '短标题（宫格上的名字，大约十几个字）。不要写功能说明。',
          },
          description: {
            type: 'string',
            description: '应用说明。功能介绍写这里，不要放进 name。',
          },
          entry: { type: 'string' },
          colorScheme: {
            description:
              '宿主 color-scheme / 状态栏图标对比：light|dark。轻应用与皮肤均可设；null 清除（跟随皮肤）。',
            anyOf: [
              { type: 'string', enum: ['light', 'dark'] },
              { type: 'null' },
            ],
          },
          themeColor: {
            description:
              '系统状态栏 / meta theme-color（#hex）。轻应用与皮肤均可设；null 清除（跟随皮肤）。',
            anyOf: [{ type: 'string' }, { type: 'null' }],
          },
          category: {
            description:
              '库分类短名（如「工具」「游戏」或 Tools）；跟用户可见语言。用户明确要求或品类明显时可设。null 清除。',
            anyOf: [{ type: 'string' }, { type: 'null' }],
          },
          preferredOrientation: {
            description:
              '运行时宿主强制方向：landscape（横屏游戏，standalone 层强制；工作台为竖屏门闸）| portrait | any（跟随设备）。null 清除。勿引导用户改系统自动旋转。',
            anyOf: [
              {
                type: 'string',
                enum: ['any', 'landscape', 'portrait'],
              },
              { type: 'null' },
            ],
          },
          homeWidget: {
            description:
              '首页仪表盘小组件。如 { entry: "widget.html", size: "s" }；entry 须为应用 files 里已有文件；size 为 s（半宽）| m（整宽矮卡）| l（整宽高卡）。null 清除。格子高度由宿主夹死，勿用 100vh。',
            anyOf: [
              {
                type: 'object',
                properties: {
                  entry: { type: 'string' },
                  size: { type: 'string', enum: ['s', 'm', 'l'] },
                },
                required: ['entry', 'size'],
                additionalProperties: false,
              },
              { type: 'null' },
            ],
          },
          quickActions: {
            description:
              '应用列表快捷操作。如 [{ id: "new-note", label: "写笔记", description: "写一条笔记" }]；id 为小写 slug，label 为短纯文本；description 可选，给模型看；最多 6 项。null 或 [] 清除。点选或被打开后 sepzok.quickAction.consume() 一次取到 { id, arguments? }。',
            anyOf: [
              {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    description: { type: 'string' },
                  },
                  required: ['id', 'label'],
                  additionalProperties: false,
                },
                maxItems: 6,
              },
              { type: 'null' },
            ],
          },
          acceptScan: {
            description:
              '声明首页扫码前缀，如 { prefixes: ["mynote:"] }；打开本应用后 sepzok.scan.consume() 一次取到 { rawValue, kind }。null 清除。大屏码 / 口信邀请等宿主已知码优先。',
            anyOf: [
              {
                type: 'object',
                properties: {
                  prefixes: {
                    type: 'array',
                    items: { type: 'string' },
                    minItems: 1,
                    maxItems: 8,
                  },
                },
                required: ['prefixes'],
                additionalProperties: false,
              },
              { type: 'null' },
            ],
          },
          acceptKeyboard: {
            description:
              '声明为键盘应用。true 后出现在设置 → 键盘，用户点选才写入输入法槽。null 清除资格（已占用的须在设置里移除）。',
            anyOf: [{ type: 'boolean', const: true }, { type: 'null' }],
          },
          acceptShare: {
            description:
              '声明可接收的系统分享类型，如 { mimeTypes: ["text/plain","text/*","image/*"] }；null 清除。禁止 */*',
            anyOf: [
              {
                type: 'object',
                properties: {
                  mimeTypes: {
                    type: 'array',
                    items: { type: 'string' },
                    minItems: 1,
                  },
                },
                required: ['mimeTypes'],
                additionalProperties: false,
              },
              { type: 'null' },
            ],
          },
          requestedCapabilities: {
            description:
              '声明轻应用用到的全部宿主与网关能力，宿主只按这份声明授权与注入，不会从代码里推断；代码调用了 sepzok.* 宿主接口却没声明，收尾会被拦下。如 [{ connectionId, capabilities: ["list_notes"] }] 或 [{ provider: "mcp", capabilities: ["list_notes"] }]；方块世界用 connectionId sepzok-voxel + capabilities ["world"]，description 写「方块世界」（英：Voxel world）。打开应用就要用的不写 optional，打开时询问授权；只在用户点开某个开关或功能后才用的写 optional: true，首次真正调用时才询问，打开应用不弹授权。每次传完整列表，会整体替换；null 清除。',
            anyOf: [
              {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    connectionId: { type: 'string' },
                    provider: { type: 'string' },
                    capabilities: {
                      type: 'array',
                      items: { type: 'string' },
                      minItems: 1,
                    },
                    description: { type: 'string', description: '给人看的短说明。方块世界写「方块世界」（英：Voxel world）。' },
                    optional: { type: 'boolean', description: '按需能力：应用不用它也能打开使用，首次真正调用时才询问授权。只能传 true 或省略。' },
                  },
                  required: ['capabilities'],
                  additionalProperties: false,
                },
              },
              { type: 'null' },
            ],
          },
          packageKey: {
            description:
              '领域包稳定标识，如 notes.inbox。与 ports 一起声明后，其它应用可经宿主信箱 emit / pull。null 清除。',
            anyOf: [{ type: 'string' }, { type: 'null' }],
          },
          packageVersion: {
            description: '包版本 semver，如 1.0.0。设 packageKey 时未写则默认 1.0.0。null 清除。',
            anyOf: [{ type: 'string' }, { type: 'null' }],
          },
          ports: {
            description:
              '输入/输出端口。如 [{ id: "material.ready", direction: "output", payloadType: "data", mimeType: "application/vnd.pocket.material+json" }]。须同时有 packageKey。null 或 [] 清除。',
            anyOf: [
              {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    direction: { type: 'string', enum: ['input', 'output'] },
                    payloadType: {
                      type: 'string',
                      enum: ['text', 'url', 'image', 'sharePayload', 'periodRef', 'data'],
                    },
                    mimeType: { type: 'string' },
                    from: { type: 'string', enum: ['os-share'] },
                    label: { type: 'string' },
                    handler: {
                      type: 'string',
                      description:
                        'input 口短处理脚本，如 ports/fromMaterial.js。须已存在；对方未打开时宿主只跑这一份。',
                    },
                    hostNotice: {
                      type: 'string',
                      enum: ['offer-open', 'none'],
                      description:
                        '后台写入成功后是否由宿主提示查看。默认 offer-open。查询类口可 none。',
                    },
                  },
                  required: ['id', 'direction', 'payloadType'],
                  additionalProperties: false,
                },
              },
              { type: 'null' },
            ],
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'list_icons',
      description:
        '列出内置种子图标 id（线框图标，非 emoji）。选中的 id 写入 update_create_plan.icon，同时设 color 与 background。更多 Lucide 图标用 search_icons。',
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
      name: 'search_icons',
      description:
        '在内置 Lucide 目录中按关键词搜索图标 id。找到后写入 update_create_plan.icon（含 color 与 background）。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '搜索词，如 alarm、shopping、hospital',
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
      name: 'set_icon',
      description:
        '已停用。应用图标写在计划上，请用 update_create_plan 的 icon。',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description:
              '图标 id，如 calendar、checklist、alarm-clock（先 list_icons 或 search_icons）',
          },
          icon: {
            type: 'string',
            description: '与 id 相同（list_icons / search_icons 的 id，不是显示名）',
          },
          iconId: {
            type: 'string',
            description: '与 id 相同',
          },
          color: {
            type: 'string',
            description: '前景色 #hex 或 currentColor',
          },
          background: {
            type: 'string',
            description: '圆角底色 #hex',
          },
          clear: {
            type: 'boolean',
            description: '为 true 时清除图标',
          },
        },
        additionalProperties: false,
      },
    },
  },
]
