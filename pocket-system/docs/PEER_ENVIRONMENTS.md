# 对等环境合同（维护者）

每一台**随造**是同级节点：眼前这台（`local`）、已确认属于自己的其它随造（`peer:{bond}`，含手机、桌面、服务器上的实例）、以及别人的随造（互联）。真相源是环境地址，不是「服务器」或「云端档」第三种身份。

首页档位由插件通过扩展点 `home.tier` 提供。没有任何 `home.tier` 行时，首页只显示本机应用列表。我的设备档来自插件 `node-base`，互联档来自插件 `node-linked`。装上这两档之后，首页导航是「我的设备」与「互联」。官方账号面（登录、额度、云备份、诊断）仍是账号侧短活，入口在设置。`cloud:{provider}` 从设置「云端环境」进入。常开机器用 SaaS / 自建 **peer**，见 [`CLOUD_CAPABILITY.md`](CLOUD_CAPABILITY.md)。官方服务分层见 `OFFICIAL_SERVICES.md`。OAP 副本见 [`REPLICA_ARCHITECTURE.md`](REPLICA_ARCHITECTURE.md)。

节点、投屏、附近传输、局域网房间只装在实验渠道（渠道 id 含 `oss-x`）。核心渠道（渠道 id 不含 `oss-x`）不装这些插件，首页没有这两档。局域网房间是插件 `lan-core`，能力 id 是 `lan.rooms`。开源实验网页渠道 id 是 `web-oss-x`，脚本是 `npm run dev:oss-x` 与 `npm run build:oss-x`。开源实验安卓渠道是本仓 `channels/android-oss-x-release.json` 与 `channels/android-oss-x-sideload.json`。播放器实验渠道 `android-player-oss-x-sideload` 不装这九个插件：`lan-core`、`node-base`、`node-nearby`、`node-mine`、`node-mesh`、`node-linked`、`node-hosted`、`cast-display`、`nearby-transfer`。

Mac 本机进程：`npm run dev:macos-shell` 只提供运行与存储；`npm run dev:macos-shell:oss-x` 才挂上副本。

## 三词（勿混）

| 说 | 指 | 不是 |
| --- | --- | --- |
| **我的设备 / 互联** | 实验渠道上的首页档：自己的设备 vs 别人的随造（`node-base` / `node-linked`） | 局域网 vs 公网；也不是「本机 / 云端」这种身份。核心渠道首页没有这两档 |
| **随造服务** | 官方 L2（账号、额度、云备份、诊断与覆盖包） | 用户自己跑的机器；也不是「一台服务器＝一台随造」 |
| **托管 / SaaS peer** | 云上或自建的常开随造（连接码加入我的设备） | 已退役的 mine 活目录供应商；也不是 CI `full` |

一台服务器可以跑多台随造；每台随造各有 `peer:{bond}`。官方机器上别人的随造不会因登录加入你的我的设备。互联只放别人的随造。

## 目标心智

「我的设备」列出眼前这台与每一台已确认属于自己的随造（桌面与服务器上的实例同级）。能力按广告挑选（见 `plugins/node-mesh/web/hostCapabilityMesh.ts`）：一直醒着、公网可达等写在广告上，不换身份。

跨设备的一件事只回答三问：操作端（手在哪）、运行端（代码或硬件在哪跑）、落点（交付物归谁）。采集落在发起方，采集端不留存。算力落在发起方。工作面的运行端与落点都是拥有文件的那台，操作端只拿状态与产物快照。会话数据落在用户选定的那台。轻应用正文落在应用所属环境的 tip。

单端完整有五条不变量。创建、打开、管理路径上的等待不得穿过对端调用。设备在线与席位广告只由名单就绪之后的唯一调度器写入快照，名单与路由同步读快照。每项跨设备能力先写清无设备时的表现。目录性能预算在我的设备全部不可达时同样成立。打开本机应用以本机磁盘为准。

同意分四档。算力用设置里已有的分享开关。会话数据沿用既有同意框。采集每次都在采集端由人完成，采集页就是同意，没有始终允许。项目空间的写操作在节点侧挂起，由操作端确认。节点要手机上的素材只发待办，由手机拉取，节点不拨入手机。拒绝、超时、离线不改走另一台。

能力内核（路由 → 放行 → 执行 → 交付 → 留痕）、两套席位边界、与防偏离清单见 [`CAPABILITY_KERNEL.md`](CAPABILITY_KERNEL.md)。改跨设备调用或采集同意时以该文为准。

**先互联，再加入我的设备。** 装上插件 `node-linked` 之后，发现与连接只在首页「互联」：「连接设备」打开期间自动听蓝牙与局域网并允许被附近发现，关掉页面即停止被发现；主路径是「扫对方的码 / 让对方扫我」与附近名单，不放通道开关。「发现我」出示本机短码、二维码与可复制的 `sepzok-device:v1` 串。连上之后副本只走局域网 HTTP；不同网则引导共享网络后再对齐。已配对且尚未加入的设备，在互联设备行上直接点「加入我的设备」并起名，只向对方发起 claim；**被加入的那台须在安全提示弹窗里点允许**，双方才写入我的设备。刚配对成功也会弹出同一张确认。只配对、或对方未同意，不会出现在我的设备节点页。扫码 / 粘贴同一合同。设置里的设备页只管已加入名单、待同意中的请求与分享开关；要再连设备时打开互联同一套「连接设备」面，设置不再放设备码。细则见 [`REPLICA_ARCHITECTURE.md`](REPLICA_ARCHITECTURE.md)。

账号与随造对象在已登录网页管理。服务器上的随造只给码与字符串，不主动连接、不出组播。

**本机多份 SaaS：** 桌上 DSH / 网页 / macOS 原生仍是同一台随造（共用 `sepzok-data` 与 `replica-owner`）。额外服务用 [`apps/sepzok-saas`](../apps/sepzok-saas/)（Node 工作进程 + CLI），数据在 `sepzok-saas` 目录，不听组播、不抢桌上锁。DSH 插件空间 `sepzok:saas`（项目栏标题「随造节点」）经同一管理模块起停与出示连接码（多份节点名单）。普通 session-data 空间：先把 `sepzok` 模块装进该空间（catalog 须含 `apps/dsh-desktop/modules/sepzok`，本机用 `npm --prefix apps/dsh-desktop run start:session-data`），再在「随造 → 随造节点」启用/启停与出示连接码（一空间一 worker，`spaceId` 绑定）。卸模块会停掉该空间 worker。默认视图 `sepzok-node-home` 是移动菜单宫格。认领后若 peer 声明 `space_menu_home`，我的设备里该节点显示菜单宫格，否则仍是轻应用宫格。已配对节点声明 `owner_bind` 时，认领要账号许可；声明 `owner_bind` 的已配对节点在互联里列入「常开设备」，不按主机名分类。不要占用试用机上已有的 `8787`。

装上插件 `node-base` 与 `node-linked` 之后，首页底栏「设备」菜单：名单按我的设备 / 互联分组 +「发现我」「连接设备」；点行切换当前设备（同时决定我的设备/互联卷）。底栏不再放「我的设备 / 互联」分段。顶栏只读当前设备名。互联空态不再单独摆双按钮。有设备时主区上下滑动一页一台应用宫格（与我的设备节点页同结构）。

**两级跨设备：** 本机应用默认共享到全部我的设备；长按可改为仅本机或勾选若干设备。未共享到某设备时，打开该设备上的同名应用 = 在对方设备使用（可改缓存）。互联（别人的）没有应用级共享开关；对方仍是配对后打开你这台目录。互联上「发给对方确认」，对方「收下」后才进对方 tip。托管 SaaS 经连接码认领后以 `peer:{bond}` 加入我的设备。不再用「添加我的服务」URL 进名单。

## 商业化边界（摘要）

| 层 | 内容 |
| --- | --- |
| **主业** | 本机与 peer（含托管 SaaS）上的轻应用与运行时 + 一套精心打磨的官方/体验轻应用 |
| **适量** | 云备份；官方 AI token 包（设置里与自备/第三方**完全同级**） |
| **门禁（不当主业）** | 随造账号：开通官方 token / 备份 / 诊断通道的计费主体；不做对外身份产品线 |
| **体验（不登录）** | 本机首页与库/发现 builtin；应用更新；本机导出（冷启动不自动预置体验包）。实验渠道另有互联配对与目录、局域网投屏（插件 `cast-display`） |

不把「卖额度」或「注册登录」当增长主故事。价目表不在本文。

## 体验优先与两道升级门

- **先体验**：未登录、未填 BYOK 也可先用本机。实验渠道上的互联配对仍按现隐私阶段。冷启动体验包名单见 `OFFICIAL_SERVICES.md`「体验包」（目前为空，不自动预置应用）。
- **推迟账号与 BYOK**：冷启动 / 邀请门不强迫登录或填 key。
- **模型门**：创作写入、用 AI 修改、官方 LLM。同级可选：官方通道（有额度即可用；无额度才购买）· 自备/第三方 · 本机模型（仅当本机已有）。禁止只给「去登录」。禁止额度耗尽后静默改道；失败可诊断并再次出示同一门。
- **账号门**：云备份管理、远程投屏云路径、诊断云上报、需登录的 host plugin、订阅开通托管 peer。只登录；BYOK 不替代。应用库写入走本机或已认领 peer，不经已退役的 cloud-cap 活目录。

开法（跟随 / 写回）与模型门分节：开法不先选协议名；模型通道是用户明确选择，二者不互相取消。

## Environment 种类与地址

| 种类 | 身份 | 传输（不上界面） |
| --- | --- | --- |
| `local` | 本机宿主 | 本机库 / DurableTree |
| `peer` | 已绑定 bond（`anonymous_id` / bond id，非 display_name） | OAP replica HTTP；桌面网页经 hostSync，不当组播对等点 |
| `cloud`（受限残余） | 仅官方账号侧备份 / 诊断等短活；**不是**应用活目录 | 云备份与账号 API；**不得**进 OAP；不得再读 `/v1/cloud-cap/apps|data|processes` 当库 |

逻辑地址（合同层；客户端字符串 API 在 E1 落地）：

- 应用：`env/{envId}/app/{package_key}`
- 动作：`env/{envId}/action/{package_key}/{action_or_port_id}`
- `envId`：`local` · `peer:{bondId}` · `cloud:{providerId}`

`package_key` 是跨环境应用身份；`instance_id` / scope-cache 行 id 只作本机缓存句柄。桌面网页是本机表面，不是第四环境。

## 能力面（对等表）

| 能力 | local | peer（绑定后） | cloud（受限） |
| --- | --- | --- | --- |
| 列出轻应用目录 | 是 | 是（在线 catalog + 离线 scope 缓存） | 否（活目录已退役） |
| 打开运行（跟随副本） | 是 | 是 | 否 |
| 写回开发（改功能 → 推回该环境 tip） | 是 | 目标（edition + OAP） | 否 |
| 数据档 | local / linked 分档 | linked 随 replica | 仅云备份适量 |
| 列出可调用动作 / ports | 是（本机 meta） | 目标：对端暴露面 | 否 |
| 发起跨环境调用 | → peer | → local | 账号短活，非应用库 |
| 被另一环境调用 | 是 | 是 | 否 |

官方账号面明确不做：冒充第二套应用库、全球陌生人 match、组播发现、`hosted_gateway`、SCF 长 hold、云端 iframe 跑带 UI 的轻应用。

## 写回开发 vs 跟随副本

对用户是打开应用后的结果，不先选协议名。

1. **跟随副本**（现 `peer_data` / cloud follow）：程序+对方数据在 scope 缓存；本地改动默认当草稿；再同步前脏缓存须确认。不自动盖对端 tip。
2. **写回开发**（`own_data` + edition 双作者的推广）：创作台工作区绑定 `envId`；保存/对齐产生新 edition——peer 走 OAP import/align。官方活目录写入已停用（`cloud_library_retired`），不改走本机同名包。分叉进创作台，不静默整包盖。

长按「加入本机」是一次拷贝到 `local`，与写回开发不同。

```mermaid
flowchart LR
  subgraph envs [Environments]
    Local["local"]
    Peer["peer bond"]
    Cloud["cloud provider"]
  end
  Studio["创作台工作区 binding envId"]
  Studio -->|edition push| Local
  Studio -->|OAP align import| Peer
  Local <-->|action RPC| Peer
  Peer -.->|via local host| Cloud
```

## 跨环境动作调用

- 绑定后，调用方除本机 `listApps` meta 外，合并对端暴露的 quickAction / ports / 能力声明（不扫未绑定环境）。
- 跨环境路由带 `envId`（或等价上下文）；同环境默认 `local`。
- ports：宿主邮箱；调用成功后不擅自打开对方；跨环境通知落在调用方宿主。
- peer：短活 HTTP（与 replica 同信任边界）；禁止 SCF 长轮询。
- cloud：活目录调用失败并抛 `cloud_library_retired`，不静默落到本机同名包。

## 实现锚点

| 合同概念 | 现状路径 |
| --- | --- |
| 环境导航面 | `src/lib/library/homeScope.ts`；`plugins/node-linked/web/components/LinkedHomePanel.tsx`（互联档，扩展点 `home.tier`）。没有任何 `home.tier` 行时，首页只显示本机应用列表 |
| 跟随副本 | `plugins/node-mine/web/scopeCache/`；`src/lib/home/peerOpenPrefs.ts` |
| peer 写回雏形 | `src/lib/openApp/edition/`；`plugins/node-nearby/web/installPeerApp.ts` 的 `installPeerAppFromOrigin`（`own_data`） |
| cloud 活目录 | 已停用；`invoke` / `writeback` 抛 `cloud_library_retired` |
| 本机动作 | `src/lib/capability/lightAppInvoke.ts`；跨环境见 `environment/invoke.ts` |
| mine 动作目录合并 | `listMergedMineEnvironmentCapabilities`（仅 `circle: mine` + origin）；进 `runtimeListCapabilities` / Agent `list_capabilities` |
| peer 动作 invoke | `invokeInEnvironment` → `/v1/replica/action`；**仅 mine**；返回调用状态（对方收下为运行中；响应带 `result` 时为已交付并附收据） |
| cloud 桥 | `src/lib/runtime/cloudCapBridge.ts` |
| 宿主能力网 | mine 设备互调经能力内核（`plugins/node-mesh/web/capabilityKernel/`、`plugins/node-mesh/web/invokeMineSlot.ts`）；`host-rpc` / `host-session`；仅 mine circle；登记行见 `plugins/node-mesh/web/hostSlotCatalog.ts`；合同见 [`CAPABILITY_KERNEL.md`](CAPABILITY_KERNEL.md) |

## 差距（相对合同）

1. 无统一 Environment 类型 / `envId` 解析（部分：`parseEnvId` / `peerEnvId` 已有）。
2. 跟随副本不可写回；写回开发未产品化到「工作区绑定 env 直接推」。
3. 云端无 diverge → 创作台 → `putApp` 主路径。
4. ~~动作目录只扫本机~~ → **已交付（mine）**：Agent / runtime 合并 mine peer catalog；非 mine nearby 不进能力图。Studio 动作芯片仍可再接同一合并源。
5. ~~无跨环境 invoke RPC~~ → **已交付（mine 动作状态）**：`invokeInEnvironment` peer 路径返回调用记录；对方收下为运行中，响应里的 `result` 记为已交付。
6. 桌面网页非完整 peer（合同已承认）；网页 e2e 用 catalog/invoke 测试钩子锁合同。
7. cloud 桥对 apps/data 写能力与面板不一致。
8. 设置 IA 与文案仍偏「账号中心」；见 OFFICIAL_SERVICES 冲突清单。
9. ~~宿主能力跨设备代理~~ → **已交付（mine 计算 / 听写 ASR + 麦克风 oneshot + 相机 JPEG 帧）**：`host-capabilities` / `host-rpc` / `host-session`；本机真 ready 优先；多台出设备名单；SLM chat 与 ASR recognize 走同一套选设备；麦同意后可拉录音；相机同意后可拉短边 ≤720 的 JPEG（≥200ms 限流）；非 mine 与官方云代发均禁止。Mac stub 不广告传感器 ready。官方示例：`demo-mine-host-chat` / `demo-mine-host-dictation`；Agent：`mine-host-mesh` / `mine-host-speech`。

## 阶段 E0–E5

| 阶段 | 交付 |
| --- | --- |
| **E0** | 本文 + `OFFICIAL_SERVICES.md` + REPLICA / CLOUD 交叉引用（本轮） |
| **E1** | Environment 枚举/解析；环境目录门面（peer 走 OAP；官方活目录已停用） |
| **E2** | 创作台 `binding.envId`；peer / cloud 写回推送 |
| **E3** | 跨环境 action / port RPC；能力目录合并已绑定环境（**mine 已落地** transport ack；宿主能力网另波） |
| **E4** | 首页/侧栏按环境卷呈现 |
| **E5** | 设置 IA 分层；退役 BYOK→官方静默迁移与藏 BYOK；模型门/账号门分开；冷启动体验包名单为空（有产品价值后再种）；备份与活目录分栏；云端未登录文案「开通云端环境」 |

E5 可与 E1 后并行；依赖 E0 清单。
