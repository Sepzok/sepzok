# 麻将计分器（`mahjong-score`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `mahjong-score` |
| name | 麻将计分器 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `boardGames` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `mahjong-score` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

四人局加减分与流水回顾。

## 3. 范围与非目标

- **范围内**：四人分、局次、撤销、流水。
- **非目标**：牌理判定、联机。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-mahjong-score-*`
- 无网关 / LLM

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 前缀 `pocket-mahjong-score-*`；官方预览 ephemeral

## 7. 验收清单

- [x] 记一局→总分更新→撤销
- [x] 安全区
- [x] 本地存储
- [x] 无网关依赖或不假装成功
- [x] 独立视觉：Tile Green 牌桌青绿

## 8. Studio Agent 参考要点

- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- Wave 6 已过商业验收线；后续可加深玩法密度

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 验收文档与版本对齐；小幅体验打磨
