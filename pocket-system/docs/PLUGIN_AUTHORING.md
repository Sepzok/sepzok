# Writing a plugin

A plugin is one directory. The directory name is the plugin id. The kernel reaches it through a generated index. Plugins do not import one another's private files.

## Ten minutes

From the repository root:

```bash
npm run plugin:new -- my-capability capability
npm run plugin:dev -- my-capability ping
npm run plugin:check
```

`plugin:new` writes `plugin.json`, `api.json`, a web entry, and a test that the capability is callable when the plugin is installed and absent when it is removed. `plugin:dev` calls that method in a simulated host, without the Android toolchain.

A new directory is included in a build when its id is listed in the `plugins` array of a channel file under `channels/`. The channel files in this snapshot are described in [DISTRIBUTION.md](DISTRIBUTION.md).

Android code lives in the plugin's `android/` directory. `plugin.json` sets `androidEntry` to an object with `register(host)`. `apps/mobile-shell/android/plugin-modules.json` is generated from the channel files, and Gradle reads that table to decide which build links the module. Application sources and Gradle scripts refer to the generated table rather than a hard-coded plugin id.

## Plugins outside this repository

A plugin can live in its own repository. The repository root holds a marker file `sepzok-plugins.json` (`apiVersion` `"1"`, `tier` `open`, `staging`, or `commercial`). Plugins sit in `plugins/<id>/`, and channels sit in `channels/`. Each plugin's `distribution` must equal its root's tier. A `staging` plugin also sets `staging.reason` (why it is not public yet) and `staging.exit` (the condition that moves it to the open tier).

A channel repository lists the plugin repositories it builds in `sepzok-plugin-lock.json`. Each record has `tier`, `path` (relative to the lock file, or absolute), and `commit` (40 hex characters). A local check resolves the path. A channel build sets `SEPZOK_PLUGIN_LOCK_VERIFY=1`; every record then carries a commit and that commit equals the repository's HEAD. When both the lock and the marker set a tier, they must match. An open channel can name only open-tier plugins. A commercial channel can name all three tiers.

A community assembly places this repository, `sepzok-plugins`, and `sepzok-channels` side by side. `plugins` in this repository points at `plugins/` in the plugin repository, and `channels` points at `channels/` in the channel repository. After cloning those three, run `npm run plugin:check` here. That assembly uses those three repositories.


```bash
npm run plugin:new -- my-capability capability --out /abs/path/my-plugins
export SEPZOK_PLUGIN_ROOTS=/abs/path/my-plugins
npm run plugin:roots
npm run plugin:check
```

`SEPZOK_PLUGIN_ROOTS` is a comma-separated list of absolute paths. A sibling directory of this repository that carries the marker file is discovered as well. `plugin:roots` prints each root and the plugins in it. Discovery only lists; a plugin enters a build when the `plugins` array of a channel file names it. Generated files for an external channel are written under the external repository's own `generated/` directory, and files in this repository stay unchanged.

Web code in an external plugin reaches the host through the module name `sepzok-plugin-api`, and relative imports point only inside the plugin's own directory. For an Android installer, the external channel declares `gradleFlavors` and `npm run android:external -- <channel id>` writes the channel build document and runs Gradle.

An external plugin runs native code inside the host process, so read its source before including it in a build. Migration of old ids found in user data is carried by `legacyIds` in this repository's own plugins; `legacyIds` in an external repository fails the check.

Kernel source holds no plugin id, vendor, engine, or model name. The check builds its word list from the manifests of every discovered root and requires zero hits. A new plugin is one directory and changes no existing file.

## Layout

| Path | Role |
| --- | --- |
| `plugin.json` | Identity, capabilities provided, dependencies |
| `api.json` | Methods, arguments, and who may call them. Regenerate the contract after edits. |
| `web/index.ts` | Web implementation. Default export is `plugin`. |
| `web/host-units/` | Host units this plugin registers |
| `test/plugin.test.ts` | Absent, present, and removed on its own |

Capability ids in `provides` use dots, for example `alarm.exact`. Plugin ids use hyphens, for example `alarm-exact`.

## Contract

`api.json` is the source for the interface. The generator writes the Kotlin method allow list. Web and Android calls are checked against that list, and a method outside the list fails.

The host page calls a native plugin through `pluginCall`. The token is checked at the registration point.

## Checks

`npm run plugin:check` fails the command when any of these are true: dependencies cycle; mutually exclusive plugins are installed together; an unfinished plugin is listed on a channel; a channel includes a downloadable package that channel cannot ship; a kernel file imports a plugin directory; the public surface report and the bridge method counts disagree; the Android module table disagrees with the channel list; application sources or Gradle scripts name a specific module.

The sample plugin `plugins/example-ping` is on no channel. It runs in the simulated host so the scaffold can be checked on its own.
