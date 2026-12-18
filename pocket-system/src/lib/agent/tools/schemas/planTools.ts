
export const PLAN_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'update_task_brief',
      description:
        '并进用户看得见的计划（与 update_create_plan 同一份）。不要另写一份任务计划。传空串可清除。',
      parameters: {
        type: 'object',
        properties: {
          brief: {
            type: 'string',
            description: '简明中文计划全文（覆盖写入）',
          },
        },
        required: ['brief'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'update_create_plan',
      description:
        '写入当前任务计划 plans/<n>.md：YAML name / icon / description，一级 groups（带稳定 id），二级能勾步骤可带 needs。空应用先写这份，等确认。做成一条就勾完成，做不到勾跳过并写 skipReason。打勾例 {"items":[{"id":"i1","status":"done"}]} 或 {"items":[{"id":"i1","status":"dropped","skipReason":"本版不做"}]}。不要写「做出可玩的第一版」或把用户原句按顿号切开。写过文件后请勾选；todo/doing 未关不能 finish。预览由 check_preview 勾。每个应用都要有目录图标，并设好图标颜色和背景色。名称/图标已齐则不要再设。改已有应用时不要改目录图标；用户明确要换再说。不要 set_meta / set_icon。宿主要求先交完整清单时，用 plan 提交本轮完整清单（保留仍要做的、改本轮要动的、去掉不再做的），只打勾放不开写文件。',
      parameters: {
        type: 'object',
        properties: {
          plan: {
            type: 'array',
            items: { type: 'string' },
            description:
              '用户能看懂的短句，每项一件不同的事，不要整句复述应用描述。例：["记一笔","按月翻页","本月结余"]',
          },
          groups: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                kind: { type: 'string', enum: ['meta', 'region'] },
                title: { type: 'string', description: '界面区域名，如 首页、记一笔' },
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      label: { type: 'string' },
                      status: {
                        type: 'string',
                        enum: ['todo', 'doing', 'done', 'dropped'],
                      },
                      skipReason: {
                        type: 'string',
                        description: 'status=dropped 时必填',
                      },
                      needs: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            label: { type: 'string' },
                            kind: {
                              type: 'string',
                              enum: ['capability', 'permission'],
                            },
                          },
                          additionalProperties: false,
                        },
                      },
                    },
                    additionalProperties: false,
                  },
                },
              },
              additionalProperties: false,
            },
            description:
              '一级界面区域。空应用先写 groups（区域 + 功能 + needs），用户发出需求后同一轮接着写文件。',
          },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                status: {
                  type: 'string',
                  enum: ['todo', 'doing', 'done', 'dropped'],
                },
                skipReason: {
                  type: 'string',
                  description: 'status=dropped 时必填',
                },
                needs: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      label: { type: 'string' },
                      kind: {
                        type: 'string',
                        enum: ['capability', 'permission'],
                      },
                    },
                    additionalProperties: false,
                  },
                },
                groupId: { type: 'string' },
                groupTitle: { type: 'string' },
              },
              additionalProperties: false,
            },
            description:
              '按 id 或同一句原文勾完成/跳过。跳过须 skipReason。例：[{"id":"i1","status":"done"}] 或 [{"label":"记一笔","status":"dropped","skipReason":"本版不做"}]',
          },
          name: {
            type: 'string',
            description: '桌面短名，例如 记花销。已有则不要再设。',
          },
          description: {
            type: 'string',
            description: '可选的桌面简介',
          },
          icon: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                description: '种子图标 id，例如 wallet、calendar',
              },
              color: {
                type: 'string',
                description: '图标前景色，格式 #rrggbb',
              },
              background: {
                type: 'string',
                description: '圆角底板色，格式 #rrggbb',
              },
            },
            required: ['id', 'color', 'background'],
            additionalProperties: false,
            description:
              '每个应用都要有。id + color + background。先 list_icons 看 paintPresets，按用途换色相，勿多应用同色底。',
          },
          previewStatus: {
            type: 'string',
            enum: ['todo', 'dropped'],
            description: '本轮不验预览时标跳过。不要标完成。',
          },
          provideActions: {
            type: 'boolean',
            description:
              '本应用要给其它应用调用时为 true。须同时写成能勾的计划项，并 set_meta quickActions。宿主会勾上「可供调用」。',
          },
          invokeActions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                connectionId: {
                  type: 'string',
                  description: '已装轻应用 pkg: 或 light: id',
                },
                name: {
                  type: 'string',
                  description: '快捷操作 id 或接收口路线名',
                },
                label: { type: 'string', description: '用户看见的动作名' },
              },
              required: ['connectionId', 'name'],
              additionalProperties: false,
            },
            description:
              '要调用的已装动作。须写成能勾的计划项，应用 JS 调用 sepzok.capability.invoke。只 set_meta requestedCapabilities 不够。宿主会勾上联动页签。',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'update_app_spec',
      description:
        '补应用说明：purpose / usage / data（以及可选 features）。只写能重做功能的要点，不要贴源码、路径或工具名。每版要做的事写在 plans/<n>.md。',
      parameters: {
        type: 'object',
        properties: {
          purpose: { type: 'string', description: '这应用是干什么的' },
          usage: { type: 'string', description: '怎么用' },
          data: { type: 'string', description: '存什么、存在哪一类' },
          features: {
            type: 'array',
            items: { type: 'string' },
            description: '可重做的功能要点',
          },
          outOfScope: {
            type: 'array',
            items: { type: 'string' },
            description: '明确先不做的',
          },
        },
        additionalProperties: false,
      },
    },
  },
]
