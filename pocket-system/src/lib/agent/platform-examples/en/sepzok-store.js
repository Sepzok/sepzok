// New apps: records.js v2. Examples for separate actions, not startup writes.
async function addNote(title, input) {
  const file = input.files[0]
  return records.add(file ? { title, attachments: [file] } : { title })
}
async function listOrders(customerId, offset = 0) {
  const orders = records.table('orders')
  const where = { customerId }
  const page = await orders.page({ where, offset, limit: 25 })
  const total = await orders.sum('amount', { where })
  return { items: page.records, total }
}
async function keepDocument(file) {
  const saved = await records.files.save(file)
  return records.files.rename(saved, 'document.pdf')
}
// records.files.list() returns saved metadata. await records.files.url(ref)
// then records.files.release(url) on disposal. Remove only unreferenced files.
// Existing custom schema projects only:
/**
 * Sepzok platform example: sepzok.store (per-app object store + blobs)
 * Source of truth for Agent tool read_platform_example id=sepzok-store
 *
 * Workspace: db-schema.json + optional db-migrations/<n>.js (APP_DB_MIGRATIONS).
 * run_db_migration previews schema upgrades. The live data changes on activation.
 * Direct calls declare only store_read, store_write or store_blob as needed.
 * Example db-schema.json: {"version":1,"collections":{"tasks":{"fields":{"done":{"type":"boolean"}}}}}
 * For a new record call create on window.sepzok.store with {model:"tasks",values:{done:false}}. Use result.record.done. Search yields page.records[i].done, not page.items or row.values. Page with offset through total. Pair rows with page.revisions[i] before merging pages, sorting or summing. Delete with store.unlink({model, id, ifRevision}), never store.delete.
 * This read-only example needs only store_read. For edits keep the original
 * revision from read/create/write or page.revisions[i] and pass ifRevision.
 * Keep the draft on record_conflict. Reuse operationId for a retry of the same create.
 */
;(async function () {
  const output = document.getElementById('result') || document.body
  try {
    const page = await window.sepzok.store.search({
      model: 'tasks', domain: [['done', '=', false]], limit: 20,
    })
    output.textContent = '未完成 ' + page.total + ' 项'
  } catch {
    output.textContent = '暂时无法读取待办，请稍后重试'
  }
})()
