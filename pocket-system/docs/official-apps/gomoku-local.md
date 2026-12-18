# 五子棋同机（`gomoku-local`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `gomoku-local` |
| name | 五子棋同机 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `boardGames` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `gomoku-local` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

15×15 五子棋：人机或双人同机，胜负判定与本地战绩。

## 3. 范围与非目标

- **范围内**：落子、五连判定、悔棋、再来、简易 AI、胜负平统计。
- **非目标**：联机、禁手复杂规则、完整引擎。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-gomoku-local-*`；无网关。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 键：`pocket-gomoku-local-stats`；预览 ephemeral。

## 7. 验收清单

- [x] 开局→落子→胜负/平局→再来
- [x] 人机与双人模式可切换
- [x] 安全区 / 触控；无裸 select；无 emoji
- [x] Grid Stone 主题，与象棋朱漆区分

## 8. Studio Agent 参考要点

- 棋盘 canvas + 本地 AI 模式

## 9. 已知缺口 / 下一优化点

- AI 为启发式，非完美搜索

## 10. 实现波次与 changelog

- **波次**：A2 / Wave 6
- **changelog**：1.0.0 初版
