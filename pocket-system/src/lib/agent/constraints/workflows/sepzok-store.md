# 对象库：db-schema 与附件

新应用使用 records（appRecords 别名）。状态用 records.state，偏好用 records.settings，草稿用 records.drafts，均支持 get/set/remove。集合用 records.table('orders')，附件用 attachments: [file]。以下低层接口仅用于已有自定义结构。
1. 手记、相册等结构化记录与附件走 `sepzok.store`，不要塞进 `localStorage` 袋或 `data-schema` 迁移。
2. 工作区写 `db-schema.json`（`version` + `collections`），需要升格式时写 `db-migrations/<n>.js`，登记 `APP_DB_MIGRATIONS[n] = { up, down }`。缺 `down` 时回退失败，不清空对象库。
3. 有 db-schema.json 时，直接调用会按需生成私有读、写、附件声明。已有显式声明时保留原范围。用 model 指定集合，修改、删除传原始 ifRevision。冲突时保留草稿。
4. run_db_migration 只试运行，应用启用时由宿主提交。
5. 附件用 `putBlob({ mime, dataUrl })` 或 `putBlob({ mime, bytesRef })`（`bytesRef` 为 base64 字符串或 `{ base64, mime? }`），记录字段只存 `blobRef`，禁止把 data URL 写进字段。
6. 仅在需要更多细节时 `read_platform_example` id=`sepzok-store`。给用户看的话不要写路径或工具名。
