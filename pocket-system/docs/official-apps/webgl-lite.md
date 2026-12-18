# 3D 轻量场景演示（`webgl-lite`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-lite` |
| name | 3D 轻量场景演示 |
| kind | `app` |
| tier | `simple` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.3` |
| packageSlug | `webgl-scene-lite` |
| packageKey | `—` |
| platformExampleIds | `webgl-starter-assets`, `webgl-scene-lite` |
| heavy | `true` |

## 2. 用户价值

简易天空盒/IBL/PBR 阴影演示；内联 Three，不依赖 CDN。

## 3. 范围与非目标

- **范围内**：官方立体游戏模板；须在 Studio 打开立体游戏。
- **非目标**：CDN、完整引擎、联机。

## 4. 依赖宿主 API / 权限 / 网关

- 内联 `webgl-shared`（Three / starterAssets / prettyPipeline 等）
- platform-examples: `webgl-starter-assets`, `webgl-scene-lite`

## 5. 文件结构

`presets/webgl-scene-lite/` + factory `webglScene*App.ts`

## 6. 复制后行为与 storage 约定

- 新 appId；预览 ephemeral；分数键加前缀

## 7. 验收清单

- [x] 场景可旋转预览
- [x] 立体游戏开关下可发现
- [x] 无 CDN
- [x] 加载失败显式报错
- [x] 仅 allowHeavyProjects 下可发现

## 8. Studio Agent 参考要点

- 先 read_platform_example 再写循环

## 9. 已知缺口 / 下一优化点

- 可继续加深玩法与美术

## 10. 实现波次与 changelog

- **波次**：A1 / Wave 6
- **changelog**：1.0.3 验收文档对齐
