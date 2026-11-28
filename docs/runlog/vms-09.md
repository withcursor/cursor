# vms-09 routing runlog

Implemented measured: explicit compute routing service, zero-contact default-off path, shared Captain computer with per-thread workspaces, transport/CDP endpoint decisions, workspace-bound process transport facade, and recreate data-preservation contract helper.

Measured unblock seam: runner integration is currently held because the long-lived unblock runner PR still touches `apps/server/src/runner/runner.ts`; this unit therefore stays in `apps/server/src/compute-routing/**` and does not edit the held runner file. Live view/takeover remains unchanged and consumes `cdpEndpoint` decisions when the runner seam is free.

Unverified: real Lima/docker-isolated boot, browser login persistence across real recreate, and end-to-end runner execution. No real VM boot or vendor login was attempted.
