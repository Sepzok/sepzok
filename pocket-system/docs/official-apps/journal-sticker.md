# 手帐贴纸本（`journal-sticker`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `journal-sticker` |
| name | 手帐贴纸本 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `life` |
| status | `ready` |
| version | `1.3.0` |
| packageSlug | `journal-sticker` |
| packageKey | `—` |
| platformExampleIds | `ai-chat-oneshot` · `list-preview` |
| heavy | `false` |

## 2. 用户价值

按日写短手记，贴心情贴纸；近七日心情条可跳转；可编辑/删除。

## 3. 范围与非目标

- **范围内**：日切换、撰写 sheet、心情 chip、时间线、编辑、近七日主导心情。
- **非目标**：社交墙、云同步、富文本编辑器、图片贴纸包商店。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-journal-sticker-*`；无网关。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 键：`entries` / `seeded`；首开两则种子；预览 ephemeral。

## 7. 验收清单

- [x] 主路径：写一条 → 时间线可见 → 改/撕 → 近七日跳转
- [x] 安全区 / 触控；无裸 select；无 emoji UI
- [x] 保存失败诚实 toast；空态清晰
- [x] Washi 奶油纸 + 玫瑰墨主题，与剪报匣冷色区分

## 8. Studio Agent 参考要点

- 日切换 + bottom sheet 模式

## 9. 已知缺口 / 下一优化点

- 未做导出 PDF / 月历热力

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 近七日心情条、编辑、空态与文档
- 1.3.0 仅点击润色时将当前草稿交给 AI，回复单独展示。保存、修改和删除均可离线使用。
