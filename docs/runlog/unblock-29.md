# unblock-29 cloud federation

ROWS: CAPY-391, CAPY-392, CAPY-393, CAPY-394.

Measured:

```text
pnpm --filter @flotilla/server exec vitest run src/cloud-federation/cloud-federation.test.ts
Test Files  1 passed (1)
Tests  1 passed (1)

pnpm -r typecheck
Exit code: 0
```

The test uses ephemeral Postgres plus one local HTTP server as four vendor fixtures. It proves:

- AWS setup returns `AWS_WEB_IDENTITY_TOKEN_FILE` and `AWS_ROLE_ARN`, emits an OIDC trust policy, detects a wrong audience, and a fake STS `AssumeRoleWithWebIdentity` accepts the Flotilla JWT.
- Azure setup generates issuer, exact thread subject and audience; a fake Entra endpoint exchanges the JWT client assertion.
- Google setup generates an external-account credential file with workload identity pool audience and service-account impersonation URL; fake STS and IAM impersonation exchanges succeed.
- A fake Vault JWT auth endpoint logs in with the Flotilla JWT and configured role. Detaching the credential's project makes future issuance fail before the Vault endpoint is called, and replaying the previously issued token is refused by the fixture because its delivery record was revoked.

Unverified: live AWS, Azure, Google Cloud and Vault behavior. The local fixtures validate protocol-shaped requests and real JWT signatures. The Vault fixture models revocation by introspecting Flotilla's delivery record; real Vault deployments need an equivalent short TTL/revocation operational check. The tests do not prove vendor interoperability or cloud resource provisioning.
