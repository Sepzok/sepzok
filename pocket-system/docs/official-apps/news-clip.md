# 剪报匣（`news-clip`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `news-clip` |
| name | 剪报匣 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `healthNews` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `news-clip` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

粘贴标题与链接做本地剪报；标签筛选、搜索、置顶与复制链接。

## 3. 范围与非目标

- **范围内**：添加/删除、标签、搜索、置顶、复制 URL、打开外链、演示数据可清除。
- **非目标**：爬虫抓取、账号同步、阅读器全文、硬编码 Key。

## 4. 依赖宿主 API / 权限 / 网关

- 纯本地 `pocket-news-clip-*`
- 外链 `target=_blank` + `noopener`
- 无网关 / LLM

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 键：`pocket-news-clip-items` / `seeded`
- 首开种子 3 条（`demo: true`）；「清除演示数据」只删种子
- 官方预览 ephemeral

## 7. 验收清单

- [x] 主路径：添加 → 列表可见 → 标签/搜索 → 打开/复制/置顶/删除
- [x] 安全区与 44px 触控；自定义 chip/sheet（无裸 select）
- [x] 非法 URL 诚实报错；保存失败 toast
- [x] 官方预览不落库
- [x] Cobalt Clipper 报式主题，与健身打卡深色 Forge 区分

## 8. Studio Agent 参考要点

- 本地列表 + sheet 表单模式可参考本模板
- 勿塞全文进 system prompt

## 9. 已知缺口 / 下一优化点

- 未接 `pocket.share` 自动收件；未做文件夹/归档

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：
  - 1.2.0：置顶、复制链接、主机名条、空态文案、验收文档、catalog 名对齐
  - 1.0.0：初版标签剪报
