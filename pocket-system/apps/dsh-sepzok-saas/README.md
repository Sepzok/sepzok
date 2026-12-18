# sepzok-dsh-saas

DSH 插件：项目栏「随造节点」空间（`sepzok:saas`），与桌上「随造」(`sepzok:light-apps`) 并列。

管理逻辑在 [`apps/sepzok-saas`](../sepzok-saas/)：命令行与本插件经 Vite `/__sepzok_saas` 调用同一 `supervisor` 模块，不自备进程表。

```bash
npm install
npm run build
npm test
```

本机需 Vite 宿主（`npm run dev`）以提供 `/__sepzok_saas`。命令行可单独使用：

```bash
SEPZOK_SAAS_HOME=/tmp/my-saas node apps/sepzok-saas/bin.mjs create demo --https-origin https://demo.example
node apps/sepzok-saas/bin.mjs start demo
node apps/sepzok-saas/bin.mjs code demo
```
