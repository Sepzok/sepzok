# 轻应用对象库与附件

[English](records.md) · [随手记示例源码](../examples/notes.sepzok.json) · [初始脚本与数据结构](../src/lib/durableStore/starterRecords.ts)

## 不用密钥，先试一次

1. [启动下载版](../../README.zh-CN.md)，点「去发现」→「新建随手记示例」。可以跳过模型设置。
2. 写一条便笺，选一个不超过 16 KiB 的 UTF-8 文本文件。这个大小限制只用于示例里的全文预览。
3. 保存并刷新页面，再打开「随手记」。修改正文后直接保存，原附件应当还在。
4. 回到发现页再新建一份随手记，新应用应当是空的。分别写入两条不同的便笺，删除第一份应用里的记录，确认第二份不受影响。

示例包只含代码和数据结构。每次新建都会生成独立的应用，无需启用外部导入。

## 在新应用里使用 records.js

保留初始项目里的 `db-schema.json`，在业务脚本之前加载 `shared/records.js`。随造会在应用运行时提供存储接口。完整权限声明见示例包的 `requestedCapabilities`。按需申请 `sepzok-store` 的读取权限 `store_read`、写入权限 `store_write` 和附件权限 `store_blob`。用户拒绝或撤回权限后，应停止对应操作。

在新版脚本中，`records` 和 `appRecords` 指向同一个对象。让用户的操作触发写入，等保存成功再清空表单。修改时传入读到的原记录，保留 ID 和版本号。

```js
async function saveNote(title, file) {
  return records.add(file ? { title, attachments: [file] } : { title })
}

async function renameNote(row, title) {
  return records.update(row, { title })
}

async function ordersFor(customerId, offset = 0) {
  const orders = records.table('orders')
  const where = { customerId }
  const page = await orders.page({ where, offset, limit: 25 })
  const totalAmount = await orders.sum('amount', { where })
  return { rows: page.records, count: page.total, totalAmount }
}
```

- 用 `await records.get(id)` 读取单条记录。长列表用 `page()` 分页。删除时调用 `await records.remove(row)`。遇到版本冲突，保留用户输入，读回最新记录后再处理。
- 如果一次提交可能重试，先用 `const submit = records.prepareAdd(fields)` 准备提交。重试同一次提交时复用 `await submit()`，输入改变后重新准备。
- 将 File 放入 `attachments`，用 `await records.files.blob(ref)` 读取内容。用 `await records.files.url(ref)` 创建预览地址，预览结束后调用 `records.files.release(url)`。最后一条引用解除后，普通附件会自动清理。用 `records.files.save(file)` 单独保存的文件会保留，解除引用后可手动删除。
- `records.state`、`records.settings` 和 `records.drafts` 都提供异步的 `get(key, fallback)`、`set(key, value)` 和 `remove(key)`。临时数据放进 `records.cache`，只保存在内存中，不进入备份。

## 数据位置、升级和验证

下载版使用当前浏览器的 IndexedDB。请固定浏览器用户、协议、主机名和端口，在独立的站点地址上只运行可信代码。清除站点数据、关闭隐私窗口或空间不足可能导致数据丢失或保存失败。重要内容请另行备份，妥善保管备份文件。

Vite 开发版使用本地数据服务，切换到下载版时数据不会自动转移。创作预览和界面测试使用临时数据。验证持久化时，请退出预览，打开已保存的应用。旧版 V1 应用保留原来的脚本。自定义数据结构和原先写入 localStorage 的数据需要单独设计迁移步骤，先在副本上验证。

本地备份将附件作为独立的二进制文件保存，仍可读取支持的旧版备份。网页下载时浏览器可能暂存整个备份包。请预留空间，恢复并核对内容后再处置原件。

使用 Git 克隆仓库后，可以按[测试说明](../README.md#records-and-attachments)执行回归测试。另见[接口示例](../src/lib/agent/platform-examples/sepzok-store.js)和[数据格式定义](../packages/record-contract/)。
