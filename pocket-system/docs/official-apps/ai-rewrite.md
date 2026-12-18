# 文案润色（`ai-rewrite`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `ai-rewrite` |
| name | 文案润色 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `productivity` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `ai-rewrite` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

选语气芯片，流式润色本地文案。

## 3. 范围与非目标

- **范围内**：chatStream 润色、语气、历史草稿。
- **非目标**：硬编码 Key、离线伪成功。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-ai-rewrite-*`
- 需要 pocket-llm / chat_completions（经网关）

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 前缀 `pocket-ai-rewrite-*`；官方预览 ephemeral

## 7. 验收清单

- [x] 无 chatStream 时横幅+FAIL
- [x] 有能力时可流式完成
- [x] 安全区
- [x] （LLM）无 Key / 无 chatStream 时显式 FAIL，不假装成功
- [x] 独立视觉：Ink Desk 暖墨编辑台

## 8. Studio Agent 参考要点

- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- Wave 6 已过商业验收线；后续可加深玩法密度

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 验收文档与版本对齐；小幅体验打磨
