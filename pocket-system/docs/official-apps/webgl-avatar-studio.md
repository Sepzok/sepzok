# 捏脸工坊（`webgl-avatar-studio`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-avatar-studio` |
| name | 捏脸工坊 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `webgl-avatar-studio` |
| packageKey | `—` |
| platformExampleIds | `webgl-avatar-face`, `webgl-character-kit`, `webgl-starter-assets` |
| heavy | `true` |

## 2. 用户价值

可玩检验：风格化英雄捏脸（眼/眉/鼻/嘴/颌/耳）+ 服装/体型/肤色，并切换天空与地面环境验光影与剪影（须打开立体游戏；Three + characterKit 内联）。

## 3. 范围与非目标

- **范围内**：官方模板复制；`createHero({ face, skin })` + `setFace`；`applySkyAndEnv` 环境切换；绕视与走秀；localStorage 记住上次造型。
- **非目标**：第三方 glTF 换头、联机捏脸、完整骨骼编辑器。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `webgl-avatar-face`, `webgl-character-kit`, `webgl-starter-assets`
- `set_meta` preferredOrientation landscape（复制件）

## 5. 文件结构

`index.html` / `styles.css` / `main.js` + `lib/three.min.js` / `starterAssets.js` / `prettyPipeline.js` / `characterKit.js`

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：`localStorage` 键 `pocket-webgl-avatar-studio-v1`（脸/造型/环境）
- 预览：ephemeral，退出丢弃

## 7. 验收清单

- [ ] 滑条改脸不重建全身
- [ ] 切环境换天空与地面
- [ ] 走秀/待机可切换
- [ ] 自定义滑条/芯片，无原生 range/select
- [ ] 折叠块箭头位置不跳

## 8. Studio Agent 参考要点

先 `read_platform_example`：`webgl-avatar-face`、`webgl-character-kit`。

## 9. 已知缺口 / 下一优化点

embedded 身体仍是烘焙 glTF，捏脸以 procedural 为准。真第三方 glTF 另波。

## 10. 实现波次与 changelog

- 波次：角色形体 + 捏脸检验
- changelog：v1.0.0 初版
