// V1 travels with the app. Keep the schema in sync with StudioHostBridgeContract.
export const STARTER_RECORD_SCHEMA = '{"version":1,"collections":{"records":{"fields":{"title":{"type":"string"},"detail":{"type":"string"},"amount":{"type":"number"},"done":{"type":"boolean"},"createdAt":{"type":"number"}}}}}'

// Never access the bridge until application code calls a method.
export const STARTER_RECORDS_JS = `;(function installAppRecordsV1() {
  // Rows: title/detail strings, amount number, done boolean, createdAt milliseconds.
  // list() returns newest first. Keep the original row for update/remove.
  function store() { return window.sepzok.store }
  function row(record, revision) { return { ...record, revision } }
  async function list() {
    const rows = []
    for (;;) {
      const page = await store().search({ model: 'records', offset: rows.length, limit: 50 })
      page.records.forEach((record, i) => rows.push(row(record, page.revisions[i])))
      if (rows.length >= page.total || !page.records.length) break
    }
    return rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  }
  // Keep this function for retries of one submission. New input gets a new function.
  function prepareAdd(fields) {
    const operationId = crypto.getRandomValues(new Uint32Array(4)).join('-')
    const values = { createdAt: Date.now(), ...fields }
    let result
    return async function submit() {
      if (!result) result = await store().create({ model: 'records', values, operationId })
      return row(result.record, result.revision)
    }
  }
  async function update(item, values) {
    const result = await store().write({ model: 'records', id: item.id, ifRevision: item.revision, values })
    return row(result.record, result.revision)
  }
  function remove(item) {
    return store().unlink({ model: 'records', id: item.id, ifRevision: item.revision })
  }
  window.appRecords = Object.freeze({ list, prepareAdd, add: fields => prepareAdd(fields)(), update, remove })
})()`

// V1 is immutable: old projects may still be awaiting plan confirmation.
export const RECORDS_V2_SCHEMA = JSON.stringify({
  version: 1,
  collections: {
    records: { fields: {
      ...JSON.parse(STARTER_RECORD_SCHEMA).collections.records.fields,
      extra: { type: 'json' }, attachments: { type: 'json' },
    } },
    sz_tables: { fields: {
      table: { type: 'string', required: true }, extra: { type: 'json' },
      createdAt: { type: 'number' }, attachments: { type: 'json' },
    } },
    sz_state: { fields: { value: { type: 'json' } } },
    sz_files: { fields: {
      name: { type: 'string' }, mime: { type: 'string' }, size: { type: 'number' },
      createdAt: { type: 'number' }, pinned: { type: 'boolean' }, chunks: { type: 'json' },
    } },
    sz_parts: { fields: { blob: { type: 'blobRef', required: true }, hash: { type: 'string' } } },
  },
})

// This script is carried by the app. Data and permissions are owned by the host.
export const RECORDS_V2_JS = `;(function installAppRecordsV2() {
  const id = () => crypto.getRandomValues(new Uint32Array(4)).join('-')
  const call = (op, params) => window.sepzok.store.recordsV2({ ...params, op })
  function snapshot(value) {
    if (typeof structuredClone === 'function') return structuredClone(value)
    if (value instanceof Blob || !value || typeof value !== 'object') return value
    if (Array.isArray(value)) return value.map(snapshot)
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, snapshot(v)]))
  }
  function table(name) {
    const page = (options = {}) => call('page', { table: name, options })
    async function list(options = {}) {
      if (options.limit != null) return (await page(options)).records
      const result = []
      const offset = options.offset ?? 0
      for (;;) {
        const next = await page({ ...options, offset: offset + result.length, limit: 100 })
        result.push(...next.records)
        if (!next.records.length || offset + result.length >= next.total) return result
      }
    }
    function prepareAdd(fields) {
      const params = { table: name, values: snapshot({ createdAt: Date.now(), ...fields }), operationId: id() }
      let pending
      return () => pending ??= call('add', params).catch(error => { pending = undefined; throw error })
    }
    const identity = item => ({ table: name, id: item.id, revision: item.revision })
    return Object.freeze({
      list, page, prepareAdd, add: fields => prepareAdd(fields)(),
      get: id => call('get', { table: name, id }),
      update: (item, values) => call('update', { ...identity(item), values }),
      remove: item => call('remove', identity(item)),
      sum: (field, options = {}) => call('sum', { table: name, field, options }),
      count: (options = {}) => call('count', { table: name, options })
    })
  }
  function state(space) {
    return Object.freeze({
      get: (key, fallback) => call('value', { space, key }).then(r => r.found ? r.value : fallback),
      set: (key, value) => call('set', { space, key, value }),
      remove: key => call('forget', { space, key })
    })
  }
  function pick(options = {}) {
    return new Promise(resolve => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = options.accept || ({ image:'image/*', audio:'audio/*', video:'video/*' })[options.type] || ''
      input.multiple = !!options.multiple
      function finish() {
        window.removeEventListener('focus', focused)
        const files = Array.from(input.files || [])
        resolve(input.multiple ? files : files[0] || null)
      }
      function focused() { setTimeout(finish, 350) }
      input.onchange = input.oncancel = finish
      window.addEventListener('focus', focused)
      input.click()
    })
  }
  const fileId = file => typeof file === 'string' ? file : file.id
  const blob = file => file instanceof Blob ? Promise.resolve(file) : call('fileRead', { id: fileId(file) })
  const urls = new Set()
  const release = url => { if (urls.delete(url)) URL.revokeObjectURL(url) }
  window.addEventListener('pagehide', event => { if (!event.persisted) urls.forEach(release) })
  const files = Object.freeze({
    pick, blob, release,
    list: () => call('fileList'),
    save: (file, name) => call('fileSave', { file, name, operationId: id() }),
    rename: (file, name) => call('fileRename', { id: fileId(file), name, revision: file.revision }),
    remove: file => call('fileRemove', { id: fileId(file), revision: file.revision }),
    async url(file) { const url = URL.createObjectURL(await blob(file)); urls.add(url); return url },
    async export(file) {
      const data = await blob(file)
      return window.sepzok['files'].save({ name: file.name, mimeType: data.type, blob: data })
    }
  })
  const cache = new Map()
  const api = Object.freeze({
    ...table('records'), table, files, version: 2,
    state: state('state'), settings: state('settings'), drafts: state('drafts'),
    cache: Object.freeze({
      get: (key, fallback) => cache.has(key) ? cache.get(key) : fallback,
      set: (key, value) => { cache.set(key, value) },
      remove: key => cache.delete(key), clear: () => cache.clear()
    })
  })
  window.records = window.appRecords = api
})()`
