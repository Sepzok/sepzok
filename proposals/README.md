# Proposals

Changes to this project start as a written proposal. A proposal says what should change and why. A maintainer decides, and the implementation is written by the maintainers. The same split is used by Python's PEPs and Rust's RFCs.

Pull requests that change anything other than Markdown files in this directory are closed without review.

## How to submit

1. Copy [`0000-template.md`](0000-template.md) to `proposals/<short-title>.md`. Use lowercase letters, digits, and hyphens in the name.
2. Fill in every section. Keep it specific: the problem, the design, what it changes for users and for the bridge, permission, and storage surface, and the alternatives you ruled out.
3. Open a pull request that adds only that file. Nothing else in the tree may change.
4. Discuss it in the pull request. Maintainers may ask for edits, merge it as a draft, or close it with a reason.

Plain Markdown only: no scripts, raw HTML, embedded frames, or links that exist only to track readers. Diagrams go in as text or Mermaid code blocks.

## Lifecycle

| Status | Meaning |
| --- | --- |
| Draft | Merged for discussion. Not a commitment. |
| Accepted | The maintainers will implement it. |
| Rejected | Closed. The reasons stay in the file. |
| Implemented | Shipped. The file links the release or commit. |
| Withdrawn | The author stopped. |

Maintainers add a four-digit number when a proposal is merged, for example `0007-offline-model-cache.md`, and set the status.

## Bugs and small fixes

A bug report goes in an issue, with steps to reproduce. For a one-line fix, describe the exact change in the issue; a maintainer applies it. Vulnerabilities follow [SECURITY.md](../SECURITY.md).
