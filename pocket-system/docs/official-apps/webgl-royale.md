# 荒岛突围（`webgl-royale`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-royale` |
| name | 荒岛突围 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.5` |
| packageSlug | `webgl-scene-royale` |
| packageKey | `—` |
| platformExampleIds | `webgl-royale-loop`, `webgl-character-kit`, `webgl-sfx-kit`, `webgl-starter-assets`, `device-wake-haptic`, `preferred-orientation` |
| heavy | `true` |

## 2. 用户价值

商业级轻应用大逃杀上限示例：暮色荒岛氛围、植被/遗迹、收缩毒圈与风暴暗角、木箱信标搜刮、开火/击中粒子、准星 HUD、11 个人机、蒙皮角色与音效包（须打开立体游戏；Three/资产内联；横屏；离线 bots，非联机匹配）。

## 3. 范围与非目标

- **范围内**：官方模板复制；毒圈/搜刮/开火/人机闭环；Agent 参考 `webgl-royale-loop` + `device-wake-haptic`。
- **非目标**：完整游戏引擎、联机匹配、相对路径 `.glb` / CDN 主路径。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `webgl-royale-loop`, `webgl-character-kit`, `webgl-sfx-kit`, `webgl-starter-assets`, `device-wake-haptic`, `preferred-orientation`
- meta: `preferredOrientation: landscape`、`themeColor` / `colorScheme`
- runtime: `pocket.device`（常亮 / 震动，始终注入）

## 5. 文件结构

`index.html` / `styles.css` / `main.js` / `lib/three.min.js` / `lib/starterAssets.js` / `lib/prettyPipeline.js` / `lib/sfxAssets.js` / `lib/characterKit.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 最高击杀键：`pocket.webgl-scene-royale.best`
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 开始匹配后 12 人存活；摇杆移动 + 右半屏视角；开火淘汰
- [ ] 毒圈收缩；圈外掉血与提示
- [ ] 木箱治疗/弹药；击杀播报与小地图
- [ ] 切后台暂停；结束显示排名；最高击杀写入
- [ ] 无 THREE / WebGL 时显式报错

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `webgl-royale-loop`、`device-wake-haptic`
- 整包：`list_official_templates` / `read_official_template_file`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 可选接 `pocket.lan` 本地对战（非本波次）
- 更丰富的枪械/载具不在轻应用上限内

## 10. 实现波次与 changelog

- **波次**：D
- **changelog**：大逃杀上限示例 + `pocket.device` + Agent `webgl-royale-loop`
- **1.0.1**：暮色天空/IBL、树与遗迹、毒圈辉光、拾取信标、粒子与镜头震动、准星与阶段条 HUD
- **1.0.2**：开局面板短视口固定 CTA，避免「开始匹配」溢出屏幕
- **1.0.3**：遮罩用 `--vvh` + `overlay-center` 居中，避免整块面板沉到屏幕外
- **1.0.4**：遮罩改为 `inset:0` + `overflow:hidden` 真居中，面板 `max-height:100%` 内部滚动，不再依赖 `--vvh`
- **1.0.5**：遮罩上下 padding 取 max(safe-t, safe-b) 对称，避免刘海 inset 把面板顶偏到屏幕下方
