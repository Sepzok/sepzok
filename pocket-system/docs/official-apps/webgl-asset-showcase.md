# Asset Kit 基础演示（`webgl-asset-showcase`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-asset-showcase` |
| name | Asset Kit 基础演示 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `webgl-asset-showcase` |
| packageKey | `—` |

| heavy | `true` |

## 2. 用户价值

在一个离线场景中切换角色动作、画面精度、音效和音乐，查看道具和环境。

## 3. 范围与非目标

- **范围内**：官方模板复制；`list_asset_kits` / `ensure_asset_module` 工作流对照。
- **非目标**：完整关卡、联机匹配、外链 `.png` / `.mp3` / `.glb`。

## 4. 依赖宿主 API / 权限 / 网关

- Agent：`list_asset_kits` → `ensure_asset_module`；platform-examples 见元数据。
- 运行时：UMD Three + 各 `lib/*Kit.js` 全局（`PocketWebGL*`）。

## 5. 文件结构

入口 index.html 加载本地脚本，main.js 绘制场景和系统字体。用 node scripts/materialize-samples.mjs ../offline-examples 生成完整示例。

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：新 appId；预览 ephemeral
