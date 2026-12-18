# 去中心副本架构（维护者）

产品侧怎么接到 Open Channel（OCP）与 Open App（OAP）的副本交换。协议字段与状态码以旁路协议仓为准；本文件只画**本仓落点**与宿主路径。

首页档位由插件通过扩展点 `home.tier` 提供（我的设备来自 `node-base`，互联来自 `node-linked`）。没有任何 `home.tier` 行时，首页只显示本机应用列表。核心渠道不装节点插件，首页没有这两档。合同见 [`PEER_ENVIRONMENTS.md`](PEER_ENVIRONMENTS.md)；官方服务分层见 `OFFICIAL_SERVICES.md`。

| 协议 | 旁路仓（本机并列，不 submodule） | 切法文档 |
| --- | --- | --- |
| OCP | `../open-channel` | `docs/REPLICA.md`、SPEC §8.8 |
| OAP | `../open-app` | `docs/REPLICA.md`、SPEC §9.1–§9.2 |

装包信封适配见 [`OPEN_APP_ADAPTER.md`](OPEN_APP_ADAPTER.md)。

## 表面切法（合同）

要**分开**网页底座与安装底座，不要混成一个「Mac 壳」：

| 表面 | 能力 | 与谁对齐 | 本仓路径 |
| --- | --- | --- | --- |
| **手机安装版** | 创作 + 运行 + 存储 | — | 实验渠道：`plugins/node-nearby` 的 `OpenAppReplicaCore` |
| **网页底座**（单独 Vite / DSH 网页） | 与手机同一套创作+运行+存储 | 手机镜像 UI；组播在本机所有者 | SPA `hostSync` / HTTP → 本机 `SepzokStoreCore` 所有者；浏览器**不能**收组播 |
| **DSH Mac 安装版** | 会话壳 + 同一应用库 | 安装底座 | DeepSeek Harness + [`apps/dsh-desktop`](../apps/dsh-desktop/README.md)；headless + HTTP，无 `SepzokMac` |
| **桌面原生 macOS** | 创作 + 运行 + 存储 | 同 OAP；UI → DSH 网页桌面视图 | [`apps/macos-store`](../apps/macos-store/README.md)（`SepzokMac` + StoreCore） |
| Node `macos-shell` | 运行 + 存储 HTTP | 仅协议/联调替身。`dev:macos-shell` 只提供运行与存储；`dev:macos-shell:oss-x` 再挂 node-nearby 与 node-mine | [`apps/macos-shell`](../apps/macos-shell/README.md) |

产品本机 replica 所有者须与 SPA **同一数据根**、稳定设备身份。e2e 临时目录 / 每次新 UUID 偏好套件不是产品默认。组播单所有者：随造桌面已在跑时复用或拒绝第二进程。

## 总图

```mermaid
flowchart TB
  subgraph protocols [协议层 · 旁路仓]
    OAP["OAP\npackage_key 存储 + replica"]
  end
  subgraph product [产品表面]
    Phone["手机安装版"]
    WebBase["网页底座\nVite / DSH 网页"]
    DshMac["DSH Mac 安装"]
    Native["随造桌面\napps/macos-store"]
  end
  subgraph owner [本机 replica 所有者]
    StoreCore["SepzokStoreCore\n组播 + replica HTTP"]
  end
  subgraph harness [联调替身]
    NodeShell["macos-shell Node"]
  end
  OAP --> Phone
  OAP --> WebBase
  OAP --> DshMac
  OAP --> Native
  OAP --> NodeShell
  Phone <-->|UDP + HTTP| StoreCore
  Native --> StoreCore
  DshMac -->|headless 启停| StoreCore
  WebBase -->|hostSync HTTP| StoreCore
  Phone <-->|联调| NodeShell
```

```mermaid
sequenceDiagram
  participant Disc as UDP 组播
  participant Owner as StoreCore所有者
  participant Phone as Android
  participant Web as 网页底座SPA
  Owner->>Disc: beacon open-app
  Phone->>Disc: beacon
  Disc->>Owner: 手机 origin
  Disc->>Phone: 本机 origin
  Note over Web: 无组播
  Owner->>Phone: HTTP pairs/changes/import
  Phone->>Owner: 同路由
  Web->>Owner: hostSync
```

## 身份与键

| 概念 | 用途 | 禁止 |
| --- | --- | --- |
| `package_key` | 跨设备应用身份 | 与 `instance_id` 混列 |
| `instance_id` | 本机安装实例 | 当同步键 |
| `rp_` token | 副本 HTTP | 安装以外的会话/分享 |

## 本仓模块地图

| 路径 | 职责 |
| --- | --- |
| `apps/macos-store` / `SepzokStoreCore` | 产品组播 + replica HTTP；随造桌面经 `SepzokMac.openAppReplicaRpc` |
| `SepzokStoreHeadless` | 可跑 StoreCore；**产品**启停须钉 `SEPZOK_DATA_DIR` + 稳定 `SEPZOK_PREFS_SUITE`；e2e 隔离路径另论 |
| `scripts/vite-sepzok-replica-plugin.mjs` | Vite 网页底座：Darwin 起产品 headless，代理 `/__sepzok_replica/ok` + `/rpc`；非产品默认不得用 `macos-shell` |
| `scripts/lib/sepzok-replica-owner-env.mjs` | 产品 `SEPZOK_DATA_DIR` + 稳定 `SEPZOK_PREFS_SUITE`；DSH `host-service` / `start` 与 Vite 共用 |
| `apps/dsh-desktop` | DSH 网页 / Mac 安装会话壳；互联走网页底座 HTTP，不注入假 `SepzokMac`；Harness 仍 `dsh --profile web` |
| `apps/macos-shell` | Node 联调替身（非产品默认所有者）。`dev:macos-shell` 提供运行与存储；`dev:macos-shell:oss-x` 再挂副本与组播 |
| `plugins/node-nearby/web/` | 网页合并与 hostSync（`hostSync.ts`）、`probeWebReplicaSidecar`（`nativeBridge.ts`）。类型与查找在 `src/lib/replicaBridge.ts` |
| `plugins/node-nearby` 的 `OpenAppReplicaCore` | 实验渠道安装包的组播 + HTTP replica |

## 双作者 · 功能分叉 · 创作台合并（合同）

互联轻应用是**双作者**：手机与桌面（及其它宿主）对同一 `package_key` 都可改功能。功能分叉按**类 git merge conflict**处理；对人界面不说 commit / branch / rebase。

### 两层真相

| 层 | 模型 | 对齐 |
| --- | --- | --- |
| **功能** | 浅 DAG：**edition** = `{ digest, parents[], files, package_version, at }` | 快进自动；分叉进创作台三路处理 |
| **数据** | `sync: linked` 的 `(package_key, key)` | 仍较新 `updated_at` 赢；同时刻不同值记冲突。**不**走创作台「选功能」 |

本机档永不进网。OAP 线格式底线（版本不低于可整包覆盖）仍在；**产品闸在宿主**：双作者分叉时禁止静默整包盖未确认的本机工作区。

### 心智模型（对内）

| 类 git | 本仓名 | 对人 |
| --- | --- | --- |
| commit | edition | 一版功能 |
| HEAD / remote tip | 本机 tip / 对端 tip | 当前功能 / 另一台设备上的功能 |
| merge-base | 最近共同 parent | （可不说；只提示两边都改过） |
| fast-forward | 对端是本机 tip 后代且本机未旁路提交 | 自动跟上 |
| merge conflict | 相对基线两边都改了同一文件 | 创作台里选一下 / 合并 |
| merge commit | 确认后的新 edition（抬 `package_version`） | 合并完成 |

不做：完整 Git、多长期分支、`.git` 工作树、对人堆协议说教。

### 判定

1. digest 相同 → noop  
2. 对端 tip 祖先链含本机 tip → **快进**装对端  
3. 本机 tip 祖先链含对端 tip → 本机超前（对端下次拉包可快进；导出端已是新 tip）  
4. 否则算 merge-base → **分叉**：保留本机工作区 + 对端 tip 快照，标「待创作台处理」

`content_digest` / `parents` 落在宿主 edition 店与（可选）`annex["sepzok.app"]` 旁路字段；**先不改** OAP 核心 schema。每 `package_key` 短历史约 20 版。

### 创作台路径（一条路）

1. 对齐或打开对端检出分叉 → 提示两边功能不一致  
2. 进该应用创作台：可见 base / ours / theirs  
3. 整边选用、按文件选、或交给创作 Agent；同文件双改进冲突列表，未解决不得当已对齐  
4. 确认 → 新 merge edition（parents = 两边 tip）→ 抬 semver → 本机 tip 可供对端快进  

外部 coding agent 改本机 `sepzok-data` 后登记为新 edition，同一套规则。

实现：[`src/lib/openApp/edition/`](../src/lib/openApp/edition/)。装包信封见 [`OPEN_APP_ADAPTER.md`](OPEN_APP_ADAPTER.md)。

### 验收（合同）

1. 相对共同基线两边各改不同文件 → 创作台可按文件合成，确认后双方 tip 可一致。  
2. 两边改同一文件 → 出现待解决冲突；未解决不能当成已对齐。  
3. 仅一方在基线上前进 → 快进，不进创作台。  
4. 合并确认后存在双 parent 的新 edition，且 `package_version` 已抬。  
5. linked 数据规则不变；外部 agent 与创作台同一分叉规则。

## 我的 | 互联（首页导航）与 Environment

首页档位由插件通过扩展点 `home.tier` 提供。没有任何 `home.tier` 行时，首页只显示本机应用列表。我的设备档来自 `node-base`，互联档来自 `node-linked`。核心渠道不装这些插件，首页没有这两档。装上这两档时，首页是 **我的** / **互联**（英文 Mine / Linked）。「我的」含眼前这台（`local`）与本人其它随造（`peer:{bond}`，含服务器实例）。`cloud:{provider}` 仍是 Environment 能力，入口在设置「云端环境」。合同总览见 [`PEER_ENVIRONMENTS.md`](PEER_ENVIRONMENTS.md)；官方服务分层与闸门见 `OFFICIAL_SERVICES.md`；云端供应商 API 见 [`CLOUD_CAPABILITY.md`](CLOUD_CAPABILITY.md)。轻应用 KV **不走 OCP 频道副本**。云端存储行 **不得**进 OAP 组播载荷。

| 档 | `sync` / 环境 | 是否进网 |
| --- | --- | --- |
| 眼前这台 | `local`（缺省） | 永不（本机库） |
| 其它随造 peer | `linked` / `peer:{bond}` | `changes` / `import` / 功能与数据拉包 |
| 云端供应商 | `cloud` | 只经 `CloudCapabilityProvider`（设置入口） |

隐私阶段：默认只听 → 确认周围短码 → 手动「让附近发现我」→ 配对 → 数据标互联（按应用确认）。发现 / 配对：随造桌面与 Vite/DSH 产品 owner（`SepzokReplicaOwner.app`，蓝牙 entitlement）默认开 BLE（`SEPZOK_BLE_OWNER=0` 仅测试关闭）；DSH / Vite 经 `replica-owner.json` 复用控制口。「连接设备 / 发现我」打开期间自动启用蓝牙与局域网发现并露出（`setDiscoverChannels` + `setExposed`）；关掉页面停止露出。界面主路径是扫码双按钮与附近名单，不放通道开关；BLE 权限失败仍开局域网并可用扫码。顶栏不标配对方式。浏览器页跟本机 owner；没有 owner 时才是扫码连接，且不做 Web Bluetooth。组播与 BLE 身份载荷只带 `origin` / `anonymous_id` / `short_code`，永不带 `display_name` 或应用包体。副本目录与包体对齐始终走局域网 OAP HTTP。已配对但对端 `GET /v1` 不通时，引导「由本机开网络」（手机 `LocalOnlyHotspot`，SSID/密码经 BLE 同步到对方屏），再 `refreshLanBindIfStale` + BLE 推新 origin，探活成功后才 align。近场 NSD 传包仍独立，不并进 OAP 互联主路径。

打开对端（或云端）应用：点应用即默认「在对方设备使用」（scope 缓存，可改本机缓存）。长按可 **拷到这台**；互联上另有「发给对方确认」，对方「收下」后才进对方 tip。本机应用默认同步到全部我的节点，长按「共享到…」可改为仅本机或勾选节点（见 PEER_ENVIRONMENTS）；互联侧无应用级共享开关。日常路径不再弹出「程序与自己/对方数据」双开法。创作侧模型门不变（OFFICIAL_SERVICES）。

装上首页档位之后，首页底栏「设备」菜单切换我的设备 / 互联；顶栏只读当前设备名。信息栏仍可左右滑（提示 / 后台创作 / 当前设备）。

Mac 产品名 **随造桌面**。

## Mac ↔ 手机（产品路径）

像蓝牙：首次确认，后续可自动连接。装上互联档之后，入口在首页「互联」/ 随造桌面侧栏，不在发现页。

1. 只听附近（短码），确认后再手动暴露  
2. 点「连接」→ 双方显示同一 **配对码** → 对端点「允许」（可勾选「信任后自动连接」，默认开；可选「设为常用设备」，默认关）  
3. 已配对且自动连接：靠近后只对齐 **linked**；未勾选：再点「连接」用已存凭证，**不再出码**  
4. 设备 sheet 可切换自动连接 / 常用设备 / 忘记设备；关自动连接仍保留「常用设备」，再打开后按常用档打开  

5. 禁止主路径手填 OWNER_TOKEN（联调仍可用 `setPeerToken` / 控制口）  
6. 存储键仍为 `package_key`；本机档永不进载荷  
7. Mac「互联」应用目录与导出：只读 `Application Support/sepzok-data`（与 create-app / SPA 同树，须 `meta.packageKey`），与 Android `listCatalogApps` / `exportOpenAppPackageJson` 同一数据源。不并 `PackageStore`（`SepzokStore`）。  
8. 短码身份：beacon / pair-offer / pair-accept / `POST /v1/replica/announce` 都带 `anonymous_id` + `short_code`；`GET /v1` 的 `host` 也带这两项。组播常单向时，听到对端后向其对端主机 `48777` **UDP 单播** beacon，并再 **HTTP announce**（与配对同一条 TCP，UDP 被路由器挡时仍能发现）。只听阶段已记下的对端，在打开「让附近发现我」时立刻回推身份。避免「能连上但短码是 origin 派生假码」。导出包须带 `annex["sepzok.app"]`（含 `iconCatalog` 等产品 meta），与正式 OAP 写出同一合同；装包解析优先 annex，兼容仅有顶层 `icon` 的旧薄包。见 [`OPEN_APP_ADAPTER.md`](OPEN_APP_ADAPTER.md) 与 `npm run check:linked-pack-meta`。
9. 技师诊断（不上互联主路径）：Android logcat / 开发者本机日志、Mac Console 搜 `oap_discover`（`lock_acquired` / `bind_iface` / `join_*`）。安卓被动配对成功后另记 `passive_pair_discover reason=…`（如 `peer_multicast_not_heard`：本机能回环听自己却从未收到 Mac 组播）。手机能看见电脑、点连接无反应，而电脑 `peers` 为空：先看 `/control/status` 的 `origin` 是否仍是本机当前 Wi‑Fi IPv4（换网后未重绑会广告死地址）。`status` 轮询与打开「发现我」必须调用 `refreshLanBindIfStale`：绑定地址已不在本机网卡时换成 `LanAddress.firstIPv4()` / Android `LanCore.detectLanIpv4()`，不得广告 `198.18.*` 或已离开的 Wi‑Fi。负例：只杀进程重开、status 路径仍不重绑，不算过。`ble_available` / `share_lan_*` 同进 status。

## 模拟器 ↔ 原生 Mac（联调 / e2e）

真机同一 Wi‑Fi 走组播即可。**安卓模拟器的 QEMU NAT 通常不把主机 Wi‑Fi 组播送进 guest**，也不能从主机直接 ping `10.0.2.15`。已验证并可交付的通路：

| 方向 | 机制 |
| --- | --- |
| 模拟器 → 主机发现 | UDP **单播**到 `10.0.2.2:48777`；beacon 的 `origin` 广告为 `http://127.0.0.1:{port}` |
| 主机 → 模拟器 HTTP | `adb forward tcp:{port} tcp:{port}`，Mac 拨 `http://127.0.0.1:{port}` |
| 主机 → 模拟器发现 | 组播进不了 guest 时，由 `scripts/lib/emu-oap-discover-bridge.mjs` 经 CDP 调 `notePeer` 注入 Mac 的 `origin` |
| 模拟器 → 主机 HTTP | 拨 Mac 的局域网 `origin`（或 `10.0.2.2` 若 Mac 绑回环） |

无头原生对端（不是 Node `macos-shell`）：

```bash
SEPZOK_DATA_DIR=/tmp/store-e2e SEPZOK_OWNER_TOKEN=mac_tok \
  npm run dev:macos-store:headless
# 打印 READY { origin, control, owner_token }
```

验收命令：`npm run e2e:android:replica-native`（先 `npm run emu:install`）。  
该命令锁：**双方 peers 出现**（发现）+ **`package_key` 存储双向对齐**（连通）。禁止只硬编码 `alignNow` 却跳过 peers。

## 验收

| 命令 | 锁什么 |
| --- | --- |
| `npm run test:macos-store` | Swift：beacon、合并、HTTP 对齐、`notePeer`、落盘 |
| `npm run test:macos-shell` | Node 替身仍可用 |
| `plugins/node-nearby` 的 `OpenAppReplicaTest` | 手机侧 HTTP/beacon；模拟器广告回环 origin |
| `npm run e2e:android:replica-native` | 模拟器 ↔ 原生 headless 互相发现并对齐 |
| `plugins/node-nearby/test/openAppReplica.test.ts` | 网页 hostSync |

## 残余

- 浏览器永远不能收组播。  
- 近场 NSD 传包与 OAP 组播仍是两条路。  
- 产品界面不出现「Open App / Open Channel」说明文案。  
- 模拟器不能指望纯组播双向发现；必须以单播 + `adb forward` +（必要时）`notePeer` 桥为准。  
