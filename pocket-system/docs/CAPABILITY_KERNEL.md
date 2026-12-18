# Capability kernel

A phone that is not linked to any other device can create, use, and manage light apps on its own. Cross-device features are added on top of that. This page is the contract for that split. Home and environment identity are in [PEER_ENVIRONMENTS.md](PEER_ENVIRONMENTS.md). Replica paths are in [REPLICA_ARCHITECTURE.md](REPLICA_ARCHITECTURE.md).

When two rules conflict, this order wins:

1. **One device is complete.** Creating, using, and managing light apps stays available with no other device connected.
2. **Safety.** Calls stay inside the confirmed "my devices" circle. Capture finishes with a person at the device that has the sensor.
3. **Fusion.** Inside that circle the devices behave as one kit. A device is an attribute of the call, not a destination the person has to pick first.

## Three roles

| Role | Meaning |
| --- | --- |
| Operator | Where the hands are: who taps and who sees the result |
| Runner | Where the code or the hardware runs |
| Landing | Who keeps the result |

Default landings: capture returns to the caller and is not kept on the capture device; compute results return to the caller; a workspace stays on the device that owns the files; session data stays on the device the person chose; a light app's body stays with that app's environment.

## One pipeline

Code: [`plugins/node-mesh/web/capabilityKernel/`](../plugins/node-mesh/web/capabilityKernel/). Contract version: `CAPABILITY_KERNEL_CONTRACT_VERSION` (currently 2). Adding a new enum value on a row attribute bumps that version, and the four verdict implementations and the conformance vectors change in the same delivery. Existing values keep their meaning.

The order is fixed: **route → allow → execute → deliver → record**.

| Stage | What it does |
| --- | --- |
| Registry | One row per capability. Device rows come from `registry-v2.json`. Module and action rows use the same shape when they load. |
| Route | A synchronous function of the device snapshot and preferences. It returns a reason code: this device, a named device, a choice is required, or unavailable. A local result is executed on this device and does not enter the rest of the pipeline. |
| Allow | The same verdict function on every callee. Order: missing token, peer outside the circle, unknown row, share switch off, then session and consent checks. Anything other than allow stops the call and returns that code. |
| Delivery receipt | `{ homeEnv, shape, handle, contentType, bytes }`. `homeEnv` comes from the row. Blob fields over the inline limit (48KiB) land in a local cache and the receipt shape is `file`. |
| Journal | One writer at the entry, capped at 200 records, with no body text. |

Row fields are all required: `id`, `shareClass` (`compute`, `sensor`, `session`, `module`, `app`), `consent`, `sessionFreeMethods`, `delivery`, `transport`, `route`, `blobFields`.

Route policies on a row: `localFirst` (this device when its engine is ready), `localDefaultSwitchable` (this device by default, switch when another is ready), `includeLocalInPick` (this device is one candidate), `explicit` (the surface names the target, and the kernel checks that it is inside the circle and ready).

Consent levels: `none` (a share switch in Settings is enough, used for compute), `confirm` (the existing confirm step, used for session data), `gesture` (the capture page is the consent page, and a person completes it each time).

Wire names in use: `host-capabilities`, `host-rpc`, `host-session`, and `/v1/replica/action`. New fields can be added on those messages. Callers outside the kernel directory use [`capabilityKernel/index.ts`](../plugins/node-mesh/web/capabilityKernel/index.ts) (`invokeCapability`, `openCapabilitySession`).

The kernel is a library in the host process. It has no UI and no engine of its own. A local connector call on this device is one synchronous route lookup.

## Single-device invariants

| Id | Contract |
| --- | --- |
| I1 | Create, open, and manage finish on this device without waiting on a peer call. Routing stays synchronous. |
| I2 | One scheduler updates the device snapshot after `lists_ready`. Routing reads that snapshot. A live call runs only against the device that was selected. |
| I3 | Every fused capability has a defined offline result: it runs here, the entry is absent, or the UI shows the next step. |
| I4 | Directory performance budgets still hold when every other device is unreachable. |
| I5 | Opening a local app reads the local disk. |

`npm run check:single-device-isolation` checks the reference boundary: kernel files stay free of React, and the frozen call paths are referenced from the kernel entry rather than copied at other call sites. The command is part of `npm run lint`.

## Extending

| Change | Where |
| --- | --- |
| New device row | Add the row in the registry, add an executor on each runtime, add a UI label. Pipeline files stay as they are. |
| Share class, consent, landing, or route | Change that row and regenerate the native tables. |
| New module row | That module's `module.json`. |
| New environment action | The app manifest. |
| New runtime | Read the generated tables, implement the shared verdict function, and pass the vectors. |
| New attribute value | Bump the contract version as described above. |
