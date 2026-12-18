# Sepzok 内容分类

给 Agent / PR / 文案审查用。交付面仍以 [`PRODUCT_SURFACE.md`](PRODUCT_SURFACE.md) 为准；本机/线上边界见 [`LOCAL_VS_CLOUD.md`](LOCAL_VS_CLOUD.md)。

四条轴互相独立。一条条目同时占四格。

## 四条轴

| 轴 | 取值 | 管什么 |
| --- | --- | --- |
| **物** | 轻应用 / 布局 / 外观 / 场景 / 宿主插件 / 同族模块 / 能力包 / 素材包 / 约束包 / 平台代码参考 | 它是什么 |
| **出处** | 我的 / 内置 / 打开文件 | 字节从哪来、离线能不能见 |
| **激活** | 未装 / 体验 / 已装到我的 / 默认在用 | 用户现在能不能直接用 |
| **层** | L0 本机核心 / L1 本机联网 / L2 随造服务（仅官方） | 离开设备后是否必须经过 Sepzok 主机。用户看见谁在提供见 [`PRODUCT_POSITIONING.md`](PRODUCT_POSITIONING.md)「能力四面」；我的服务算 L1，不要标 L2 |

比轻应用更重的多屏工具**不是**现有 kind，缺口见 [`HEAVY_APP_RUNTIME.md`](HEAVY_APP_RUNTIME.md)（未开工，不要先加 kind）。

**官方**是策展形容词（内置演示 ∪ samples 例子），不是第三栏。应用内没有「线上应用」货架。

## 对人怎么说

| 对人说 | 含义 | 默认激活 |
| --- | --- | --- |
| 我的 / 内置 / 打开文件 | 出处 | — |
| 内置示例 | 安装包里的 `demo-*`，发现「内置」 | 否。体验或添加到应用库 |
| 打开文件 | 不内置的例子（`vendor/sepzok-samples`）和用户自己的包 | 打开后进「我的」；未验证来源 |
| 示例（行上标记） | 目录里仍标 `example` 的包（如 `hello-official`）；不进发现货架 | 否。下载后打开 |
| 内置应用 | 出厂就在「我的」或首页能用的轻应用 | 预留。今天 0 条 |
| 布局 / 外观 | 宿主 chrome，不是轻应用 | 布局默认「在用列表」；外观有一条默认在用 |

`speech-ime`（随造听写）标应用，不是示例。`tier: simple` 只表示复杂度，不兼角色。

代码字段：[`OfficialTemplateMeta.shelfRole`](../src/lib/officialTemplates/types.ts) 为 `example` \| `app`。`kind=app` 必填。`app()` 按 `source` 给默认：`builtin` → `example`，`cloud` → `app`。部分 `source: cloud` 条目显式写 `example`（如 `hello-official`）。API 兜底拼出的 meta 标 `app`。

## 三套「示例」

| 说法 | 是什么 | 进不进应用库 |
| --- | --- | --- |
| 内置示例 / samples 里的例子 | 安装包演示，或不内置的 `.zaoget.json` | 内置：体验或添加到应用库；samples：打开文件 |
| 平台代码参考 | Agent `read_platform_example` 短片段 | 否 |
| 创建引导例子 | 点卡片会装官方包当起点 | 装入后进「我的」 |

## 三套「能力」

| 说法 | 实际 | 用户看见 |
| --- | --- | --- |
| 宿主能力 / 桥 | `window.zaoget.*`，由宿主插件注入 | 轻应用里的提醒、分享、语音… |
| 网关能力 | `pocket.capability.invoke` + grants | 设置里授权某应用到某条连接 |
| 能力包 | 连接模板（官方同步或社区无密钥模板） | 设置 · 设备内网关。统一能力架未做 |

宿主插件、Quoin / Play、素材包、约束包不对发现页当「应用」露架。

权限 / 兼容 / 恶意 / 迁移 / 停更的统一规则见 [`EXTENSIBILITY_CONTRACT.md`](EXTENSIBILITY_CONTRACT.md)（投影契约，不是商店）。
