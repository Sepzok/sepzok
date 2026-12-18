# sepzok-saas

一台机器上多份随造 SaaS 服务（Node 工作进程）。与桌上 DSH / macOS 原生那一台随造隔离：不写 `sepzok-data`、不抢 `replica-owner.lock`、不听 UDP `48777`。

```bash
export SEPZOK_SAAS_HOME=/path/to/saas-home   # 可选；默认 Application Support/sepzok-saas
node apps/sepzok-saas/bin.mjs create my-svc --https-origin https://svc.example
node apps/sepzok-saas/bin.mjs start my-svc
node apps/sepzok-saas/bin.mjs code my-svc
node apps/sepzok-saas/bin.mjs list
node apps/sepzok-saas/bin.mjs stop my-svc
```

试用机不要占用已有 `8787` 端口；工作进程只绑回环临时端口。

测试：`npm test`（本目录）。
