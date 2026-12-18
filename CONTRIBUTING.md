# Contributing

This project takes contributions as written proposals. Maintainers write the code. This page explains how to send a proposal, how to run the host from a clone, and how text you send is licensed.

## Proposals

Open a pull request that adds one Markdown file under [`proposals/`](proposals/README.md), following [`proposals/0000-template.md`](proposals/0000-template.md). Pull requests that change anything else are closed without review, including small fixes, dependency bumps, and workflow edits. A bug goes in an issue with steps to reproduce; for a small fix, describe the exact change in the issue and a maintainer applies it.

The decision process is in [GOVERNANCE.md](GOVERNANCE.md).

Proposal text is licensed under the MIT license in [LICENSE](LICENSE). There is no contributor license agreement.

## Development

[Clone and start the host](README.md#build-from-source). Run the [checks](pocket-system/README.md#checks) in `pocket-system/`. Reproduce issues without personal keys or private data and include the commit, platform, expected and observed behavior.

For maintainers changing plugins, stage the plugin changes and use `git write-tree --prefix=sepzok-plugins/` from the repository root to obtain the tree ID for the open entry in `sepzok-channels/sepzok-plugin-lock.json`. After committing, verify in a clean clone with `SEPZOK_PLUGIN_LOCK_VERIFY=1 npm run plugin:check` in the host.
