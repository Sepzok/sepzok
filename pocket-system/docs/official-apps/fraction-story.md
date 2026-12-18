# 分数原理闯关（`fraction-story`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `fraction-story` |
| name | 分数原理闯关 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `parentLearn` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `fraction-story` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

用关卡讲清分数比较与通分直觉；进度只在本机。

## 3. 范围与非目标

- **范围内**：关卡作答、对错反馈、本地进度。
- **非目标**：完整课程体系、账号、联机。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-fraction-story-*`
- 无网关 / LLM

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 前缀 `pocket-fraction-story-*`；官方预览 ephemeral

## 7. 验收清单

- [x] 开局→过关→进度保留
- [x] 安全区/触控
- [x] 无网关依赖
- [x] 无网关依赖或不假装成功
- [x] 独立视觉：Storybook 暖杏与圆角积木（与 Lesson Desk 粉笔蓝区分）

## 8. Studio Agent 参考要点

- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- Wave 6 已过商业验收线；后续可加深玩法密度

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 验收文档与版本对齐；小幅体验打磨
