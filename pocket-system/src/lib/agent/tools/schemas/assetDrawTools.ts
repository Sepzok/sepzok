import { ART_MEDIA_TOOLS } from '../artMediaTools.ts'

export const ASSET_DRAW_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'list_platform_examples',
      description:
        '列出当前可用的平台能力代码参考 id（含约束包升级项；本轮需要立体时含 webgl-*）。system 索引或本列表已有的 id 请直接 read_platform_example，不必先 list。不知道有哪些、或约束包刚升级时再调用。美术模块用 list_asset_kits / ensure_asset_module，勿臆造路径。',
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
      name: 'read_platform_example',
      description:
        '读取平台能力最小可复制代码（可来自在线约束包）。id 来自 system 索引或 list_platform_examples（可省略 .js）。索引已有的 id 直接本工具，勿先 list。涉及宿主 API 时先读再写，禁止臆造。',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description:
              '示例 id（可省略 .js），如 canvas-2d-game、remind-schedule、webgl-bgm-kit、webgl-scene-lite',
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
      name: 'list_asset_kits',
      description:
        '列出可用的本机素材包。已知本机安装的 id 可直接调用 ensure_asset_module，其余先查询列表。',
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
      name: 'ensure_asset_module',
      description:
        '将已安装的完整脚本写入工作区，在入口 HTML 的 main.js 前插入脚本标签。无 HTML 或无法插入时报错。保留原文，不要用 write_file / edit_file / delete_file 修改该文件。',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description:
              '模块 id，如 textures-core、sfx-core、character-kit。完整列表见 list_asset_kits',
          },
          overwrite: {
            type: 'boolean',
            description: '为 true 时覆盖已有工作区文件',
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
    },
  },
  ...ART_MEDIA_TOOLS,
    {
    type: 'function' as const,
    function: {
      name: 'sprite_build',
      description:
        '用画素材按自然语言做图标/贴图。默认 level=shape（几何+快捷口令；油画/厚涂/静物也走这条，先 read_agent_workflow id=draw-painterly-subject）。level=paint 须设置里已指定图像生成模型，禁止落到 shape，且不要用来画静物。kind 默认 icon，边长默认 128，硬顶 2048。图集 kind=sheet，角色分层 kind=actor-parts。授权一次后自动可调。返回摘要（png 已暂存），接着 install_generated_sprite({ name })，勿回传 base64。',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string', description: '高层中文提示，如「圆形红图标」' },
          level: { type: 'string', enum: ['shape', 'paint'], description: 'shape 几何（默认）；paint 出图' },
          kind: {
            type: 'string',
            enum: ['icon', 'tile', 'sprite', 'sheet', 'actor-parts'],
          },
          size: { type: 'number', description: '边长，默认 128，最大 2048' },
        },
        required: ['prompt'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'sprite_edit',
      description: '在已有画稿上按自然语言改外形。默认用上一轮暂存文档，不必回传 doc。',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          doc: { type: 'object', description: '上一轮 DrawDoc JSON' },
          level: { type: 'string', enum: ['shape', 'paint'] },
          kind: {
            type: 'string',
            enum: ['icon', 'tile', 'sprite', 'sheet', 'actor-parts'],
          },
          size: { type: 'number' },
        },
        required: ['prompt'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'install_generated_sprite',
      description:
        '把暂存的画稿 png 写成 assets/{name}.png（data URL）。默认用暂存，不必传 pngBase64。轻应用用 Canvas 加载该 data URL；先 read_platform_example id=draw-sprite-load。',
      parameters: {
        type: 'object',
        properties: {
          pngBase64: {
            type: 'string',
            description: '可选；省略则用上一轮暂存',
          },
          name: { type: 'string', description: '文件名，默认 generated-sprite' },
        },
        additionalProperties: false,
      },
    },
  },
]
