# 收圈生存（`royale-circle`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `royale-circle` |
| name | 收圈生存 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `lightGames` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `royale-circle` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

毒圈收缩下求生，统计本机保存。

## 3. 范围与非目标

- **范围内**：开局→收圈→胜负→再来。
- **非目标**：联机匹配、完整大逃杀。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-royale-circle-*`
- 无网关 / LLM

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 前缀 `pocket-royale-circle-*`；官方预览 ephemeral

## 7. 验收清单

- [x] 一局完整循环
- [x] preferredOrientation landscape
- [x] 本地统计
- [x] 无网关依赖或不假装成功
- [x] 独立视觉：Storm Ring 风暴环

## 8. Studio Agent 参考要点

- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- Wave 6 已过商业验收线；后续可加深玩法密度

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 验收文档与版本对齐；小幅体验打磨
