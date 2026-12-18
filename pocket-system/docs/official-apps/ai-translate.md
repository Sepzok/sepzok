# 中英互译（`ai-translate`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `ai-translate` |
| name | 中英互译 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `productivity` |
| status | `ready` |
| version | `1.3.0` |
| packageSlug | `ai-translate` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

中英对译。选方向，点翻译。

## 3. 范围与非目标

- **范围内**：oneshot 中英互译、方向切换、交换两侧、本地草稿。
- **非目标**：流式输出、硬编码 Key、应用内选引擎、离线伪成功。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-ai-translate-*`
- `pocket.translate`（`pocket-translate` / `translate`）。宿主选引擎；应用不要调 `pocket.ai` / `pocket.slm` 做翻译。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 前缀 `pocket-ai-translate-*`；官方预览 ephemeral

## 7. 验收清单

- [x] 无 `pocket.translate` 时点翻译显示「现在不能翻译。」
- [x] 宿主拒绝时把那一行原文上屏，不假装译出
- [x] 超过约 400 字显示「这段文字太长，请缩短后再译。」
- [x] 安全区
- [x] 独立视觉：Bilingual Ribbon 双语色带

## 8. Studio Agent 参考要点

- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- Wave 6 已过商业验收线；后续可加深玩法密度

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.3.0 改走 `pocket.translate`；不再流式、不再要 `pocket-llm`
