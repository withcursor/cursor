# setup-06 first screen

## What changed
The web Threads home now fetches model connections. With zero threads and no usable Claude Code or Codex connection it shows one first-run panel, `Connect an agent`, instead of the generic empty thread copy. The panel lists the official vendor commands (`claude auth login`, `codex login`) with a `Check again` action. Because setup-state found no in-app vendor browser/device-login flow, the rows use the official-command fallback. The check action creates the matching subscription connection if it is absent, then reloads connections; `needs-login` counts as usable because the catalog intentionally treats subscription connections as runnable while the CLI owns the actual login. The panel also has `Or try the demo agent`, which creates a fake-adapter thread and opens it.

The desktop Inbox was not copied: its `AppState` does not carry model connections, so adding the fetch, state and interactive actions in GPUI would exceed the 60-line condition in the brief. **inferred**

## Verification

```text
$ cd apps/web && npx tsc --noEmit
exit=0
```

```text
$ cd apps/web && npx vitest run src/first-run.test.tsx src/auth.test.tsx --maxWorkers=1
✓ src/auth.test.tsx (4 tests)
✓ src/first-run.test.tsx (2 tests)
Test Files  2 passed (2)
Tests  6 passed (6)
```

```text
$ cd apps/web && npx oxlint src/main.tsx src/first-run.tsx src/first-run.test.tsx
Found 0 warnings and 0 errors.
```

The tests cover showing the empty state only with zero threads and no real agent connection, ignoring the built-in free fake connection, accepting subscription/key Claude Code or Codex rows, and ignoring disabled/failed connections. **measured**

Implementation diff is under 250 changed lines excluding tests. **measured**

## Unverified
The live browser rendering and demo-thread creation are deferred to the final proof. Whether a vendor CLI login can be observed at all is not claimed: the server catalog explicitly cannot verify subscription login offline. **unverified here**
