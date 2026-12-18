# macos-shell（Node 联调替身，非产品 Mac 端）

本目录是 **Node** 上的 Open App「运行 + 存储」进程，用于协议联调与自动化测试。

**官方桌面产品端是原生应用** [`apps/macos-store`](../macos-store/README.md)。不要把本进程写成随造 Mac 客户端。

`npm run dev:macos-shell` 只挂本机运行与存储（`GET /v1`、安装应用、`/api/storage/set`）。

`npm run dev:macos-shell:oss-x` 在同一进程上再挂附近发现、副本和对端对齐，以及我的设备圈对存储可见性的合并。与手机同 Wi‑Fi 对测：

```bash
HOST=0.0.0.0 OWNER_TOKEN=<本机> PEER_OWNER_TOKEN=<手机 owner_token> npm run dev:macos-shell:oss-x
```

存储对 pair 的可见性与产品一致：陌生人只看见记为仅本机、互联可对齐的包；我的设备只看见可共享到我的设备的包。Node 没有 localStorage，圈合并在 `POST /api/storage/set` 时把该包记为仅本机。

## 联调

```bash
npm run dev:macos-shell
npm run test:macos-shell
```

架构：[`docs/REPLICA_ARCHITECTURE.md`](../../docs/REPLICA_ARCHITECTURE.md)。
