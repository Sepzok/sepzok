# 改存储结构：先看记录再写迁移

1. 已有可跑应用要换存储结构时，先 `list_app_storage`，需要值再 `read_app_storage`。不要凭记忆改键名。
2. 写 `data-schema.json`：`{ "version": N }`，N 为正整数，从 2 起。没有这份文件、也没有 `migrations/` 时宿主不会改记录。
3. 写 `migrations/<n>.js`（n 与升到的格式相同，最小 2）。脚本登记 `APP_MIGRATIONS[n] = { up, down }`。`up` / `down` 都收、都返回键值为字符串的对象。`down` 必须能回到上一格式；缺 `down` 时回退失败，宿主不清空记录。
4. 写完脚本再 `run_data_migration`（省略 `to` 则升到工作区期望格式）。打开应用时宿主也会补跑剩下的 `up`。
5. 用户要回到以前的页面和记录：`list_app_versions` 后 `restore_app_version`。有记录快照用快照，否则走 `down`。需要记下当前检查点时用 `commit_app_version`。
6. 给用户看的话不要写格式号、脚本路径或工具名。
