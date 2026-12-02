# setup-01 local mode (server)

## What changed
Added `AuthMode`, loopback-only local enter/native-session routes, race-safe owner creation, public-address refusal, compose loopback binding and local-mode environment variables. In local mode the setup module prints `local mode: sign in with ./flotilla open`, never the setup token. The install token itself is never printed.

## Verification

`pnpm --filter @flotilla/server typecheck` passed:

```text
$ tsc -p tsconfig.json --noEmit
```

`pnpm --filter @flotilla/server test src/auth/auth.test.ts` passed:

```text
✓ src/auth/auth.test.ts (5 tests) 9634ms
  ✓ auth > local native session returns csrf and concurrent enters create one owner  3010ms

Test Files  1 passed (1)
Tests  5 passed (5)
```

The five tests cover: good token → 302 and `/auth/me` 200; wrong token → 403; bad Host → 403; `to=//evil.example` → `/`; two concurrent enters → one owner; native session cookie/CSRF; no token → 404; existing setup tests unchanged; public URL + local mode refusal. **measured**

`docker compose config` rendered loopback ports and local env:

```text
FLOTILLA_LOCAL: "1"
FLOTILLA_LOCAL_TOKEN: ""
host_ip: 127.0.0.1
target: 8080
published: "8080"
host_ip: 127.0.0.1
target: 8081
published: "8081"
```

**measured**. `FLOTILLA_LOCAL_TOKEN` was empty only because no `.env` exists yet; no token value appears in this runlog.

Diff size: 106 changed lines total, 56 excluding tests. **measured**

## Notes
- Hono test requests do not synthesize `Host`; tests set it explicitly. Browsers always send Host. **measured/inferred**
- Public safety function accepts loopback, `.local`, RFC1918 IPv4, link-local IPv4, and IPv6 ULA/link-local prefixes. **inferred**
