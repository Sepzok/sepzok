# 迷你推塔战（`moba-minimap`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `moba-minimap` |
| name | 迷你推塔战 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `lightGames` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `moba-minimap` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

迷你地图推塔一局，统计本机保存。

## 3. 范围与非目标

- **范围内**：开局→对战→结算→再来。
- **非目标**：联机、完整 MOBA。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-moba-minimap-*`
- 无网关 / LLM

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 前缀 `pocket-moba-minimap-*`；官方预览 ephemeral

## 7. 验收清单

- [x] 一局完整循环
- [x] preferredOrientation landscape
- [x] 本地统计
- [x] 无网关依赖或不假装成功
- [x] 独立视觉：Lane Neon 霓虹对线

## 8. Studio Agent 参考要点

- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- Wave 6 已过商业验收线；后续可加深玩法密度

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 验收文档与版本对齐；小幅体验打磨
