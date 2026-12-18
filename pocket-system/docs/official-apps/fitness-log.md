# 健身打卡（`fitness-log`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `fitness-log` |
| name | 健身打卡 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `healthNews` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `fitness-log` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

记录动作组数/次数，看本周热力与连续天数；容量（组×次）与可选组间休息，数据只在本机。

## 3. 范围与非目标

- **范围内**：动作芯片 + 自定义；组/次步进器；今日列表；周热力；历史；清空；首开种子数据。
- **非目标**：社交广场、视频课、可穿戴同步、账号云同步、硬编码第三方 Key。

## 4. 依赖宿主 API / 权限 / 网关

- 纯本地 `localStorage`（前缀 `pocket-fitness-log-*`）
- 无需网关 / LLM / 通知权限

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 键：`pocket-fitness-log-logs` / `seeded` / `rest`
- 官方预览 ephemeral；用户清空后不再自动重种种子

## 7. 验收清单

- [x] 主路径：选动作 → 调组/次 → 记下 → 今日列表可见 → 周热力亮起
- [x] 移动端安全区 / 触控 ≥ 44px；自定义控件（无裸 select）
- [x] 无网关依赖；保存失败 toast 诚实提示
- [x] 官方预览不落库（宿主 ephemeral）
- [x] 清空后空态诚实，不重新注入示例
- [x] 独立视觉：Forge 深炭 + volt lime（与资讯/手帐主题区分）

## 8. Studio Agent 参考要点

- 本地前缀存储模式可参考 `local-storage-prefix`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 未做图表导出 / 计划表；容量仪表为启发式上限（600）

## 10. 实现波次与 changelog

- **波次**：C → Wave 6 打磨
- **changelog**：
  - 1.2.0：容量/连续天数、备注、组间休息、清空不重种、Forge 深色主题、验收文档
  - 1.0.0：初版周热力 + 今日/历史
