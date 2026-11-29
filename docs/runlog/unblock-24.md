# unblock-24 github gpg depreader

Rows: CAPY-402, CAPY-404.

## Measured

- `pnpm --filter @flotilla/server exec vitest run src/github-signing/github-signing.test.ts src/dependency-reader/dependency-reader.test.ts`: 2/2 passed.
- CAPY-402: the fixture generates a managed Ed25519 GPG key for a user, stores only KMS-sealed private-key armor, exports public-key armor, signs a fixture git commit, and passes `git verify-commit` with the commit fingerprint matching the managed key.
- CAPY-404: the fixture issues a read-only credential scoped to `acme/dep`; a real `git clone` succeeds through the local smart-HTTP gateway, while push and an unlisted repository are refused. Only the token hash is persisted.

## Unverified

- GitHub-hosted key upload, hosted credential installation, real private registry/network policy, and live vendor behavior. The fixture gateway proves protocol behavior only.

Live check for mehdi: upload one managed public key to GitHub, install one dependency-reader credential on a test installation, clone an allowed private dependency, and confirm write/unlisted access denial in the hosted gateway.
