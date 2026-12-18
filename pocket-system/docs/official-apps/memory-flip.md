# 翻牌配对（`memory-flip`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `memory-flip` |
| name | 翻牌配对 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `boardGames` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `memory-flip` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

本地翻牌配对：多难度、计步/计时、各难度最佳成绩。

## 3. 范围与非目标

- **范围内**：12/16/20 张牌面、配对、新局、最佳成绩。
- **非目标**：联机、广告、复杂主题皮肤商店。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-memory-flip-*`；无网关。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 键：`pocket-memory-flip-best`；预览 ephemeral。

## 7. 验收清单

- [x] 开局→翻牌→配对→通关记录最佳
- [x] 三档难度可切换并重新开局
- [x] 安全区 / 触控；无裸 select；无 emoji
- [x] Night Orchard 主题，与五子棋 Grid Stone 区分

## 8. Studio Agent 参考要点

- 翻牌状态机 + localStorage best map

## 9. 已知缺口 / 下一优化点

- 无翻牌音效

## 10. 实现波次与 changelog

- **波次**：A2 / Wave 6
- **changelog**：1.0.0 初版
