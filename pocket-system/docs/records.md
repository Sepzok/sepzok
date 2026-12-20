# App records and attachments

[中文](records.zh-CN.md) · [Notebook source](../examples/notes.sepzok.json) · [Starter code and schema](../src/lib/durableStore/starterRecords.ts)

## Try it in the community web build

1. [Run the download](../../README.md#try-it-without-building) and choose **Discover → Create a sample notebook**. You can skip the model setup prompt.
2. Write a note and attach a UTF-8 text file up to 16 KiB. This limit keeps the sample’s inline preview small.
3. Save, reload the page and open **随手记** again. Edit the note without selecting another file. The existing attachment stays with it.
4. Create a second notebook from Discover. It starts empty. Delete a note in the first notebook and reopen the second to check that each app has its own data.

The sample package contains code and a schema. It contains no saved notes. The built-in button installs a fresh copy each time. You do not need to enable external imports or configure a model.

## Use the API in a new app

Load the starter’s `shared/records.js` before your app script and keep its `db-schema.json`. The host supplies the bridge inside Sepzok. The notebook package shows the exact declarations for `sepzok-store`. Request only the capabilities you use, such as `store_read` for reads, `store_write` for changes and `store_blob` for attachments. Respect denied or revoked access.

`records` and `appRecords` refer to the same v2 object. Call it from user actions. Await each write before clearing the form. Keep the original row with its ID and revision for edits.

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

- Read with `await records.get(id)`. Use `page()` for long lists. Pass a current row to `await records.remove(row)`. If a revision conflicts, keep the user’s edits and reload the latest row before retrying.
- For a retryable submission create `const submit = records.prepareAdd(fields)` once. Reuse `await submit()` for retries of that submission and create a new function for new input.
- Pass a File in `attachments`. Read it with `await records.files.blob(ref)`. For a preview, pair `await records.files.url(ref)` with `records.files.release(url)`. The host reclaims an attached file after the last reference goes away. A standalone file from `records.files.save(file)` remains until explicitly removed when unreferenced.
- `records.state`, `records.settings` and `records.drafts` provide asynchronous `get(key, fallback)`, `set(key, value)` and `remove(key)`. Use `records.cache` for temporary in-memory data only. It stays out of backups.

## Storage, upgrades and testing

The static build uses IndexedDB scoped to the browser profile and origin. Keep the same scheme, hostname and port. Use a dedicated origin and serve trusted code only. Clearing site data, a private window closing, storage pressure or quota limits can cause loss or failed saves. Keep separate backups of important work and treat backup files as private.

The Vite development server uses its local data service. Changing from development to the download does not transfer data. Studio preview and UI tests use temporary storage. Check persistence in the installed app after leaving preview. Existing v1 apps keep their bundled scripts. Custom schemas and arbitrary localStorage data require an explicit migration. Test on a copy before upgrading.

The local backup format stores binary attachments outside JSON and still reads supported legacy archives. The web download path can buffer the archive in browser memory. Leave free space and check restored content before discarding the original.

For the [test commands](../README.md#records-and-attachments), use a Git checkout. See [more API examples](../src/lib/agent/platform-examples/sepzok-store.js) and the [record contract](../packages/record-contract/).
