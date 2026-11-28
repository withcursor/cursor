# vms-03 hostd

## Claims

measured:
- `@flotilla/hostd` defines exactly the fixed ComputeDriver verbs capacity/create/start/stop/snapshot/restore/recreate/destroy/transport/cdpEndpoint.
- The fake backend implements every verb for later backend/routing tests.
- The unix-socket server reads a token from a file and rejects missing/invalid tokens without logging the token.
- Unknown verbs, shell-string arguments and host paths outside the hostd data root are refused.
- Rendered systemd-user and launchd artifacts run as normal user services and tests never install them.

## Test output

```text
$ pnpm --filter @flotilla/hostd test
Tests  4 passed (4)

$ pnpm -r typecheck
exit 0

$ make check
exit 0
```

## Unverified

- No service unit was installed or started on this VM.
