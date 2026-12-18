# 象棋残局练习（`xiangqi-drill`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `xiangqi-drill` |
| name | 象棋残局练习 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `boardGames` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `xiangqi-drill` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

残局棋盘走子，练习杀法与规则判定。

## 3. 范围与非目标

- **范围内**：选局、走子、悔棋/重来、胜负。
- **非目标**：联网对战、完整引擎。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-xiangqi-drill-*`
- 无网关 / LLM

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 前缀 `pocket-xiangqi-drill-*`；官方预览 ephemeral

## 7. 验收清单

- [x] 开局→走子→胜负/重来
- [x] 触控棋子
- [x] 本地统计
- [x] 无网关依赖或不假装成功
- [x] 独立视觉：Lacquer Board 朱漆棋盘

## 8. Studio Agent 参考要点

- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- Wave 6 已过商业验收线；后续可加深玩法密度

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 验收文档与版本对齐；小幅体验打磨
