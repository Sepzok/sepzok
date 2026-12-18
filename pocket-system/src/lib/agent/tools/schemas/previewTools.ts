
export const PREVIEW_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'check_preview',
      description:
        '在沙箱中冒烟运行当前工作区。收回 JS 运行时错误、HTML 里尚未落地的相对引用（缺文件、相对页面链接），以及 JS/测试仍在引用但页面上已经没有的 id。改应用后 finish 前必须通过一次；修完后再查。禁止每次 edit/write 都调用。同一错误勿空转。外联/联机仍依赖授权与真实环境。当前模型不能识图时宿主会省略截图，只看文字结果，不要为了看图再调。',
      parameters: {
        type: 'object',
        properties: {
          waitMs: {
            type: 'integer',
            description:
              '等待异步错误的毫秒数（默认 500，上限 2000）。同步错误会提前返回。',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'interact_preview',
      description:
        '临时排查隐藏沙箱里的轻应用页（非用户可见预览）。先 snapshot 读控件与 ref，再按 ref（或唯一 CSS selector）click / fill；wait / screenshot 可选。只在 check_preview 或 run_tests 结果说不清页面状态时用，探几步就停。不落盘、不挡 finish、不能代替 run_tests。不能识图时不要为看图反复 screenshot。勿空转探页。',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['snapshot', 'click', 'fill', 'screenshot', 'wait'],
            description: 'snapshot 读页；click / fill / wait / screenshot',
          },
          ref: {
            type: 'string',
            description: '来自最近一次 snapshot 的 ref（如 e1）',
          },
          selector: {
            type: 'string',
            description: 'CSS 选择器（须唯一）；优先用 ref',
          },
          value: { type: 'string', description: 'fill 写入的值' },
          text: { type: 'string', description: 'wait 等待文本包含' },
          timeoutMs: {
            type: 'integer',
            description: 'wait 超时毫秒（默认 1500，上限 4000）',
          },
        },
        required: ['action'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'run_tests',
      description:
        '跑落盘的轻应用测试（验收闸门）：tests/ui.js（须走主路径 click / fill / expectText，不能只 expectVisible）与 tests/unit.js。测试失败可以先改再测，不限于第一次；同一条失败连续 6 次会停轮。截图经 tool 多模态给模型目视（无基线）；不能识图时宿主省略图片，只看文字，不要为看图反复调用。capability 默认 stub（tests/capability.fixtures.json）；live 需已配对网关。第一版可无测试；已是可用应用再改主路径时 finish 前必须本工具通过。不要用 interact_preview 代替。详见 read_platform_example id=light-app-tests。',
      parameters: {
        type: 'object',
        properties: {
          suite: {
            type: 'string',
            enum: ['ui', 'unit', 'all'],
            description: '默认 all',
          },
          waitMs: {
            type: 'integer',
            description: '等待测试结束的毫秒（默认 5000，上限 8000）',
          },
          capabilityMode: {
            type: 'string',
            enum: ['stub', 'live'],
            description: '默认 stub；live 不回退 stub',
          },
        },
        additionalProperties: false,
      },
    },
  },
]
