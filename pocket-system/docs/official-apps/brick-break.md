# 打砖块（`brick-break`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `brick-break` |
| name | 打砖块 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `lightGames` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `brick-break` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

经典挡板打砖：多命、关卡递增、本地最高关。

## 3. 范围与非目标

- **范围内**：发球、挡板、砖碰撞、暂停、重开、最高关。
- **非目标**：道具商店、联机对战、完整街机厅。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-brick-break-*`；无网关。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 键：`pocket-brick-break-bestLevel`；预览 ephemeral。

## 7. 验收清单

- [x] 发球→接球→清层过关
- [x] 命尽结束与重开
- [x] 最高关持久化
- [x] 安全区；无裸 select；无 emoji
- [x] Neon Arcade 主题，与 2048 Sandstone 区分

## 8. Studio Agent 参考要点

- canvas 循环 + 挡板反射角

## 9. 已知缺口 / 下一优化点

- 无道具（加宽挡板等）

## 10. 实现波次与 changelog

- **波次**：A2 / Wave 6
- **changelog**：1.0.0 初版
