# sepzok-node-dsh（外部插件仓例子）

这是一个外部插件仓的标准布局例子：根目录有标记文件 `sepzok-plugins.json`（`tier` 为 `open`），插件放在 `plugins/<id>/plugin.json`。插件 `dsh-sepzok-node` 的 `distribution` 是 `open`，提供能力 `dsh.sepzok-node`，依赖 `node-hosted`。

- DSH 实现在 `apps/dsh-sepzok-saas`（插件名 `sepzok-dsh-saas`，空间「随造节点」）。
- 接入方式二选一：
  - 设置环境变量 `SEPZOK_PLUGIN_ROOTS=<该目录的绝对路径>`，多个路径用英文逗号分隔；
  - 或把这个仓放在主仓的同级目录，带标记文件的同级目录会被自动发现。
- 发现不等于装入。插件只有在渠道清单的 `plugins` 数组里点名时才进入构建；实验渠道要装上它，就在 `plugins` 里列入 `dsh-sepzok-node`，并保留 `node-hosted`。
- 渠道清单可以放在该仓的 `channels/` 目录里，与 `plugins/` 同级。
