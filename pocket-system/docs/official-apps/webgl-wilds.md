# 双域漫游（`webgl-wilds`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-wilds` |
| name | 双域漫游 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.1` |
| packageSlug | `webgl-scene-wilds` |
| packageKey | `—` |
| platformExampleIds | `webgl-wilds-loop`, `webgl-character-kit`, `webgl-sfx-kit`, `webgl-starter-assets`, `device-wake-haptic`, `preferred-orientation` |
| heavy | `true` |

## 2. 用户价值

商业级轻应用开放世界探索上限示例：翡翠高地 × 霓虹遗迹同图混搭、日夜循环、具名地标发现、翠晶/霓虹碎片收集、轻任务线、可选轻战斗与精英挑战（须打开立体游戏；Three/资产内联；横屏；离线单机，非联机）。

## 3. 范围与非目标

- **范围内**：官方模板复制；双生物群系漫游/地标/收集/轻任务闭环；Agent 参考 `webgl-wilds-loop` + `device-wake-haptic`。
- **非目标**：联机、完整 RPG 装备树、载具物理、真正流式大世界引擎、外部 CDN 美术包、相对路径 `.glb` / `.png`。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `webgl-wilds-loop`, `webgl-character-kit`, `webgl-sfx-kit`, `webgl-starter-assets`, `device-wake-haptic`, `preferred-orientation`
- meta: `preferredOrientation: landscape`、`themeColor: #0a1a16` / `colorScheme: dark`
- runtime: `pocket.device`（常亮 / 震动，始终注入）

## 5. 文件结构

`index.html` / `styles.css` / `main.js` / `lib/three.min.js` / `lib/starterAssets.js` / `lib/prettyPipeline.js` / `lib/sfxAssets.js` / `lib/characterKit.js` / `lib/worldKit.js` / `lib/wildsAssets.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 进度键：`pocket.webgl-scene-wilds.progress`（发现地标 / 收集数 / 精英 / 最佳完成度 / 位置）
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 开始漫游后可第三人称移动 + 右半屏视角；草甸区与霓虹区一眼可辨
- [ ] 进入地标半径触发发现 toast；拾取翠晶/霓虹碎片
- [ ] 任务追踪更新；主线可零击杀完成探索目标；可选击败精英
- [ ] 切后台暂停；进度写入 localStorage 并可恢复
- [ ] 无 THREE / WebGL 时显式报错；无假联机

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `webgl-wilds-loop`、`device-wake-haptic`
- 整包：`list_official_templates` / `read_official_template_file`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 可选接更丰富的任务分支与载具（非本波次）
- 远景实例 LOD / 阴影档位可按机型再降

## 10. 实现波次与 changelog

- **波次**：Wave 5
- **changelog**：双域开放世界探索上限示例 + `PocketWorldKit` + Agent `webgl-wilds-loop`
- **1.0.1**：过渡带雾色/曝光、移动加速与边界反馈、相机地形拉近、实例数与 pixelRatio 下调、安全区遮罩沿用 royale 教训
