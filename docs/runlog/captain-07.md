# captain-07 computer proxy

## Claims

measured:
- The proxy exposes only the allowlisted browser/computer tools with typed input schemas.
- `browser_evaluate`, unsafe code execution, cookie methods and storage-reading/exporting methods are rejected before CDP execution.
- Every run authenticates with its per-run token and allocates one `computer_screens` row/tab key; repeated calls reuse that allocation.
- Page snapshots are fenced as untrusted `page.snapshot` text.
- Mutating actions pass the action gate; password-field typing is represented as credential entry through `fieldTypes` and stops before CDP when the gate returns ask/deny.
- File uploads are confined to the run workspace root.
- The takeover lock seam returns HTTP 409 when active.

## Test output

```text
$ pnpm --filter @flotilla/server exec vitest run src/computer-proxy/computer-proxy.test.ts
Tests  4 passed (4)

$ pnpm -r typecheck
exit 0

$ make check
exit 0
```

## Unverified

- Live CDP wiring is configuration-gated behind `FLOTILLA_COMPUTER_CDP_URL` plus single-owner `FLOTILLA_COMPUTER_OWNER_ID` (multi-owner browser-profile sharing fails closed); no real Chromium computer was driven in this unit. The CDP driver uses typed `Input.dispatch*` operations for click/key/text/scroll fallback and internal DOM geometry only.

