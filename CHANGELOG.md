# Changelog

## v1.0.366 · Android downloads

- Download signed Android APKs for the Open Source and Experimental editions. Both can be installed on the same phone.
- Use the Experimental edition to package a standalone app or add on-device AI. Compatible engines and models are downloaded separately.
- The release number now follows the Android version. The app source and web ZIP are unchanged from v0.1.2. SHA256SUMS covers both APKs and the web ZIP.

## v0.1.2 · Records and attachments

- Build new apps with records.js v2. Save records, drafts, settings and files under each app’s own permissions. Keep existing v1 projects working.
- Try a [notebook](pocket-system/docs/records.md) from Discover without a model. The downloadable web build now stores its files in browser-local IndexedDB.
- Keep binary attachments separate from backup JSON and read supported earlier backup formats. Preview and UI tests use temporary data.
- Run record, migration, bridge and backup tests in community CI.

## v0.1.1 · Community build corrections

- Synchronize generated Android contracts and iOS channel settings with the community plugin list.
- Keep the MIT text in LICENSE and explain third-party licensing in the README.
- Refresh locked dependencies and the web build. Check all four npm lockfiles weekly.

## v0.1.0 · First community preview

- Web playground with bring-your-own-model setup and a standalone counter example.
- Android host, local runtime, plugins and channel manifests in one checkout.
- Community-generated visual assets, build instructions, CI and proposal templates.
- No hosted backend, production credentials or prebuilt APK.
