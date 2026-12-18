# 2D 角色播放器（`actor2d-player`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `actor2d-player` |
| name | 2D 角色播放器 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy2d` |
| status | `ready` |
| version | `1.4.0` |
| packageSlug | `actor2d-player` |
| platformExampleIds | `actor2d-starter` |
| heavy | `false` |

## 2. 用户价值

打开就能看一个会动的 2D 角色：拖一拖会看过来，点一下有反应，还可以换动作。能打开工坊导出的角色，也能在动漫少女和几何样例之间切换。

## 3. 范围与非目标

- **范围内**：播放内置样例；打开工坊导出的 `.p2a.json` / `.p2a`；按包内动作表切换；拖动画布看过来；点一下有反馈；表情 / 口型 API 可供包声明后调用。
- **非目标**：做角色、导入 zip。做角色走「2D 角色工坊」。发现页导入角色文件仍会在库里生成独立应用。

## 4. 依赖

- platform-examples: `actor2d-starter`
- 内联 `lib/three.min.js` · `lib/actor2dSample.js` · `lib/actor2dCore.js`（含 pose 求值器）
- 发现页 `source: cloud` 须已登录线上服务（与其它官方模板一致）

## 5. 文件结构

`index.html` / `styles.css` / `main.js` + `lib/three.min.js` / `lib/actor2dSample.js` / `lib/actor2dCore.js`

## 6. 验收

格式与求值验收见 `docs/formats/zaoget-2d-actor.md`（以 harness fixture 为准）。

## 7. changelog

- v1.4.0：打开工坊导出的角色文件
- v1.3.0：动作表 / role 视线 / 表情与口型 API；默认播第一条循环动作
- v1.2.2：界面只保留给用户看的样例和动作，不再出现 Level / 引擎名
- v1.2.0：内置动漫少女呼吸样板
- v1.1.0：几何样例增加网格蒙皮能力（运行时仍支持，界面不再切换）
- v1.0.0：初版
