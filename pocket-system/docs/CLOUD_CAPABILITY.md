# 云端能力与常开节点（维护者）

首页导航只有 **「我的设备」/「互联」**。常开的那一台随造是 **SaaS peer**（`peer:{bond}`），不是 `cloud:` 首页档。账号、官方模型、云备份、诊断与覆盖包仍走官方短活；**不再**用官方 `/v1/cloud-cap/apps|data|processes` 当「云上的家」。细则见 [`PEER_ENVIRONMENTS.md`](PEER_ENVIRONMENTS.md)、`OFFICIAL_SERVICES.md`。

## 当场分层

| 层 | 留下什么 |
| --- | --- |
| SaaS peer（加入我的设备） | 应用库、应用数据、应用自有后端；连接码认领 |
| 官方账号面 | 登录、订阅、官方 LLM、云备份、诊断与约束覆盖包 |
| 业务例子（装在 peer 上） | 店招客人页、声明式房间/配对后台、多店员登录——**不是**宿主通用 API |

| 已退役产品主路径 | 说明 |
| --- | --- |
| `CLOUD_SERVICE=mine` / `cloud:mine:*` 加入我的设备 | 改用 SaaS 连接码 → peer claim |
| 官方 `/v1/cloud-cap/apps` · `data` · `processes` | 停写停读；已有库一次性导出到该用户 SaaS `dataRoot` 后不得再回读 |
| 设置「云端环境」活目录 | 不再当常开库；账号/备份/模型分栏保留 |
| 全球陌生人 match / 跨租户大厅 | **不做**（合规成本）；私房局可挂自己的 peer |

历史名「我的服务」若仍出现在旧文档，只指已退役的 Better Auth + cloud-cap + fn + 店招一体供应商，**不是**当前产品路径。

## 产品轴

| 轴 | 取值 |
| --- | --- |
| 首页范围 `HomeScope` | `mine` \| `linked`（「我的」含 `local` + 本人 `peer:{bond}`） |
| 存储档 `StorageSync` | `local` \| `linked` \| `cloud`（`cloud` 仅指仍保留的账号侧备份等，不是活目录主业） |
| 常开机器 | SaaS / 自建 peer；地址由已配对节点在连接码里提供 |

- `local`：眼前这台随造
- `peer:{bond}`：另一台随造（含托管 SaaS）；本人在「我的」，别人在「互联」
- 官方账号短活：登录、LLM、备份、诊断——**不得**再冒充第二套应用库

## 官方仍保留的短活

短活（CloudBase SCF / 等价），禁止长 hold：

| 面 | 职责 |
| --- | --- |
| 账号 / 订阅 | 开通与计费主体 |
| 官方 LLM / 模型门 | 创作与官方通道 |
| `/v1/user-backups/library` | 按应用的云备份（适量；名单不含正文） |
| 诊断 / 约束覆盖包 | 运营与客户端更新通道 |

## 禁止

- 把 mine URL + 登录当成加入我的设备的主路径
- peer 应用库为空时再请求 `/v1/cloud-cap/apps|data` 凑齐结果
- 全球陌生人 match 产品入口
- 把店招 / 声明式 fn / 多店员做成设置项或 `cloud:mine` 能力
- `hosted_gateway`、SCF 长 hold、云端 iframe 跑带 UI 的轻应用
- 把 cloud 存储行写进 OAP replica 载荷

## 客户端入口

- 进常开机器：互联扫码 / 粘贴 `sepzok-device:v1` → 配对 →「加入我的设备」
- 设置：账号、模型、备份、诊断；**不**再「添加我的服务」填 HTTPS 根加入我的设备
- 业务模板：平台例 / samples，装到 peer 上跑
- 本机多份 SaaS 与 DSH「服务」空间：见 [`PEER_ENVIRONMENTS.md`](PEER_ENVIRONMENTS.md)「本机多份 SaaS」
