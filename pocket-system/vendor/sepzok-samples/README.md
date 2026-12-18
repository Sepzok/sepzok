# Community sample apps

[Counter](hello-official.sepzok.json) contains an HTML page and a short JavaScript program. Open the standalone version from the [web download](https://github.com/Sepzok/sepzok/releases/latest) without a model.

The [catalog](catalog.json) lists the checksums and filenames. Other packages are built from [preset code](../../src/lib/presets/). From the host directory, run `node scripts/build-packages.mjs` to refresh generated packs. Verify the inventory and file contents with the following command.

```sh
node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types --test scripts/offline-assets.test.mjs
```
