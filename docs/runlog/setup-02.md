# setup-02 setup screen + CSRF bootstrap (web)

## What changed
Added `#/setup` (email, password, token prefilled from `?token=`), a public `/auth/mode` indicator, CSRF bootstrapping from `/auth/me` when the browser already has a session cookie, and local-mode 401 copy: `Run ./flotilla open to sign in again` (backticks omitted here only because Markdown inline code would be ambiguous). README quickstart now uses `./flotilla up` and documents public-server setup.

## Verification

`pnpm --filter @flotilla/web typecheck` passed:

```text
$ tsc -p tsconfig.json --noEmit
```

Web tests passed (the package script's positional `src` means the command runs the web suite):

```text
Test Files  47 passed (47)
Tests  93 passed (93)
```

`src/auth.test.tsx` covers setup-token hash parsing, the setup form, CSRF bootstrap reuse/storage, auth-mode fallback, and the exact local-mode 401 copy. **measured**

Server typecheck and focused auth tests passed after adding `/auth/mode`:

```text
$ tsc -p tsconfig.json --noEmit
✓ src/auth/auth.test.ts (5 tests) 5313ms
Test Files  1 passed (1)
Tests  5 passed (5)
```

`pnpm --filter @flotilla/web lint` exited 0 with three pre-existing warnings in unrelated files (`keyboard-shortcuts/model.ts`, `issues/index.tsx`, `thread-composer/index.tsx`). **measured**

## Style check
The setup screen uses existing `.center`/`.card` controls: greys and black, no pill badges, no orange except alerts/needs-you, and no grey second line inside the title. **inferred** from markup and `style.css`.
