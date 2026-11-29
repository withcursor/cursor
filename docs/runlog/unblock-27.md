# unblock-27 two-step

Rows: CAPY-371, CAPY-372, CAPY-514.

## Measured

- `pnpm --filter @flotilla/server exec vitest run src/two-step/two-step.test.ts src/auth/auth.test.ts`: 2 files passed, 3/3 tests passed.
- `pnpm --filter @flotilla/web exec vitest run src/features/security/security.test.tsx`: 1/1 passed.
- CAPY-371: RFC 6238 vector `94287082` passes; TOTP enrolment/verification, a WebAuthn-shaped software-authenticator assertion (`authenticatorData || SHA256(clientDataJSON)`), and single-use recovery codes complete sign-in.
- CAPY-372: org levels off/any/passkeys-only are enforced in password sign-in; passkeys-only refuses a TOTP-only user.
- CAPY-514: passkeys can be named/renamed; Security page/API expose the sign-in method, passkeys and emails; a second email verifies and becomes primary.

## Unverified

- Browser/platform WebAuthn authenticators, attestation formats, and desktop UI end-to-end behavior.
- Real email delivery for account-email verification; the local fixture writes the token only to the database-backed outbox.

Live check for mehdi: enrol a real authenticator and passkey on desktop, complete its browser ceremony, require passkeys-only in an org, sign out/in, use a recovery code, rename the passkey, and add/verify/promote a second mailbox.
