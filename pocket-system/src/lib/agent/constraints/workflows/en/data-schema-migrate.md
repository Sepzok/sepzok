# Change storage shape: inspect records, then write migrations

1. When a runnable app must change its storage shape, call `list_app_storage` first, then `read_app_storage` for values. Do not rename keys from memory.
2. Write `data-schema.json`: `{ "version": N }` with N a positive integer starting at 2. With neither this file nor `migrations/`, the host leaves records alone.
3. Write `migrations/<n>.js` (n is the format you are upgrading to, minimum 2). The script registers `APP_MIGRATIONS[n] = { up, down }`. Both `up` and `down` take and return a string-to-string bag. `down` must restore the previous format; missing `down` fails rollback and the host does not wipe records.
4. After the scripts land, call `run_data_migration` (omit `to` to reach the workspace expected format). Opening the app also applies remaining `up` steps.
5. To return to earlier pages and records: `list_app_versions` then `restore_app_version`. A record snapshot is used when present; otherwise `down`. Use `commit_app_version` to keep a named checkpoint.
6. User-visible copy must not mention format numbers, script paths, or tool names.
