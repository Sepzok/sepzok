# Object store: db-schema and blobs

New apps use records (alias appRecords). Use records.state, records.settings and records.drafts with get/set/remove, records.table('orders') for collections and attachments: [file] for files. The low-level contract below is for existing custom schemas only.
1. Structured records and attachments use `sepzok.store`. Do not stuff them into the localStorage bag or `data-schema` migrations.
2. Write workspace `db-schema.json` (`version` + `collections`). For format upgrades write `db-migrations/<n>.js` registering `APP_DB_MIGRATIONS[n] = { up, down }`. Missing `down` fails rollback and does not wipe collections.
3. Direct calls with db-schema.json generate the minimum private permissions. Keep explicit lists intact. Use model and pass the original ifRevision for write and unlink. Keep drafts on conflict.
4. run_db_migration previews the change. The host commits it on activation.
5. Blobs via `putBlob({ mime, dataUrl })` or `putBlob({ mime, bytesRef })` (`bytesRef` is a base64 string or `{ base64, mime? }`). Record fields store only `blobRef`; never embed data URLs in fields.
6. Only if more detail is needed, use `read_platform_example` id=`sepzok-store`. User-visible copy must not mention paths or tool names.
