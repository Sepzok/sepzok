# 陪学小测本（`tutor-quiz`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `tutor-quiz` |
| name | 陪学小测本 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `parentLearn` |
| status | `ready` |
| version | `1.2.0` |
| packageSlug | `tutor-quiz` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

家长出题、孩子作答；即时解析；记录每套最佳成绩。

## 3. 范围与非目标

- **范围内**：题库 CRUD、四选一、解析反馈、再测、最佳分。
- **非目标**：账号同步、题库商城、AI 自动出题。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-tutor-quiz-*`；无网关。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 键：`quizzes` / `seeded` / `best`；首开示例小测；预览 ephemeral。

## 7. 验收清单

- [x] 主路径：建题 → 作答 → 解析 → 结果 → 最佳分刷新
- [x] 安全区 / 触控；无裸 select；无 emoji UI
- [x] Lesson Desk 粉笔蓝主题，与分数闯关区分

## 8. Studio Agent 参考要点

- 多视图 list/edit/run 模式

## 9. 已知缺口 / 下一优化点

- 未做错题本单独视图

## 10. 实现波次与 changelog

- **波次**：C → Wave 6
- **changelog**：1.2.0 最佳成绩、空态、验收文档
