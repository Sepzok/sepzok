# Offline assets and optional plugins

The default catalog contains eight modules. Textures, sound effects, animated
characters, 2D actors, props, scenery, enemies and procedural music load from
the local build. In Studio, call `list_asset_kits` first. Use an exact returned
ID with `ensure_asset_module`. This copies the checked script into the app and
adds its HTML tag before the entry script. Keep the script when sharing the app.

## Select assets before building

The 15 entries in [the plugin inventory](../asset-plugins/catalog.json) are
optional. Each pack directory contains `manifest.json` and `body.js`. The
installer accepts only the versions and hashes pinned in this checkout. These
scripts run inside a light app. Review their provenance and distribution rights
before sharing any build that includes them.

From the host root, with a separately supplied pack directory, run:

```sh
node scripts/asset-plugins.mjs list
node scripts/asset-plugins.mjs install vfx-kit /path/to/vfx-kit
node scripts/asset-plugins.mjs check
npm run asset-kits:check
npm run build:oss-x
```

To remove the pack, run `node scripts/asset-plugins.mjs remove vfx-kit` and
rebuild. Restart any running development server. Installed modules use local
files under `public/asset-plugins`. Large libraries can add tens of megabytes
to the build and each app using them. Keep local selections out of source
releases. The source release includes no download service or optional bodies.

Saved apps keep their scripts after a plugin is removed. Older references
without a script can be resolved from a matching installed module. Other
references still require their original configured service.

## Reconstruct the examples

The source catalog stores repeated libraries once. A file ending in
`.recipe.json` is build input. Run the following command with a new directory
to get complete, independently importable examples, including their scripts:

```sh
node scripts/materialize-samples.mjs ../offline-examples
node --import ./scripts/register-ts-resolve.mjs --test scripts/offline-assets.test.mjs
```

Assembly verifies both the source and the reconstructed package against the
catalog. Use the resulting `.sepzok.json` files for import. No service is needed.
