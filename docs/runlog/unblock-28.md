# unblock-28 OIDC issuer

Rows: CAPY-390, CAPY-395, CAPY-396, CAPY-397.

## Measured

- `pnpm --filter @flotilla/server exec vitest run src/cloud-oidc/cloud-oidc.test.ts`: 1/1 passed.
- `pnpm --filter @flotilla/web exec vitest run src/features/cloud-credentials/cloud-credentials.test.tsx`: 1/1 passed.
- CAPY-390: each org issuer serves OIDC discovery and an ES256 JWKS; Settings → Cloud credentials renders issuer/discovery URLs.
- CAPY-395: a token for audience `vault-aws-role` verifies with the standard `jose` JWT library against org JWKS.
- CAPY-396: verified claims include org, project and `thread_code`; `org_audit_log` target IDs are the thread code.
- CAPY-397: the fixture file writer receives `/etc/flotilla/cloud-access/<credential>.jwt`; expiry is exactly one hour, refresh at T+55 minutes replaces the token, and detaching the project deletes the file and blocks reissuance.

## Unverified

- A live thread-machine write through `MachineCloudFiles`; tests use the prescribed in-memory machine-file fixture.
- External Vault/AWS workload-identity federation and cloud access using a real deployed issuer.

Live check for mehdi: configure a cloud credential in Settings → Cloud credentials, attach a project, start a thread machine, inspect `/etc/flotilla/cloud-access/`, wait for refresh, remove the project, and configure the relying service to trust the org issuer JWKS.
