# Governance

Maintainers with write access decide what goes into this repository and write the code. They also enforce the [code of conduct](CODE_OF_CONDUCT.md).

## How decisions are made

1. Anyone can open an issue to describe a problem or an idea.
2. A change to behavior, the bridge surface, permissions, or stored data is proposed as a Markdown file under [`proposals/`](proposals/README.md), submitted as a pull request.
3. Maintainers discuss the proposal in that pull request and mark it Accepted, Rejected, or leave it as a Draft.
4. Maintainers implement accepted proposals. Pull requests that change files outside `proposals/` are closed without review.

Pull requests opened by the dependency-update bot are the one exception. A maintainer reviews each of them like any other change.

## Repository settings

[CODEOWNERS](.github/CODEOWNERS) identifies the maintainer. The proposal workflow checks paths without running contributor code. Maintainers review the complete diff, including changes to workflows. Dependency updates are reviewed separately.
