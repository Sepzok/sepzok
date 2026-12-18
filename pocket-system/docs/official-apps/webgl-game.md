# 3D 水晶庭院（`webgl-game`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-game` |
| name | 3D 水晶庭院 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.3` |
| packageSlug | `webgl-scene-game` |
| packageKey | `—` |
| platformExampleIds | `webgl-character-kit`, `webgl-sfx-kit`, `webgl-starter-assets`, `webgl-game-loop` |
| heavy | `true` |

## 2. 用户价值

第三人称收集小循环：摇杆、碰撞、暂停与最高分。

## 3. 范围与非目标

- **范围内**：官方立体游戏模板；须在 Studio 打开立体游戏。
- **非目标**：CDN、完整引擎、联机。

## 4. 依赖宿主 API / 权限 / 网关

- 内联 `webgl-shared`（Three / starterAssets / prettyPipeline 等）
- platform-examples: `webgl-character-kit`, `webgl-sfx-kit`, `webgl-starter-assets`, `webgl-game-loop`

## 5. 文件结构

`presets/webgl-scene-game/` + factory `webglScene*App.ts`

## 6. 复制后行为与 storage 约定

- 新 appId；预览 ephemeral；分数键加前缀

## 7. 验收清单

- [x] 开局→收集→暂停→最高分
- [x] landscape 偏好
- [x] localStorage 最高分
- [x] 加载失败显式报错
- [x] 仅 allowHeavyProjects 下可发现

## 8. Studio Agent 参考要点

- 先 read_platform_example 再写循环

## 9. 已知缺口 / 下一优化点

- 可继续加深玩法与美术

## 10. 实现波次与 changelog

- **波次**：A1 / Wave 6
- **changelog**：1.0.3 验收文档对齐
