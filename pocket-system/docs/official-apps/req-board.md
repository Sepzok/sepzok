# 需求看板（`req-board`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `req-board` |
| name | 需求看板 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `productivity` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `req-board` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

待办 / 进行中 / 完成三列流转；优先级与进度条；详情可改标题。

## 3. 范围与非目标

- **范围内**：新建、左右移列、删除、优先级、进度概览、移动端 Tab。
- **非目标**：多人协作、泳道、附件、云同步。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-req-board-*`；无网关。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 键：`cards` / `seeded`；首开三张种子；预览 ephemeral。

## 7. 验收清单

- [x] 主路径：新建 → 移列 → 完成 → 进度条更新
- [x] 窄屏 Tab 切换列；安全区；无裸 select
- [x] Pipeline 冷青主题，与手帐 Washi 区分

## 8. Studio Agent 参考要点

- 三列看板 + sheet 模式

## 9. 已知缺口 / 下一优化点

- 未做拖拽；未做标签多选

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 优先级、进度条、改标题、验收文档
