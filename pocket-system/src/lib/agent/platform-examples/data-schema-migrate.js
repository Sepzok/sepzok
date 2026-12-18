/**
 * Sepzok platform example: data-schema + up/down migrations
 * Source of truth for Agent tool read_platform_example id=data-schema-migrate
 * Write this file as migrations/2.js. Also write data-schema.json: { "version": 2 }
 * Host tools: list_app_storage / read_app_storage inspect live keys first,
 * then this file, then run_data_migration. Opening the app also applies remaining ups.
 * Rollback uses down or a stored snapshot. Missing down refuses rollback and does not wipe.
 * Apps without data-schema.json: host no-op.
 */
var g = typeof globalThis !== 'undefined' ? globalThis : this
var registry = g.APP_MIGRATIONS || (g.APP_MIGRATIONS = {})
registry[2] = {
  up: function (storage) {
    var notes = storage['my-app-notes']
    if (typeof notes === 'string' && storage['my-app-items'] == null) {
      storage['my-app-items'] = JSON.stringify([{ text: notes, done: false }])
      delete storage['my-app-notes']
    }
    return storage
  },
  down: function (storage) {
    var raw = storage['my-app-items']
    if (typeof raw === 'string' && storage['my-app-notes'] == null) {
      try {
        var items = JSON.parse(raw)
        var first = Array.isArray(items) && items[0] ? String(items[0].text || '') : ''
        storage['my-app-notes'] = first
      } catch (e) {
        storage['my-app-notes'] = ''
      }
      delete storage['my-app-items']
    }
    return storage
  },
}
